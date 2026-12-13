# Local evaluation

## First draft

Kit: u-bryanphan-pump-fun-6h-free-paper-replay-top-c7a42750, dataset src-calib (128058 events). System Node v24.22.1 CLI, process driver. Command from kit directory: `node cli/makefun.mjs grade-local --kit . --bot /home/hatch/workspace/makefun/pumpfun-free-dec13-repo --driver process --worktree --save /tmp/pumpfree-dec13-draft`.

- Net PnL: **-0.336703872 SOL**; maximum drawdown: **3.9820152%**.
- 180 fills, 67 qualifying coins, 89 round trips; 7 rejected, 2 failed transactions.
- Curve fees 0.116146288 SOL; transaction fees 0.019110000 SOL.
- Double-fee net PnL: -0.466671139 SOL.
- Top three coins made 73% of gains; excluding them PnL approximately -0.43 SOL.
- Tests: 7/7. Two executions matched; L1 regrade reproduced byte for byte.
- Action log: `5d0423c6020340ffd063c43ab8bd6cc6967d278d8fd3320c04705cba6590a812`.
- Result: `b5d9192a03b3136b2865507abb97b1f8e7e8a115db7cebb66bc3d0243a9544ed`.

The initial test command's following git status failed because the directory was not initialized; tests had passed. Initialized a new repository and graded its worktree, not HEAD.

## Review and revision

1. Scout-to-main top-ups retain a peak in the smaller basis: scale the peak by new/old basis while keeping original holding age.
2. Equity omits pending transaction fees: deduct them for a conservative drawdown estimate. The initial suspicion that prospective exit fees were double-reserved was incorrect: rereading showed the cash calculation already reserves each new sell fee exactly once. That calculation remains unchanged.
3. Graduation confirmation can persist after buying stalls: require a buy within ten slots for all offensive entries.
4. Add tests for top-up scaling, stale graduation, accelerating main sizing, drawdown halt and pending exposure.

Both offensive graduation sizing and tightened momentum remain. Resolved intent records are now deleted. Graduation projection assumes an 85 SOL completion level and constant latest-window flow. No evidence here proves either leg profitable.

## Revised variant — ships

Same command with `--save /tmp/pumpfree-dec13-revised`; worktree grading ensures the actual uncommitted revision was evaluated.

| Metric | Draft | Revised (ships) |
| --- | ---: | ---: |
| Net PnL (SOL) | -0.336703872 | -0.365521766 |
| Maximum drawdown | 3.9820152% | 3.9205345% |
| Fills | 180 | 174 |
| Qualifying coins | 67 | 65 |
| Round trips | 89 | 86 |
| Rejected / failed | 7 / 2 | 7 / 2 |
| Curve fees (SOL) | 0.116146288 | 0.113898230 |
| Transaction fees (SOL) | 0.019110000 | 0.018480000 |
| Double-fee PnL (SOL) | -0.466671139 | -0.492279772 |
| Tests | 7/7 | 12/12 |

**Ship the revision for accounting correctness, not better dev PnL.** It lost an additional 0.028817894 SOL. Both variants pass sample activity/drawdown guardrails and both fail to beat cash. Neither is profitable or prize-eligible on this sample. The revised top three coins made 62% of gains; excluding them PnL is approximately -0.42 SOL. Reported 90% PnL interval: -0.709476911 to -0.092906458 SOL. No parameter sweep or claim of expected hidden-window profit.

Both executions matched; L1 regrade reproduced byte for byte. Revised action log: `49f563293ef849d51598c1e3797ba25ae6c736961ca517f020734b4cf7ac6bf2`. Revised result: `b185cfc400f2c0f9d3c612b6aa08687a620538f412e3f8025af5471de84afc0e`.

Tests cover confirmation entry, domination/weak-flow/nonacceleration rejection, probe boundaries, stale graduation, accelerating main sizing, top-up peak scaling/age, pending exposure, drawdown halt and repeatability. Git whitespace validation passed. Tests on the final repository are also run using the available Node 22 runtime before publication.

## Limitations

Negative dev PnL is not prize-eligible even with guardrails met. Future six-hour hidden data may differ. Stops use estimated impact/fee-adjusted proceeds; latency, failed transactions, fee fallback and price gaps can exceed thresholds. Probes are subordinate pacing trades, never a probe-only mode, and cannot guarantee sufficient qualifying coins or sale size. Pacing approximates six hours as 54000 slots.

No secrets, environment configuration, network code or external runtime code. Unchanged kit SDK is vendored. No transcript bundle supplied to these local grades, hence unpriced/absent-provenance warnings; the worker must bundle recorded build sessions and run submission checks. No make.fun submission made. Process runtime differs from server Node 22.23.4; grader Node differs from server v26.13.1, so result hashes cannot equal server hashes. No stress sweep performed yet.
