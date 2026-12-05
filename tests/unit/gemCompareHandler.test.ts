import { handleCompareGemQuality } from '../../src/handlers/gemCompareHandler.js';

/** A fake PoB whose stats depend on the gem's current quality. */
function fakePob(statsFor: (quality: number) => Record<string, number>, startQuality = 20) {
  let quality = startQuality;
  const lua: any = {
    getSkills: async () => ({
      mainSocketGroup: 1,
      groups: [{ index: 1, slot: 'Body Armour', gems: [{ index: 2, name: 'Minion Damage Support', level: 20, quality: startQuality }] }],
    }),
    getStats: async () => statsFor(quality),
    setGemQuality: async (p: { quality: number }) => { quality = p.quality; },
  };
  return { getLuaClient: () => lua, ensureLuaClient: async () => {} };
}

describe('handleCompareGemQuality DPS measure', () => {
  it('measures a minion build on minion DPS when Full DPS is 0', async () => {
    // No group flagged for Full DPS, the player deals nothing, the minions do the work.
    const context = fakePob((q) => ({ FullDPS: 0, TotalDPS: 0, MinionCombinedDPS: 20_000 + q * 100 }));
    const text = (await handleCompareGemQuality(context, { gem: 'Minion Damage' })).content[0].text;
    expect(text).toContain('| quality | Minion DPS | vs lowest |');
    expect(text).toContain('Quality 0% → 20%: **+10.0% Minion DPS**');
    expect(text).toContain('matches the start');
  });

  it('keeps Full DPS for builds whose Full DPS roll-up is the larger measure', async () => {
    const context = fakePob((q) => ({ FullDPS: 1_000_000 + q * 10_000, TotalDPS: 100_000 }));
    const text = (await handleCompareGemQuality(context, { gem: 'Minion Damage' })).content[0].text;
    expect(text).toContain('| quality | Full DPS | vs lowest |');
    expect(text).toContain('**+20.0% Full DPS**');
  });

  it('warns when the gem does not return to the starting DPS', async () => {
    let calls = 0;
    const context = fakePob(() => ({ MinionCombinedDPS: 20_000 + 1000 * calls++ }));
    const text = (await handleCompareGemQuality(context, { gem: 'Minion Damage' })).content[0].text;
    expect(text).toContain('Did not return to the starting Minion DPS');
  });
});
