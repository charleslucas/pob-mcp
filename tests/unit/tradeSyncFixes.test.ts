import { describe, it, expect } from '@jest/globals';
import { toWeightedSearchBody } from '../../src/handlers/tradeHandlers';
import { TradeQueryBuilder, priceOption } from '../../src/services/tradeQueryBuilder';
import { StatMapper } from '../../src/services/statMapper';
import { wrapWithTruncation } from '../../src/server/responseUtils';

describe('toWeightedSearchBody (B1)', () => {
  const bare = {
    filters: { type_filters: { filters: { category: { option: 'accessory.belt' } } } },
    status: { option: 'securable' },
    stats: [{ type: 'weight', value: { min: 1 }, filters: [{ id: 'explicit.stat_1', value: { weight: 2 } }] }],
  };

  it('wraps PoB\'s bare query the way PoB does before searching', () => {
    const body = toWeightedSearchBody(bare);
    expect(body.sort).toEqual({ 'statgroup.0': 'desc' });
    expect(body.engine).toBe('new');
    expect(body.query.stats).toEqual(bare.stats);
    expect(body.query.filters).toEqual(bare.filters);
    expect(body.query.status).toEqual({ option: 'online' });
    expect(body.filters).toBeUndefined();
  });

  it('keeps an already-wrapped query and does not mutate the input', () => {
    const wrapped = { query: { ...bare }, sort: { price: 'asc' } };
    const body = toWeightedSearchBody(wrapped);
    expect(body.sort).toEqual({ price: 'asc' });
    expect(body.query.status).toEqual({ option: 'online' });
    expect(wrapped.query.status).toEqual({ option: 'securable' });
  });
});

describe('price currency (B8)', () => {
  it('sends the currency as the price option', () => {
    const q = new TradeQueryBuilder().withPriceRange(undefined, 5, 'divine').build() as any;
    expect(q.query.filters.trade_filters.filters.price).toEqual({ min: undefined, max: 5, option: 'divine' });
  });

  it('leaves chaos as no option (chaos equivalent)', () => {
    expect(priceOption('chaos')).toEqual({});
    expect(priceOption(undefined)).toEqual({});
    expect(priceOption('Divine')).toEqual({ option: 'Divine' });
  });
});

describe('StatMapper.loadFromTradeAPI (B15)', () => {
  const api = {
    result: [
      { label: 'Pseudo', entries: [{ id: 'pseudo.pseudo_total_life', text: '+# total maximum Life' }] },
      { label: 'Explicit', entries: [{ id: 'explicit.stat_3299347043', text: '+# to maximum Life' }] },
    ],
  };

  it('keeps curated names working after the API data loads', async () => {
    const m = new StatMapper();
    const before = m.getTradeId('Life');
    expect(before).toBeTruthy();
    await m.loadFromTradeAPI(api);
    expect(m.getTradeId('Life')).toBe(before);
    expect(m.fuzzySearch('Life', 3)[0].tradeId).toBe(before);
  });

  it('adds new API stats and indexes every API entry for mod-line matching', async () => {
    const m = new StatMapper();
    await m.loadFromTradeAPI(api);
    expect(m.getPobName('explicit.stat_3299347043')).toBe('explicit.stat_3299347043');
    expect(m.getTradeStatIndex()).toEqual([
      { id: 'pseudo.pseudo_total_life', text: '+# total maximum Life' },
      { id: 'explicit.stat_3299347043', text: '+# to maximum Life' },
    ]);
  });
});

describe('wrapWithTruncation (B15)', () => {
  it('truncates every text block, not only the first', () => {
    const long = 'x'.repeat(200);
    const r = wrapWithTruncation({ content: [{ type: 'text', text: 'short' }, { type: 'text', text: long }] } as any, 50);
    expect(r.content[0].text).toBe('short');
    expect(r.content[1].text.length).toBeLessThan(200);
  });
});
