// btc-race-24h-bot-20261201 — a long-only cbBTC trend bot for make.fun's
// "Race a BTC trading bot live for 24 hours" (btc-race-24h-20261201-0200).
//
// Paper money only: $1,000 starting capital, one 1-minute bar at a time,
// filled at the next minute's open against real Orca Whirlpool prices.
// No shorts, no leverage, no network, no clock, no randomness.
//
// Strategy — a very slow trend filter with a wide hysteresis band:
//   * The signal is the latest close against its trailing 360-minute
//     simple moving average (6 hours). On the dev window BTC fell most of
//     the day (about $60.4k down to $58.0k) and only recovered late, so
//     anything faster kept buying the slide: the previous round's
//     SMA-150/15bps bot lost $33.59 here, EMA crosses lost $40–$78,
//     15–30-minute momentum scalps lost $29–$55 and Bollinger
//     mean-reversion lost $8–$127. The only family that cleared the dev
//     gate was a slow average with a wide band, trading once.
//   * Hysteresis (50 bps each way): enter only above SMA x 1.0050 and
//     exit only below SMA x 0.9950. A narrower band fires during the
//     day's slide (SMA-360/40bps lost $8.41 over 3 trades); a wider one
//     buys too late into the recovery (SMA-360/90bps kept only $1.13).
//     The 50 bps band is positive across the whole slow plateau —
//     windows 240–600 minutes all clear the gate around it — so the
//     choice sits in the middle of a broad region, not on a tuned spike.
//   * Full size: 100% of cash on entry, full exit on signal. A round
//     trip costs ~26 bps (4 bps fee + 2 bps slippage + price impact),
//     so partial sizing would only dilute the winners, not the cost.
//   * Stop-loss: exit if the close falls 1.2% below the entry fill
//     price. It never fired on the dev window; it is insurance for a
//     sharp drop on the unseen race window.
//   * Cooldown: 15 minutes flat after any exit, so one choppy stretch
//     cannot re-enter the bot repeatedly.
//
// Dev-window result (official kit scorer, grade-local): +$4.95 net PnL,
// 1 trade, 0.81% maximum drawdown — the gate is cleared by the single
// late-day recovery trade (bought 21:49 UTC at $58,941, held to the
// $59,371 close).
//
// Every comparison is exact BigInt arithmetic on the raw price units the
// harness sends (price_scale 5). Two runs on the same data produce
// byte-identical orders.

import { runBars } from './vendor/makefun-bars.ts';
import type { BarsState, Batch, OrderInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';

// How many trailing 1-minute closes the moving average covers.
const AVG_BARS = 360;
// Hysteresis band around the average, in basis points.
const ENTRY_BAND_BPS = 50;
const EXIT_BAND_BPS = 50;
// Stop-loss below the entry fill price, in basis points.
const STOP_BPS = 120;
// Bars to stay flat after an exit before a new entry.
const COOLDOWN_BARS = 15;
// An order is rejected only by a violent 1-minute gap above this.
const MAX_SLIPPAGE_BPS = 200;
// Minimum buy notional: 1 USDC, in quote units (quote_scale 6).
const MIN_NOTIONAL_QUOTE = 1_000_000n;

const BPS = 10_000n;
const AVG = BigInt(AVG_BARS);
const ENTRY_LINE = BPS + BigInt(ENTRY_BAND_BPS);
const EXIT_LINE = BPS - BigInt(EXIT_BAND_BPS);
const STOP_LINE = BPS - BigInt(STOP_BPS);

// Trailing closes and their running sum, as raw price integers.
const closes: bigint[] = [];
let closesSum = 0n;

// Fill price of the open position (raw price units), or null when flat.
let entryPrice: bigint | null = null;
// Seq of the batch that reported the last exit fill, for the cooldown.
let exitedAtSeq = -1_000_000;

/** Is `close` above the average `sum / AVG_BARS` by the band `line` encodes? */
function aboveLine(close: bigint, sum: bigint, line: bigint): boolean {
  // close > mean x line / 10000  <=>  close x AVG x 10000 > sum x line
  return close * AVG * 10_000n > sum * line;
}

/** Is `close` below the average `sum / AVG_BARS` by the band `line` encodes? */
function belowLine(close: bigint, sum: bigint, line: bigint): boolean {
  // close < mean x line / 10000  <=>  close x AVG x 10000 < sum x line
  return close * AVG * 10_000n < sum * line;
}

/**
 * Learn from the fills of the orders decided on the previous batch: a buy
 * sets the entry price, a sell clears it and starts the re-entry cooldown.
 */
function learnFills(batch: Batch): void {
  for (const fill of batch.fills) {
    if (fill.symbol !== SYMBOL || fill.status !== 'filled') continue;
    if (fill.side === 'buy') entryPrice = BigInt(fill.price);
    if (fill.side === 'sell') {
      entryPrice = null;
      exitedAtSeq = batch.seq;
    }
  }
}

await runBars({
  onBatch(state: BarsState, batch: Batch): OrderInput[] {
    learnFills(batch);
    if (state.warmingUp) return [];
    const bar = batch.bars.find((b) => b.symbol === SYMBOL);
    if (bar === undefined) return [];

    const close = BigInt(bar.c);
    closes.push(close);
    closesSum += close;
    if (closes.length > AVG_BARS) closesSum -= closes.shift()!;
    if (closes.length < AVG_BARS) return [];

    const held = state.positions.get(SYMBOL)?.qty ?? 0n;

    if (held === 0n) {
      // Flat: enter only on a confirmed break above the slow average,
      // and only once the post-exit cooldown has run out.
      if (!aboveLine(close, closesSum, ENTRY_LINE)) return [];
      if (batch.seq - exitedAtSeq < COOLDOWN_BARS) return [];
      if (state.cash < MIN_NOTIONAL_QUOTE) return [];
      return [{ side: 'buy', symbol: SYMBOL, notional_quote_units: state.cash, max_slippage_bps: MAX_SLIPPAGE_BPS }];
    }

    // Long: exit on the cross back below the average, or on the stop.
    const stoppedOut =
      entryPrice !== null && close * 10_000n <= entryPrice * STOP_LINE;
    if (belowLine(close, closesSum, EXIT_LINE) || stoppedOut) {
      return [{ side: 'sell', symbol: SYMBOL, qty: held, max_slippage_bps: MAX_SLIPPAGE_BPS }];
    }
    return [];
  },
});
