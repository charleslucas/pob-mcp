import { describe, it, expect } from '@jest/globals';
import { analyzeEquippedItems } from '../../src/itemAnalyzer';

// Weapon 2 is empty by design behind a two-handed weapon, but a bow's
// off-hand holds a quiver. Base types are looked up in PoB's Data/Bases.
const weapon2 = (baseName: string) =>
  analyzeEquippedItems([{ slot: 'Weapon 1', name: 'Test Weapon', baseName, rarity: 'RARE' }])
    .slotAnalysis.find((s) => s.slot === 'Weapon 2');

describe('analyzeEquippedItems off-hand', () => {
  it('skips Weapon 2 behind a two-handed staff', () => {
    expect(weapon2('Ezomyte Staff')).toBeUndefined();
  });

  it('asks for a quiver behind a bow', () => {
    const w2 = weapon2('Long Bow');
    expect(w2?.issues).toContain('Slot is empty');
    expect(w2?.suggestions[0]).toMatch(/quiver/);
  });

  it('still flags an empty off-hand behind a one-handed weapon', () => {
    expect(weapon2('Jewelled Foil')?.issues).toContain('Slot is empty');
  });

  it('still flags Weapon 2 when the base is unknown', () => {
    expect(weapon2('Not A Real Base')?.issues).toContain('Slot is empty');
  });
});
