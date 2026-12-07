/**
 * Measure where a resistance purchase stops paying, one PoB calculation per step.
 * Ported from upstream ianderse/pob-mcp #36 (e8e8add).
 *
 * A resistance stops paying once it is no longer the lowest max hit, and no
 * closed form predicts that point (PoB's max hit is not a clean 1/(1-res)
 * curve), so the sweep asks the engine instead of modelling it.
 *
 * PoB has no API for injecting a bare modifier, so each step appends the
 * resistance line to an equipped item and has calc_with substitute it for one
 * calculation. Nothing is equipped and the build open in PoB never changes.
 */
import {
  MAX_HIT_STAT_FIELDS,
  analyzeMaxHits,
  summariseResistanceSweep,
  type DamageType,
  type ResistanceSweepSummary,
  type SweepStep,
} from "../defensiveAnalyzer.js";
import type { CalcWithParams } from "../pobLuaBridge.js";

/** The bridge surface the sweep uses, so a test can supply a plain object. */
export interface SweepClient {
  getItems(): Promise<any[]>;
  calcWithDetail(params: CalcWithParams): Promise<{ output: any; base: any }>;
}

export interface SweepResult {
  summary?: ResistanceSweepSummary;
  /** Why no sweep ran. */
  note?: string;
}

/** Slots whose item can carry an extra modifier; rings first, the least likely damage source. */
const CARRIER_SLOTS: readonly string[] = [
  'Ring 2', 'Ring 1', 'Amulet', 'Belt', 'Gloves', 'Boots', 'Helmet', 'Body Armour',
];

const DEFAULT_STEP = 5;
const DEFAULT_MAX_DELTA = 60;

interface Measurement { floor: number; bindingType: DamageType; resist: number; }

/** The lowest resisted max hit (physical excluded: no resistance moves it). */
function readFloor(output: Record<string, any>, element: DamageType): Measurement | null {
  const resisted = analyzeMaxHits(output ?? {}).resistedBinding;
  if (!resisted) return null;
  return {
    floor: resisted.maxHit,
    bindingType: resisted.type,
    resist: Math.round(parseFloat(output[`${element}Resist`]) || 0),
  };
}

/** Step `element` resistance up until it stops owning the floor. Sequential: the bridge serves one request at a time. */
export async function runResistanceSweep(
  client: SweepClient,
  element: DamageType,
  options: { step?: number; maxDelta?: number } = {},
): Promise<SweepResult> {
  const step = options.step ?? DEFAULT_STEP;
  const maxDelta = options.maxDelta ?? DEFAULT_MAX_DELTA;
  const fields = [...MAX_HIT_STAT_FIELDS];

  const items = await client.getItems();
  const carrier = CARRIER_SLOTS
    .map((slot) => items.find((item) => item?.slot === slot && typeof item?.raw === 'string' && item.raw.length > 0))
    .find((item) => item !== undefined);
  if (!carrier) {
    return { note: `Sweep skipped: no equipped ring, amulet, belt or armour piece to carry a test modifier (tried ${CARRIER_SLOTS.join(', ')}).` };
  }

  // Substituting the carrier unchanged must reproduce the build exactly; if not,
  // its text didn't round-trip and every step would measure the carrier instead.
  const control = await client.calcWithDetail({ repItem: carrier.raw, repSlotName: carrier.slot, useFullDPS: false, fields });
  const baseline = readFloor(control.base, element);
  const controlFloor = readFloor(control.output, element);
  if (!baseline) return { note: 'Sweep skipped: PoB reported no max hit stats to sweep against.' };
  if (!controlFloor || controlFloor.floor !== baseline.floor) {
    return {
      note: `Sweep skipped: substituting ${carrier.slot} unchanged moved the floor ` +
        `(${Math.round(baseline.floor).toLocaleString("en-US")} → ${controlFloor ? Math.round(controlFloor.floor).toLocaleString("en-US") : 'unavailable'}), ` +
        'so nothing measured through it would be trustworthy.',
    };
  }

  const steps: SweepStep[] = [];
  for (let delta = step; delta <= maxDelta; delta += step) {
    const { output } = await client.calcWithDetail({
      repItem: `${carrier.raw}\n+${delta}% to ${element} Resistance`,
      repSlotName: carrier.slot,
      useFullDPS: false,
      fields,
    });
    const measured = readFloor(output, element);
    if (!measured) break;
    steps.push({ delta, resist: measured.resist, floor: measured.floor, bindingType: measured.bindingType });
    const previousResist = steps.length > 1 ? steps[steps.length - 2].resist : baseline.resist;
    // Handing the floor over, or capping, ends the useful range.
    if (measured.bindingType !== element || measured.resist === previousResist) break;
  }
  if (steps.length === 0) return { note: 'Sweep produced no measurements.' };

  return {
    summary: summariseResistanceSweep(element, { resist: baseline.resist, floor: baseline.floor, bindingType: baseline.bindingType }, steps),
  };
}
