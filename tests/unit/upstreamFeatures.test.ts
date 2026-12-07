import { describe, it, expect, jest } from '@jest/globals';
import { analyzeMaxHits, analyzeDefenses, formatDefensiveAnalysis, summariseResistanceSweep } from '../../src/defensiveAnalyzer';
import { runResistanceSweep } from '../../src/services/resistanceSweep';
import {
  formatSimulation, handleLuaSimulate, SIMULATE_FIELDS,
  verifyPendingRollback, formatBatchDelta, handleBatchModify,
} from '../../src/handlers/simulateHandlers';
import { handleGenerateWeightedTradeQuery } from '../../src/handlers/tradeHandlers';
import { decodeTradeUrl } from '../../src/services/tradeUrl';

const STATS = {
  Life: 5000, EnergyShield: 0, TotalEHP: 50000,
  FireResist: 75, ColdResist: 60, LightningResist: 76, ChaosResist: 20,
  FireResistOverCap: 10, LightningResistOverCap: 5,
  PhysicalMaximumHitTaken: 9000, FireMaximumHitTaken: 20000, ColdMaximumHitTaken: 14000,
  LightningMaximumHitTaken: 20000, ChaosMaximumHitTaken: 7000,
};

describe('analyzeMaxHits (F1)', () => {
  it('ranks damage types by max hit, lowest first, and finds the resisted floor', () => {
    const m = analyzeMaxHits(STATS);
    expect(m.entries.map((e) => e.type)).toEqual(['Chaos', 'Physical', 'Cold', 'Fire', 'Lightning']);
    expect(m.binding?.type).toBe('Chaos');
    expect(m.resistedBinding?.type).toBe('Chaos');
    expect(m.headroomRatio).toBeCloseTo(9000 / 7000);
    expect(m.entries.find((e) => e.type === 'Fire')?.atCap).toBe(true);
    expect(m.entries.find((e) => e.type === 'Cold')?.atCap).toBe(false);
  });

  it('puts the binding constraint in the defence report and its recommendations', () => {
    const a = analyzeDefenses(STATS);
    const binding = a.recommendations.find((r) => r.category === 'binding');
    expect(binding?.issue).toMatch(/Chaos at 7,000 max hit/);
    expect(formatDefensiveAnalysis(a)).toMatch(/Binding Constraint/);
  });

  it('says resistance is not the lever when physical is lowest', () => {
    const a = analyzeDefenses({ ...STATS, PhysicalMaximumHitTaken: 3000 });
    const binding = a.recommendations.find((r) => r.category === 'binding');
    expect(binding?.solutions[0]).toMatch(/Resistance is not the lever/);
  });

  it('reports unavailable when PoB gives no max hits', () => {
    expect(analyzeMaxHits({ Life: 100 }).available).toBe(false);
  });
});

describe('resistance sweep (F1)', () => {
  it('summarises where the floor changes hands', () => {
    const s = summariseResistanceSweep('Chaos', { resist: 20, floor: 7000, bindingType: 'Chaos' }, [
      { delta: 5, resist: 25, floor: 7600, bindingType: 'Chaos' },
      { delta: 10, resist: 30, floor: 8300, bindingType: 'Chaos' },
      { delta: 15, resist: 35, floor: 9000, bindingType: 'Physical' },
    ]);
    expect(s.stopAt?.delta).toBe(15);
    expect(s.handsOverTo).toBe('Physical');
    expect(s.floorGain).toBe(2000);
  });

  it('sweeps through a carrier item without changing the build', async () => {
    const calls: any[] = [];
    const client = {
      getItems: async () => [{ slot: 'Ring 2', raw: 'Rarity: RARE\nX\nIron Ring' }],
      calcWithDetail: async (p: any) => {
        calls.push(p);
        const m = /\+(\d+)% to Chaos Resistance/.exec(p.repItem);
        const add = m ? Number(m[1]) : 0;
        const out = { ...STATS, ChaosResist: 20 + add, ChaosMaximumHitTaken: 7000 + add * 150 };
        return { output: out, base: STATS };
      },
    };
    const r = await runResistanceSweep(client, 'Chaos', { step: 5, maxDelta: 60 });
    // Chaos (7000 + 150 per point) passes Cold's 14000 after +50%; physical is not a resisted type.
    expect(r.summary?.handsOverTo).toBe('Cold');
    expect(calls.every((c) => c.repSlotName === 'Ring 2')).toBe(true);
    expect(calls[0].fields).toContain('ChaosMaximumHitTaken');
  });
});

describe('lua_simulate (F1)', () => {
  const base = { CombinedDPS: 1000, TotalEHP: 50000, Life: 5000, Str: 100, ReqStr: 90, FireResist: 75 };

  it('reports deltas and leaves headline stats in even when unchanged', () => {
    const text = formatSimulation({ itemText: 'x', slotName: 'Ring 1' }, { ...base, CombinedDPS: 1100 }, base);
    expect(text).toMatch(/Ring 1 swapped/);
    expect(text).toMatch(/Combined DPS: 1,000 → 1,100 {2}\+100 \(\+10\.0%\)/);
    expect(text).toMatch(/Effective HP: 50,000 → 50,000 {2}unchanged/);
  });

  it('flags an unmet attribute requirement the change creates', () => {
    const text = formatSimulation({ itemText: 'x', slotName: 'Ring 1' }, { ...base, Str: 80 }, base);
    expect(text).toMatch(/Strength: needs 90, has 80/);
    expect(text).not.toMatch(/already unmet/);
  });

  it('warns when nothing moved and lists unrecognised item lines', () => {
    const text = formatSimulation({ toggleFlask: 2 }, base, base, ['Some odd line']);
    expect(text).toMatch(/None of the stats above moved/);
    expect(text).toMatch(/Some odd line/);
  });

  it('rejects an empty hypothesis and an item without a slot', async () => {
    const ctx = { getLuaClient: () => ({}) as any, ensureLuaClient: async () => {} };
    await expect(handleLuaSimulate(ctx, { useFullDPS: true })).rejects.toThrow(/nothing to simulate/);
    await expect(handleLuaSimulate(ctx, { itemText: 'x' })).rejects.toThrow(/go together/);
  });

  it('asks calc_with for the requirement and max-hit fields', () => {
    expect(SIMULATE_FIELDS).toEqual(expect.arrayContaining(['ReqStr', 'Str', 'ChaosMaximumHitTaken']));
  });
});

describe('generate_weighted_trade_query (F2)', () => {
  it('builds a verified offline link from PoB\'s bare query, scaled floor', async () => {
    const bare = {
      filters: { type_filters: { filters: { category: { option: 'accessory.belt' } } } },
      status: { option: 'securable' },
      stats: [{ type: 'weight', value: { min: 100 }, filters: [{ id: 'explicit.stat_1', value: { weight: 2 } }] }],
    };
    const client = { generateWeightedTradeQuery: jest.fn<any>().mockResolvedValue({ query: bare }) };
    const ctx = { getLuaClient: () => client as any, ensureLuaClient: async () => {} };
    const text = (await handleGenerateWeightedTradeQuery(ctx, { slot: 'Belt', league: 'Standard', weight_scale: 0.5 })).content[0].text;
    expect(text).toMatch(/verified/);
    expect(text).toMatch(/weight floor 50 \(PoB's 100 × 0.5\)/);
    const url = /🔗 (\S+)/.exec(text)![1];
    const decoded: any = decodeTradeUrl(url);
    expect(decoded.ok ?? true).toBeTruthy();
    expect(JSON.stringify(decoded)).toMatch(/explicit\.stat_1/);
  });
});

describe('batch_modify (F3)', () => {
  it('formats the changed stats it knows, and counts the rest', () => {
    const text = formatBatchDelta(2, { Life: { before: 100, after: 150 }, SomethingElse: { before: 1, after: 2 } });
    expect(text).toMatch(/Batch applied: 2 change/);
    expect(text).toMatch(/Life: 100 → 150/);
    expect(text).toMatch(/\+1 other calculated value/);
  });

  it('verifies a pending rollback by polling until the stats match', async () => {
    let calls = 0;
    const getStats = async () => (++calls < 2 ? { Life: 1 } : { Life: 5000 });
    const r = await verifyPendingRollback(getStats as any, { Life: 5000 }, 5000);
    expect(r.verified).toBe(true);
  });

  it('reports a failed batch, including the rollback check', async () => {
    const client = {
      batchModify: async () => ({ ok: false, error: 'change 2 (set_level) failed: x', rollback: 'pending', before: { Life: 5000 } }),
      getStats: async () => ({ Life: 5000 }),
    };
    const ctx = { getLuaClient: () => client as any, ensureLuaClient: async () => {} };
    await expect(handleBatchModify(ctx, [{ type: 'set_level', level: 5 }])).rejects.toThrow(/Batch NOT applied\. change 2[\s\S]*Rollback verified/);
  });
});
