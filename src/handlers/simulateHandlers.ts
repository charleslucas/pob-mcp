/**
 * lua_simulate: answer a "what if" about the open build without changing it.
 * Ported from upstream ianderse/pob-mcp #36 (e8e8add). Runs on calc_with, which
 * PoB evaluates as an override of one calculation: nothing is equipped, allocated
 * or saved, and the build open in PoB is untouched.
 */
import type { AnyLuaClient } from "../pobLuaBridge.js";
import { wrapHandler } from "../utils/errorHandling.js";

export interface SimulateContext {
  getLuaClient: () => AnyLuaClient | null;
  ensureLuaClient: () => Promise<void>;
}

export interface SimulateArgs {
  addNodes?: Array<number | string>;
  removeNodes?: Array<number | string>;
  masteryEffects?: Record<string, number>;
  itemText?: string;
  slotName?: string;
  toggleFlask?: number;
  useFullDPS?: boolean;
}

/** Stats reported for a hypothetical, in the order a reader wants them. */
const SIMULATED_STATS: Array<{ key: string; label: string }> = [
  { key: 'FullDPS', label: 'Full DPS' },
  { key: 'CombinedDPS', label: 'Combined DPS' },
  { key: 'TotalDPS', label: 'Total DPS' },
  { key: 'Minion.CombinedDPS', label: 'Minion Combined DPS' },
  { key: 'Minion.TotalDPS', label: 'Minion Total DPS' },
  { key: 'TotalEHP', label: 'Effective HP' },
  { key: 'Life', label: 'Life' },
  { key: 'EnergyShield', label: 'Energy Shield' },
  { key: 'Mana', label: 'Mana' },
  { key: 'ManaUnreserved', label: 'Unreserved Mana' },
  { key: 'Armour', label: 'Armour' },
  { key: 'Evasion', label: 'Evasion' },
  { key: 'BlockChance', label: 'Block' },
  { key: 'SpellBlockChance', label: 'Spell Block' },
  { key: 'EffectiveSpellSuppressionChance', label: 'Spell Suppression' },
  { key: 'FireResist', label: 'Fire Resistance' },
  { key: 'ColdResist', label: 'Cold Resistance' },
  { key: 'LightningResist', label: 'Lightning Resistance' },
  { key: 'ChaosResist', label: 'Chaos Resistance' },
  { key: 'PhysicalMaximumHitTaken', label: 'Physical max hit' },
  { key: 'FireMaximumHitTaken', label: 'Fire max hit' },
  { key: 'ColdMaximumHitTaken', label: 'Cold max hit' },
  { key: 'LightningMaximumHitTaken', label: 'Lightning max hit' },
  { key: 'ChaosMaximumHitTaken', label: 'Chaos max hit' },
  { key: 'Str', label: 'Strength' },
  { key: 'Dex', label: 'Dexterity' },
  { key: 'Int', label: 'Intelligence' },
];

/** Always shown, so a report never reads as "nothing to see" by omission. */
const HEADLINE_STATS = ['CombinedDPS', 'TotalEHP'];

/** PoB quotes full stats for gear the game would disable, so check requirements on the same output. */
const ATTRIBUTE_REQUIREMENTS = [
  { label: 'Strength', have: 'Str', required: 'ReqStr' },
  { label: 'Dexterity', have: 'Dex', required: 'ReqDex' },
  { label: 'Intelligence', have: 'Int', required: 'ReqInt' },
];

/** Fields to ask calc_with for: every top-level stat above plus the requirements. */
export const SIMULATE_FIELDS: string[] = [
  ...SIMULATED_STATS.map((s) => s.key).filter((k) => !k.includes('.')),
  ...ATTRIBUTE_REQUIREMENTS.map((a) => a.required),
];

const statNumber = (out: any, key: string): number | undefined => {
  const value = key.split('.').reduce((node: any, part) => node?.[part], out);
  return typeof value === 'number' ? value : undefined;
};

const formatStat = (value: number): string =>
  Math.abs(value) >= 100 ? Math.round(value).toLocaleString("en-US") : Number(value.toFixed(2)).toString();

const formatDelta = (delta: number, before: number): string => {
  const sign = delta > 0 ? '+' : '';
  const percent = before !== 0 ? ` (${sign}${((delta / Math.abs(before)) * 100).toFixed(1)}%)` : '';
  return `${sign}${formatStat(delta)}${percent}`;
};

export function formatSimulation(args: SimulateArgs, output: any, base: any, unrecognisedLines?: string[]): string {
  const described = [
    args.itemText && args.slotName ? `${args.slotName} swapped` : undefined,
    args.toggleFlask ? `Flask ${args.toggleFlask} toggled` : undefined,
    args.addNodes?.length ? `${args.addNodes.length} node(s) allocated` : undefined,
    args.removeNodes?.length ? `${args.removeNodes.length} node(s) unallocated` : undefined,
    args.masteryEffects ? `${Object.keys(args.masteryEffects).length} mastery choice(s)` : undefined,
  ].filter((p): p is string => p !== undefined);

  const rows: string[] = [];
  let moved = false;
  for (const { key, label } of SIMULATED_STATS) {
    const before = statNumber(base, key);
    const after = statNumber(output, key);
    if (before === undefined || after === undefined) continue;
    const delta = after - before;
    if (delta !== 0) moved = true;
    if (delta === 0 && !HEADLINE_STATS.includes(key)) continue;
    rows.push(`  ${label}: ${formatStat(before)} → ${formatStat(after)}  ${delta === 0 ? 'unchanged' : formatDelta(delta, before)}`);
  }

  const lines = [
    `=== Simulated: ${described.join(', ')} ===`,
    '',
    'Nothing was changed: this is one hypothetical calculation against the open build.',
    '',
    ...rows,
  ];

  if (!moved) {
    lines.push('', 'None of the stats above moved. A change outside this list (crit, charges, ailments, minion defences) would not show here, and an override PoB ignored looks the same, so check before reporting it as no gain.');
  }

  if (unrecognisedLines && unrecognisedLines.length > 0) {
    lines.push('', `PoB did not recognise ${unrecognisedLines.length} line(s) of the item, so they are not in these numbers:`,
      ...unrecognisedLines.slice(0, 10).map((l) => `  - ${l}`));
  }

  const unmet = ATTRIBUTE_REQUIREMENTS.flatMap((a) => {
    const required = statNumber(output, a.required);
    const have = statNumber(output, a.have);
    if (required === undefined || have === undefined || required <= have) return [];
    const preExisting = (statNumber(base, a.required) ?? 0) > (statNumber(base, a.have) ?? 0);
    return [`  ${a.label}: needs ${required}, has ${have}${preExisting ? ' (already unmet before this change)' : ''}`];
  });
  if (unmet.length > 0) {
    lines.push('', 'Attribute requirements not met: the game would disable this gear, so the numbers above are unreachable:', ...unmet);
  }

  return lines.join('\n');
}

export async function handleLuaSimulate(context: SimulateContext, args: SimulateArgs) {
  return wrapHandler('simulate change', async () => {
    const hypothesis = {
      addNodes: args.addNodes?.length ? args.addNodes : undefined,
      removeNodes: args.removeNodes?.length ? args.removeNodes : undefined,
      masteryEffects: args.masteryEffects && Object.keys(args.masteryEffects).length ? args.masteryEffects : undefined,
      repItem: args.itemText,
      repSlotName: args.slotName,
      toggleFlask: args.toggleFlask,
    };
    // useFullDPS changes how the result is reported, not what is assumed, so it
    // alone is not a hypothesis (it would produce an honest zero delta that reads
    // like an ignored override).
    if (Object.values(hypothesis).every((v) => v === undefined)) {
      throw new Error('nothing to simulate: pass itemText+slotName, toggleFlask, addNodes, removeNodes or masteryEffects');
    }
    if ((args.itemText === undefined) !== (args.slotName === undefined)) {
      throw new Error('itemText and slotName go together');
    }

    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) throw new Error('Lua client not initialized');

    const { output, base, unrecognisedLines } = await luaClient.calcWithDetail({
      ...hypothesis,
      useFullDPS: args.useFullDPS,
      fields: SIMULATE_FIELDS,
    });
    return { content: [{ type: 'text' as const, text: formatSimulation(args, output, base, unrecognisedLines) }] };
  });
}

// ── batch_modify ───────────────────────────────────────────────────────────

/** Stats compared after a live-window rollback, and shown in the result. */
const BATCH_VERIFY_FIELDS = [
  'CombinedDPS', 'TotalDPS', 'Life', 'EnergyShield', 'TotalEHP', 'Mana',
  'FireResist', 'ColdResist', 'LightningResist', 'ChaosResist', 'Str', 'Dex', 'Int',
];

/** Shown first when present in the delta; the rest are counted. */
const BATCH_REPORT_ORDER = [
  'FullDPS', 'CombinedDPS', 'TotalDPS', 'TotalEHP', 'Life', 'EnergyShield', 'Mana', 'ManaUnreserved',
  'Armour', 'Evasion', 'BlockChance', 'SpellBlockChance', 'EffectiveSpellSuppressionChance',
  'FireResist', 'ColdResist', 'LightningResist', 'ChaosResist',
  'PhysicalMaximumHitTaken', 'FireMaximumHitTaken', 'ColdMaximumHitTaken', 'LightningMaximumHitTaken', 'ChaosMaximumHitTaken',
  'Str', 'Dex', 'Int',
];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * After a live-window rollback PoB reloads the snapshot on a later frame. Poll the
 * stats until they match the pre-batch values (or time out) and say which.
 */
export async function verifyPendingRollback(
  getStats: (fields: string[]) => Promise<Record<string, any>>,
  before: Record<string, any>,
  timeoutMs = 10000,
): Promise<{ verified: boolean; differing: string[] }> {
  const keys = BATCH_VERIFY_FIELDS.filter((k) => typeof before[k] === 'number');
  let differing: string[] = keys;
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await sleep(400);
    try {
      const now = await getStats(keys);
      differing = keys.filter((k) => {
        const a = Number(now?.[k]);
        const b = Number(before[k]);
        return !Number.isFinite(a) || Math.abs(a - b) > 1e-6 * Math.max(1, Math.abs(b));
      });
      if (differing.length === 0) return { verified: true, differing };
    } catch { /* PoB mid-reload: try again */ }
  }
  return { verified: false, differing };
}

export function formatBatchDelta(applied: number, delta: Record<string, { before: number; after: number }> = {}): string {
  const keys = Object.keys(delta);
  const shown = BATCH_REPORT_ORDER.filter((k) => delta[k]);
  const lines = [`=== Batch applied: ${applied} change(s) ===`, ''];
  if (keys.length === 0) {
    lines.push('No calculated stat changed.');
  } else {
    for (const k of shown) {
      const { before, after } = delta[k];
      lines.push(`  ${k}: ${formatStat(before)} → ${formatStat(after)}  ${formatDelta(after - before, before)}`);
    }
    const others = keys.length - shown.length;
    if (others > 0) lines.push(`  (+${others} other calculated value(s) changed)`);
  }
  lines.push('', 'The build is changed but not saved. Save in PoB (or lua_save_build) to keep it.');
  return lines.join('\n');
}

export async function handleBatchModify(context: SimulateContext, changes: unknown) {
  return wrapHandler('batch modify', async () => {
    if (!Array.isArray(changes) || changes.length === 0) throw new Error('changes must be a non-empty array');
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) throw new Error('Lua client not initialized');

    const res = await luaClient.batchModify(changes as any, BATCH_VERIFY_FIELDS);
    if (res.ok) {
      return { content: [{ type: 'text' as const, text: formatBatchDelta(res.applied ?? changes.length, res.delta) }] };
    }

    let message = `Batch NOT applied. ${res.error ?? 'unknown error'}`;
    if (res.rollback === 'pending' && res.before) {
      const check = await verifyPendingRollback((f) => luaClient.getStats(f), res.before);
      message += check.verified
        ? '\nRollback verified: the restored build matches the pre-batch stats.'
        : `\nRollback NOT verified: ${check.differing.join(', ')} still differ from before. Check the build in PoB before continuing.`;
    }
    throw new Error(message);
  });
}
