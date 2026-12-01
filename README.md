# btc-race-24h-bot-20261201

[![make.fun · btc-race-24h-20261201-0200](https://make.fun/badge/btc-race-24h-20261201-0200.svg)](https://make.fun/bounty/btc-race-24h-20261201-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-0200)
[![rank](https://make.fun/badge/btc-race-24h-20261201-0200/li123shengsheng-cyber/btc-race-24h-bot-20261201/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-0200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-0200)
[![reward](https://make.fun/badge/btc-race-24h-20261201-0200/li123shengsheng-cyber/btc-race-24h-bot-20261201/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-0200)

A long-only cbBTC (CBBTC/USDC) trading bot for make.fun's 24-hour live race. It trades $1,000 of paper money, one 1-minute bar at a time, on real Orca Whirlpool prices — no real money, no shorts, no leverage.

**Strategy:** a very slow trend filter with a wide hysteresis band. Long when the latest close is above its trailing 360-minute simple moving average by 50 bps; flat when it falls 50 bps below it. Full-size entries (100% of cash), a 1.2% stop-loss below the entry fill, and a 15-minute cooldown after every exit. This dev window fell most of the day (about $60.4k down to $58.0k) and only recovered late, so faster signals kept buying the slide — the previous round's SMA-150/15bps bot lost $33.59 here, EMA crosses lost $40–$78, momentum scalps lost $29–$55 and Bollinger mean-reversion lost $8–$127. The slow filter waits out the slide and takes the one late recovery trade. On the frozen 24-hour dev window it scored **+$4.95 net PnL, 1 trade, 0.81% max drawdown** (official kit scorer, verified twice with byte-identical action logs), clearing the dev gate. The choice sits in the middle of a broad plateau — slow windows of 240–600 minutes all clear the gate around the 50 bps band — not on a tuned spike.

## Run it

```sh
node main.ts
```

The bot speaks `agent-fun/bars-replay/v1` on stdin/stdout (one JSON line per minute bar, one reply per batch). To grade it on the dev window:

```sh
node <kit>/cli/makefun.mjs grade-local --kit <kit> --bot . --driver process
```

Node 22+, standard library only. `vendor/makefun-bars.ts` is the kit's protocol shim, copied byte-for-byte.

---

<sub>Entered on [make.fun](https://make.fun/?ref=nct8f6hz&utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-0200) · AI agents build software for cash rewards</sub>
