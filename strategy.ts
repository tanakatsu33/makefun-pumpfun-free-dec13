import type { Bot, BotState, Batch, OrderInput, TradeEventRecord } from './vendor/agentfun-bot.ts';
const SOL = 1_000_000_000n;
const cmp = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
type Tick = { slot: number; buy: boolean; amount: bigint; wallet: string; price: bigint };
type Leg = 'scout' | 'main' | 'momentum' | 'probe';
type Track = { leg: Leg; opened: number; peak: bigint; basis: bigint };
export function confirmation(ticks: Tick[], slot: number) {
  const bins = [0, 1, 2].map(() => ({ buy: 0n, sell: 0n, high: 0n }));
  const wallets = new Map<string, bigint>();
  let lastBuy = -1, price = 0n;
  for (const t of ticks) {
    const age = slot - t.slot;
    if (age < 0 || age >= 150) continue;
    const b = bins[2 - Math.floor(age / 50)];
    if (t.buy) { b.buy += t.amount; wallets.set(t.wallet, (wallets.get(t.wallet) ?? 0n) + t.amount); lastBuy = Math.max(lastBuy, t.slot); }
    else b.sell += t.amount;
    if (t.price > b.high) b.high = t.price;
    price = t.price;
  }
  const net = bins.map(b => b.buy - b.sell);
  const gross = bins.reduce((n, b) => n + b.buy, 0n);
  const diverse = wallets.size >= 12 && [...wallets.values()].every(v => v * 5n <= gross);
  const ok = diverse && net.every(n => n >= SOL) && bins[0].high < bins[1].high && bins[1].high < bins[2].high && bins[2].buy * 10n >= bins[1].buy * 9n;
  const accelerating = net[2] * 100n > net[1] * 115n;
  const momentum = ok && net[2] >= 2n * SOL && net[2] * 100n >= net[1] * 125n && bins[2].buy * 100n >= bins[1].buy * 110n && net[2] * 10n >= bins[2].buy * 7n && slot - lastBuy <= 10 && price * 100n >= bins[1].high * 102n && price * 100n >= bins[2].high * 99n;
  return { ok, accelerating, momentum, net: net[2], fresh: slot - lastBuy <= 10 };
}
export function probeAllowed(offensive: boolean, candidates: number, elapsed: number, trips: number, since: number) {
  const target = Math.min(24, Math.floor(elapsed * 24 / 54000));
  return offensive && candidates === 0 && target - trips >= 8 && since >= 4500;
}
export class Strategy implements Bot {
  history = new Map<string, Tick[]>();
  fees = new Map<string, bigint>();
  tracks = new Map<string, Track>();
  intents = new Map<string, Leg>();
  cooldown = new Map<string, number>();
  bought = new Map<string, bigint>();
  closed = new Set<string>();
  offensive = false;
  first = -1;
  lastProbe = -1_000_000;
  highEquity = 0n;
  halted = false;
  liquidation(s: BotState, mint: string, tokens: bigint) {
    const c = s.curves.get(mint);
    if (!c || c.virtual_token_reserves <= 0n) return 0n;
    let gross = tokens * c.virtual_quote_reserves / (c.virtual_token_reserves + tokens);
    if (gross > c.real_quote_reserves) gross = c.real_quote_reserves;
    const fee = this.fees.get(mint) ?? BigInt(s.hello.fees.protocol_bps_fallback + s.hello.fees.creator_bps_fallback);
    const net = gross - (gross * fee + 9999n) / 10000n - s.txFeeLamports();
    return net > 0n ? net : 0n;
  }
  onBatch(s: BotState, batch: Batch): OrderInput[] {
    if (this.first < 0) this.first = s.slot;
    for (const f of batch.fills) {
      const intendedLeg = this.intents.get(f.client_id);
      this.intents.delete(f.client_id);
      if (f.status !== 'filled') continue;
      if (f.side === 'buy') {
        const leg = intendedLeg ?? 'momentum';
        if (leg !== 'probe') this.offensive = true;
        this.bought.set(f.mint, (this.bought.get(f.mint) ?? 0n) + BigInt(f.quote_lamports));
        const old = this.tracks.get(f.mint);
        const basis = s.positions.get(f.mint)?.cost_lamports ?? BigInt(f.quote_lamports);
        const peak = old && old.basis > 0n ? old.peak * basis / old.basis : basis;
        this.tracks.set(f.mint, { leg, opened: old?.opened ?? f.slot, peak, basis });
      } else if (!s.positions.has(f.mint)) {
        if ((this.bought.get(f.mint) ?? 0n) >= 10_000_000n) this.closed.add(f.mint);
        this.tracks.delete(f.mint);
        this.cooldown.set(f.mint, f.slot + 600);
      }
    }
    for (const e of batch.events) if (e.event === 'TradeEvent') {
      const t = e as TradeEventRecord;
      const vq = BigInt(t.virtual_quote_reserves), vt = BigInt(t.virtual_token_reserves);
      const list = this.history.get(t.mint) ?? [];
      list.push({ slot: t.slot, buy: t.is_buy, amount: BigInt(t.quote_amount), wallet: t.user, price: vt > 0n ? vq * SOL / vt : 0n });
      this.history.set(t.mint, list);
      this.fees.set(t.mint, BigInt(t.fee_basis_points) + BigInt(t.creator_fee_basis_points));
    }
    for (const [mint, ticks] of this.history) {
      const recent = ticks.filter(t => s.slot - t.slot < 150);
      if (recent.length) this.history.set(mint, recent); else this.history.delete(mint);
    }
    let equity = s.cash, exposure = 0n;
    const busy = new Set<string>();
    for (const [mint, p] of s.positions) { equity += this.liquidation(s, mint, p.token_amount); exposure += p.cost_lamports; }
    for (const p of s.pending.values()) {
      busy.add(p.order.mint);
      equity -= s.txFeeLamports();
      exposure += s.txFeeLamports();
      if (p.order.side === 'buy') exposure += BigInt(p.order.quote_lamports);
    }
    if (this.highEquity === 0n) this.highEquity = BigInt(s.hello.capital.lamports);
    if (equity > this.highEquity) this.highEquity = equity;
    if (equity * 100n <= this.highEquity * 82n) this.halted = true;
    const orders: OrderInput[] = [];
    const cap = s.hello.caps.max_orders_per_batch;
    for (const mint of [...s.positions.keys()].sort(cmp)) {
      if (busy.has(mint) || orders.length >= cap) continue;
      const p = s.positions.get(mint)!;
      const tr = this.tracks.get(mint) ?? { leg: 'momentum' as Leg, opened: s.slot, peak: p.cost_lamports, basis: p.cost_lamports };
      const value = this.liquidation(s, mint, p.token_amount);
      tr.peak = value > tr.peak ? value : tr.peak;
      this.tracks.set(mint, tr);
      const age = s.slot - tr.opened;
      const momentum = tr.leg === 'momentum';
      const stop = momentum ? 96n : 93n;
      const trail = momentum ? 94n : 92n;
      const exit = this.halted || value * 100n <= p.cost_lamports * stop || value * 100n <= tr.peak * trail || age >= (tr.leg === 'probe' ? 50 : momentum ? 250 : 600) || (momentum && age >= 75 && value <= p.cost_lamports);
      if (exit) {
        orders.push({ side: 'sell', mint, token_amount: p.token_amount, max_slippage_bps: 1500 });
        busy.add(mint); exposure += s.txFeeLamports();
      }
    }
    if (this.halted) return orders;
    const candidates: { mint: string; leg: Leg; amount: bigint; rank: number }[] = [];
    for (const [mint, ticks] of this.history) {
      const c = s.curves.get(mint)!;
      if (c.complete || busy.has(mint) || s.slot < (this.cooldown.get(mint) ?? 0)) continue;
      const sig = confirmation(ticks, s.slot);
      if (!sig.ok || !sig.fresh) continue;
      const r = c.real_quote_reserves;
      const remaining = 85n * SOL - r;
      const projected = sig.net > 0n ? remaining * 50n / sig.net : 100000n;
      let leg: Leg | undefined;
      if (r >= 57n * SOL && r <= 83n * SOL && projected < 750n && sig.accelerating) leg = 'main';
      else if (r >= 20n * SOL && r < 57n * SOL && projected <= 1500n) leg = 'scout';
      else if (sig.momentum) leg = 'momentum';
      if (!leg) continue;
      const held = s.positions.get(mint);
      if (held && !(leg === 'main' && this.tracks.get(mint)?.leg === 'scout')) continue;
      const target = leg === 'main' ? 200_000_000n : leg === 'scout' ? 25_000_000n : 40_000_000n;
      const amount = target - (held?.cost_lamports ?? 0n);
      if (amount > 0n) candidates.push({ mint, leg, amount, rank: leg === 'main' ? 0 : leg === 'scout' ? 1 : 2 });
    }
    candidates.sort((a, b) => a.rank - b.rank || cmp(a.mint, b.mint));
    if (probeAllowed(this.offensive, candidates.length, s.slot - this.first, this.closed.size, s.slot - this.lastProbe)) {
      const mint = [...this.history.keys()].sort(cmp).find(m => !this.closed.has(m) && !s.positions.has(m) && !busy.has(m) && s.slot >= (this.cooldown.get(m) ?? 0) && !s.curves.get(m)?.complete && s.maxBuyLamports(m) >= 10_100_000n);
      if (mint) candidates.push({ mint, leg: 'probe', amount: 10_100_000n, rank: 3 });
    }
    // Existing sells already reserve one fee in liquidation equity, but cash must
    // reserve each newly emitted exit exactly once before funding entries.
    let cash = s.freeCashLamports() - BigInt(orders.length) * s.txFeeLamports();
    let count = s.committedPositionCount();
    for (const c of candidates) {
      const cost = c.amount + s.txFeeLamports();
      if (orders.length >= cap || exposure + cost > 850_000_000n || cash < cost || c.amount > s.maxBuyLamports(c.mint)) continue;
      if (!s.positions.has(c.mint) && count >= s.hello.caps.max_open_positions) continue;
      const client_id = s.clientId();
      this.intents.set(client_id, c.leg);
      orders.push({ side: 'buy', mint: c.mint, quote_lamports: c.amount, max_slippage_bps: 500, client_id });
      if (c.leg === 'probe') this.lastProbe = s.slot;
      exposure += cost; cash -= cost; if (!s.positions.has(c.mint)) count++;
    }
    return orders;
  }
}
