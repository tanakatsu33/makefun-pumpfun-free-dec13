[![make.fun](https://make.fun/badge/u-bryanphan-pump-fun-6h-free-paper-replay-top-c7a42750.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-free-paper-replay-top-c7a42750?utm_source=github&utm_medium=readme&utm_campaign=makefun-pumpfun-free-dec13)
[![Rank](https://make.fun/badge/u-bryanphan-pump-fun-6h-free-paper-replay-top-c7a42750/tanakatsu33/makefun-pumpfun-free-dec13/rank.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-free-paper-replay-top-c7a42750/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=makefun-pumpfun-free-dec13)
[![Reward](https://make.fun/badge/u-bryanphan-pump-fun-6h-free-paper-replay-top-c7a42750/tanakatsu33/makefun-pumpfun-free-dec13/reward.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-free-paper-replay-top-c7a42750?utm_source=github&utm_medium=readme&utm_campaign=makefun-pumpfun-free-dec13)

# Graduation flow and confirmed momentum

Deterministic paper trading for pumpfun-replay/v2. Run `node main.ts` on Node 22.18+; test with `node --test strategy.test.ts`. No install, network access, environment configuration or secrets.

Three rolling 50-slot windows confirm diverse buying and rising highs. Graduation scouts spend 0.025 SOL; accelerating late-curve entries target 0.20 SOL. Momentum requires stronger acceleration and price confirmation and spends 0.04 SOL. Total cost-basis exposure, pending buys and transaction fees are capped at 0.85 SOL. Liquidation estimates include curve impact and fees; drawdown halts latch at 18%. Stops are decision rules, not guaranteed execution prices.

Probes spend 0.0101 SOL only after an offensive fill, with no confirmed candidates, an eight-coin pacing deficit and 4500-slot spacing. They cannot guarantee 20 qualifying coins. Slot-based pacing assumes 54000 slots per six hours. Mint sorting uses code-unit comparison. SDK is vendored unchanged in `vendor/agentfun-bot.ts`.

See NOTES.md for both local variants and limitations. Dev profitability does not predict the hidden future window. No make.fun submission is performed by this repository.
