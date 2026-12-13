import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Strategy, confirmation, probeAllowed } from './strategy.ts';
import { BotState } from './vendor/agentfun-bot.ts';
import type { Hello, Batch, Fill, TradeEventRecord } from './vendor/agentfun-bot.ts';
const SOL = 1_000_000_000n;
const mint = '11111111111111111111111111111111';
const hello = { type: 'hello', protocol: 'agent-fun/replay/v2', capital: { lamports: '10000000000' }, caps: { max_open_positions: 8, max_orders_per_batch: 8, max_order_bps_of_real_reserve: 100 }, fees: { protocol_bps_fallback: 100, creator_bps_fallback: 50, base_fee_lamports: '5000', priority_fee_lamports: '10000' }, latency_slots: 1, seed: '1' } as Hello;
function ticks() {
  return [0, 1, 2].flatMap(w => Array.from({ length: 12 }, (_, i) => ({ slot: w * 50 + 37 + i, buy: true, amount: BigInt(150 + w * 100) * 1_000_000n, wallet: `w${i}`, price: BigInt(100 + w * 10) })));
}
function batch(): Batch {
  return { type: 'batch', slot: 149, seq: 0, fills: [], marks: [], account: { cash_lamports: hello.capital.lamports, positions: [] }, events: ticks().map(t => ({ event: 'TradeEvent', mint, slot: t.slot, user: t.wallet, is_buy: t.buy, quote_amount: t.amount.toString(), virtual_quote_reserves: (40n * SOL).toString(), virtual_token_reserves: (40n * SOL * SOL / t.price).toString(), real_quote_reserves: (30n * SOL).toString(), real_token_reserves: '100000000', fee_basis_points: '100', creator_fee_basis_points: '50' } as TradeEventRecord)) };
}
test('three-window confirmation and accelerated momentum', () => {
  assert.equal(confirmation(ticks(), 149).ok, true);
  assert.equal(confirmation(ticks(), 149).momentum, true);
});
test('dominating wallet rejected', () => assert.equal(confirmation(ticks().map(t => ({ ...t, wallet: 'one' })), 149).ok, false));
test('weak flow rejected', () => assert.equal(confirmation(ticks().map(t => ({ ...t, amount: 1n })), 149).ok, false));
test('nonaccelerating momentum rejected', () => assert.equal(confirmation(ticks().map(t => ({ ...t, amount: 150_000_000n })), 149).momentum, false));
test('probe boundaries and capped pacing', () => {
  assert.equal(probeAllowed(false, 0, 54000, 0, 4500), false);
  assert.equal(probeAllowed(true, 1, 54000, 0, 4500), false);
  assert.equal(probeAllowed(true, 0, 54000, 16, 4499), false);
  assert.equal(probeAllowed(true, 0, 54000, 16, 4500), true);
  assert.equal(probeAllowed(true, 0, 108000, 17, 9000), false);
});
test('confirmation produces offensive scout entry', () => {
  const s = new BotState(hello), bot = new Strategy(), b = batch(); s.applyBatch(b);
  const orders = bot.onBatch(s, b);
  assert.equal(orders.length, 1); assert.equal(orders[0].side, 'buy');
  assert.equal((orders[0] as any).quote_lamports, 25_000_000n);
});
test('stale graduation flow cannot open a position', () => {
  const s = new BotState(hello), bot = new Strategy(), b = batch();
  b.events = b.events.map(e => ({ ...e, slot: e.slot - 15 }));
  s.applyBatch(b); assert.equal(bot.onBatch(s, b).length, 0);
});
test('accelerating graduation main spends 0.20 SOL', () => {
  const s = new BotState(hello), bot = new Strategy(), b = batch();
  b.events = b.events.map(e => ({ ...e, real_quote_reserves: (65n * SOL).toString() } as TradeEventRecord));
  s.applyBatch(b);
  assert.equal((bot.onBatch(s, b)[0] as any).quote_lamports, 200_000_000n);
});
test('top-up scales peak and preserves scout holding age', () => {
  const s = new BotState(hello), bot = new Strategy(), b = batch();
  b.slot = 160;
  b.account.positions = [{ mint, token_amount: '1000000', cost_lamports: '200000000' }];
  b.fills = [{ client_id: 'topup', mint, side: 'buy', status: 'filled', quote_lamports: '175000000', slot: 160 } as Fill];
  bot.intents.set('topup', 'main');
  bot.tracks.set(mint, { leg: 'scout', opened: 100, peak: 30_000_000n, basis: 25_000_000n });
  s.applyBatch(b); bot.onBatch(s, b);
  assert.equal(bot.tracks.get(mint)?.peak, 240_000_000n);
  assert.equal(bot.tracks.get(mint)?.opened, 100);
  assert.equal(bot.intents.size, 0);
});
test('pending buys reserve exposure and transaction fees', () => {
  const s = new BotState(hello), bot = new Strategy(), b = batch(); s.applyBatch(b);
  s.recordOrders(s.toOrders([{ side: 'buy', mint: '22222222222222222222222222222222', quote_lamports: 830_000_000n, max_slippage_bps: 500 }]));
  assert.equal(bot.onBatch(s, b).length, 0);
});
test('18 percent drawdown latches and liquidates', () => {
  const s = new BotState(hello), bot = new Strategy(), b = batch();
  b.account.cash_lamports = '8000000000';
  b.account.positions = [{ mint, token_amount: '1000000', cost_lamports: '25000000' }];
  s.applyBatch(b); const orders = bot.onBatch(s, b);
  assert.equal(bot.halted, true); assert.equal(orders[0].side, 'sell');
  const next = { ...b, seq: 1, slot: 150, events: [], fills: [], account: { cash_lamports: '10000000000', positions: [] } };
  s.applyBatch(next); assert.equal(bot.onBatch(s, next).length, 0); assert.equal(bot.halted, true);
});
test('independent executions produce byte-identical replies', () => {
  const run = () => { const s = new BotState(hello), bot = new Strategy(), b = batch(); s.applyBatch(b); return JSON.stringify(s.toOrders(bot.onBatch(s, b))); };
  assert.equal(run(), run());
});
