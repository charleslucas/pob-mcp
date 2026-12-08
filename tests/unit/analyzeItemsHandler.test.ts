import { handleAnalyzeItems } from '../../src/handlers/advancedOptimizationHandlers.js';

/** A fake PoB with one equipped item and the given stats. */
function fakeContext(stats: Record<string, number>, xmlStats?: Record<string, number>) {
  const lua: any = {
    getItems: async () => [{ slot: 'Helmet', name: 'Test Crown', baseName: 'Eternal Burgonet', rarity: 'RARE' }],
    getStats: async () => stats,
    getTree: async () => ({ classId: 3 }),
  };
  const buildService: any = {
    readBuild: async () => ({
      Build: {
        className: 'Witch',
        PlayerStat: Object.entries(xmlStats ?? {}).map(([stat, value]) => ({ stat, value: String(value) })),
      },
      Items: {},
    }),
    getActiveItemSet: () => null,
    getItemTextById: () => new Map<string, string>(),
  };
  return {
    buildService,
    pobDirectory: '',
    getLuaClient: () => (xmlStats ? null : lua),
    ensureLuaClient: async () => {},
  };
}

const LOW_DPS = 'DPS seems low';

describe('handleAnalyzeItems DPS check', () => {
  it('judges a minion build by its minion DPS, not the player skill', async () => {
    // A curse or aura main skill gives a small player TotalDPS; the minions do the real damage.
    const ctx = fakeContext({ TotalDPS: 5_000, MinionCombinedDPS: 2_000_000, Life: 5000 });
    const text = (await handleAnalyzeItems(ctx)).content[0].text;
    expect(text).not.toContain(LOW_DPS);
  });

  it('still flags a minion build whose minions deal little damage', async () => {
    const ctx = fakeContext({ TotalDPS: 0, MinionCombinedDPS: 40_000, Life: 5000 });
    const text = (await handleAnalyzeItems(ctx)).content[0].text;
    expect(text).toContain(LOW_DPS);
  });

  it('applies the same check to builds read from the saved XML', async () => {
    const ctx = fakeContext({}, { TotalDPS: 0, MinionTotalDPS: 40_000, Life: 5000 });
    const text = (await handleAnalyzeItems(ctx, 'Some Build')).content[0].text;
    expect(text).toContain(LOW_DPS);
  });
});
