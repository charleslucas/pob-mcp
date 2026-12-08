import { ShoppingListService } from '../../src/services/shoppingListService.js';

/** The weapon-DPS estimate only scales the player's own hits, never minion damage. */
const service: any = new ShoppingListService();

function needsFor(playerStats: Record<string, number>) {
  const build = {
    Build: { PlayerStat: Object.entries(playerStats).map(([stat, value]) => ({ stat, value: String(value) })) },
  };
  return service.calculateBuildNeeds(service.analyzeBuildStats(build));
}

const WEAPON = {
  weapon: {
    attacksPerSecond: 1, physicalDamageMin: 100, physicalDamageMax: 100,
    fireDamageMin: 0, fireDamageMax: 0, coldDamageMin: 0, coldDamageMax: 0,
    lightningDamageMin: 0, lightningDamageMax: 0, chaosDamageMin: 0, chaosDamageMax: 0,
  },
};

describe('shopping list weapon DPS estimate', () => {
  it('gives no weapon DPS gain for a pure minion build', () => {
    const needs = needsFor({ TotalDPS: 0, MinionCombinedDPS: 2_000_000, Life: 4000 });
    expect(needs.currentDPS).toBe(0);
    expect(service.estimateNetImpact('Weapon 1', WEAPON, needs).dps).toBeUndefined();
  });

  it('scales only the player share of a mixed player + minion build', () => {
    // Full DPS includes the minions; a better weapon only improves the player's 50k.
    const needs = needsFor({ CombinedDPS: 50_000, MinionCombinedDPS: 500_000, FullDPS: 550_000 });
    expect(needs.currentDPS).toBe(50_000);
    // 100 -> 300 weapon DPS at 50,000 / 100 = 500x
    expect(service.estimateNetImpact('Weapon 1', WEAPON, needs).dps).toBe(100_000);
  });

  it('keeps the old estimate for a build with no DPS stats saved', () => {
    const needs = needsFor({ Life: 4000 });
    expect(needs.currentDPS).toBeNull();
    // 100 -> 300 weapon DPS at the default 20x
    expect(service.estimateNetImpact('Weapon 1', WEAPON, needs).dps).toBe(4_000);
  });
});
