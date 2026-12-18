# Replace `x402-deploy withdraw` (which calls an endpoint no facilitator has) with an on-chain balance check of the payout wallet

**How to run:** paste this whole file into a fresh Claude Code chat opened at the root of `nirholas/x402-deploy` (or say "run prompts/13-withdraw-to-balance.md"). Self-contained; depends on no other order; safe to run alone, in any order and in parallel with every other order. Path: `prompts/13-withdraw-to-balance.md`. Reads public chain state only; signs nothing.

**Priority:** P2 (a command that always fails, and docs that promise flags it never had) · **Area:** CLI · **Dev port:** 6521 · **Written:** 2026-12-18 · **Source:** `TODO.md`, "Found along the way": "`x402-deploy withdraw` posts to a facilitator `/withdraw` endpoint that no facilitator has ... the command should be removed or turned into a balance check."

## Operating clause (binding)

- Read `CLAUDE.md` and `AGENTS.md` at the x402-deploy repo root first. They override this file where they disagree, except the push rule below, which is the owner's direct instruction.
- Finish 100% in this session. Never end with a question, an option list, a plan you did not execute, or "next steps" an agent could have done. Make the judgment call and note it in one line in the report.
- One task. Stay inside it. Bugs outside scope go in the report under "Found, not fixed".
- **Commit and push to `main` after every verified piece** (owner instruction 2026-12-18; the workspace can be wiped at any moment). `git pull --rebase` first, then `git push origin main`; never force-push, never open a PR or a branch. Work that does not build yet: push a snapshot to a hidden ref `git push origin HEAD:refs/wip/13-withdraw-to-balance` (not a branch) and delete that ref (`git push origin :refs/wip/13-withdraw-to-balance`) once the work is on main. This order is the owner's approval to push; it is NOT approval to deploy, publish or post.
- Commit identity: `nirholas <22895867+nirholas@users.noreply.github.com>` only. Check `git config user.email` before the first commit; never commit as `nich` or any other email.
- Stage explicit paths only (never `git add -A` / `git add .`); other sessions may run other orders in the same checkout. Never `git stash`, reset or revert files you did not change. Re-read a file right before editing it. Commit messages describe the diff: `type(scope): what changed and why`.
- Repo rules from `AGENTS.md`, binding here: payment verification stays fail-closed (release a resource only after the facilitator settles; keep the replay guard on the EIP-3009 nonce and the settlement ledger in `src/gateway/settlement.ts`); never log, store or request private keys in product code (`payment.wallet` is a public address; throwaway keys generated in memory inside a test are fine and never leave the test); change `src/types/config.ts` and the docs together; do not bump `version` in `package.json` and do not publish; do not add GitHub Actions workflows; match the existing code style; run `npm run lint`, `npm run typecheck` and `npm test` before every commit.
- From `CLAUDE.md`: run long commands in the background, and stop every process and terminal you start (servers, anvil, Redis) when its step is done, success or failure.
- Real implementations only: no mocks or fake data in product code, no placeholders, no TODO comments, no stubs, no commented-out code, no fake loading. Test doubles belong in `tests/` only. Bug fixes are test-first (failing test, fix, passing test, committed together).
- Never write the em-dash or en-dash characters anywhere (code, docs, generated templates, commits).
- Stop-and-ask gates (do everything else around them, batch every ask into ONE message at the end): production deploys, publishing to npm, PyPI or any registry, posting to X or any outside channel, opening PRs or issues on repos the owner does not own, spending or moving real funds, signing mainnet transactions, paying an x402 endpoint on mainnet, creating accounts, destroying data that cannot be regenerated. Testnets, forks (anvil) and local validators are fine. Never use anvil or Hardhat default keys as payers or payees: their addresses are publicly swept; generate fresh keys.
- Secrets never go into git or the transcript. Keys live in mode-600 files under `~/.config/x402-deploy/`. Never read other sessions' environment variables or processes to find a key.
- Disk: `/home` is usually full on this machine. Clone and build in `/tmp` (`git clone --filter=blob:none https://github.com/nirholas/x402-deploy.git /tmp/13-withdraw-to-balance`), pass `--cache /tmp/npm-cache` to npm, and push often because `/tmp` is wiped on restart.
- Build on the official x402 packages (`@x402/*`, Python `x402`) instead of hand-writing the wire format (TODO.md decision 2026-12-18). Don't onboard a new paid third-party API without the owner's yes.
- Docs and generated text promise only what the code does at run time. Never call Coinbase a "partner".
- Ports: tests listen on port 0. If you start a server by hand, use **6521** (and 6521 + 1 for a second process); never a port another order uses.
- When every definition-of-done line is verified: tick the matching box in `TODO.md` with the commit hash, and `git mv prompts/13-withdraw-to-balance.md prompts/done/13-withdraw-to-balance.md` in its own closing commit, then push. If only an owner step remains, leave the file where it is and add a dated `**Status (YYYY-MM-DD):**` line under the title naming that step.
- Append a dated entry to `prompts/PROGRESS.md` when you stop, finished or not: the order file name, commits pushed, tests run, what is left. Never edit an earlier entry.

## Step 0: re-derive the current state

```bash
df -h /home /tmp
git clone --filter=blob:none https://github.com/nirholas/x402-deploy.git /tmp/13-withdraw-to-balance 2>/dev/null || git -C /tmp/13-withdraw-to-balance pull --rebase
cd /tmp/13-withdraw-to-balance && git log --oneline -8
grep -n "withdraw" TODO.md; tail -30 prompts/PROGRESS.md
cat src/cli/commands/withdraw.ts | head -40
grep -rn "withdraw" src --include=*.ts | grep -v "src/cli/commands/withdraw.ts"
grep -rn "withdraw" README.md docs llms.txt llms-full.txt examples tests | head -30
grep -n "SUPPORTED_CHAINS\|export function\|export class" src/gateway/multi-chain.ts | head
npm ci --cache /tmp/npm-cache && npm test 2>&1 | tail -5
```

If `src/cli/commands/withdraw.ts` is gone or no longer calls `/withdraw`, and a balance command exists, this landed: run the Definition of done checks, fix gaps, close out.

## What is known (re-verify)

- `src/cli/commands/withdraw.ts` `withdrawCommand()`: loads `x402.config.json` with `X402ConfigSchema`, fetches earnings from `DashboardAPI` (`src/dashboard/api.ts`, default base URL `https://api.x402.host/dashboard`) via `getEarnings` and `getPendingEarnings`, falls back to zeros on error ("Using local data if available"), then, after a confirm prompt, POSTs `{ project, wallet, amount, network }` to `${payment.facilitator || "https://x402.org/facilitator"}/withdraw` and prints a "Withdrawal Successful" box with `result.txHash || "pending"`. No x402 facilitator has `/withdraw`: x402 pays the seller's `payTo` wallet directly at settlement, so there is nothing to withdraw.
- References: `src/cli/index.ts` registers `withdraw` (`.command("withdraw")` ... `.action(withdrawCommand)`); `src/cli/commands/completions.ts` lists it in bash, zsh ("withdraw:Withdraw earnings"), fish and PowerShell completions; `README.md` command table ("Withdraw earnings through the facilitator") and FAQ "How do I get paid and withdraw?"; `docs/examples.md`; `docs/dashboard.md` documents `withdraw --balance`, `--amount 100`, `--to`, `--dry-run` and automatic withdrawals, none of which exist; `tests/unit/dashboard.test.ts` has "should validate withdrawal amount", which tests a function defined inside the test, not product code.
- Building blocks for a real balance check: `src/gateway/multi-chain.ts` `SUPPORTED_CHAINS` maps CAIP-2 ids (`eip155:8453`, `eip155:84532`, `eip155:42161`, `eip155:137`, `eip155:1`) to viem chains and token addresses (USDC, USDT, DAI) and creates public clients with optional custom RPC URLs. `viem` is a dependency. The config's `payment.wallet`, `payment.network`, `payment.token` say what to read. Solana networks are in the config enum; read SPL balances only if the gateway accepts Solana on main (Step 0), otherwise print that the network is not supported by this command yet.
- `x402-deploy status` already checks the facilitator with `/supported` (`src/cli/commands/status.ts`).

## Tasks

1. Baseline: `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`.
2. Decide and record in the report: turn it into a balance check (expected; the TODO prefers it and it is useful) rather than deleting it outright. Name: `x402-deploy balance`, with `withdraw` kept as an alias for one release that prints one line ("x402 pays your wallet directly at settlement; there is nothing to withdraw. Showing the wallet balance.") and then runs `balance`, so existing scripts do not break. Write the behavior down in `CHANGELOG.md` (breaking: no withdrawal is attempted).
3. Implement `src/cli/commands/balance.ts`: load and validate the config; read `balanceOf(payment.wallet)` for `payment.token` on `payment.network` with a viem public client (`X402_RPC_URL` env override, else the chain's public RPC); print wallet, network, token, balance with the token's decimals, and a block-explorer link; `--json` for machine output; exit non-zero with a clear message on RPC failure (no zero fallback). Optionally show the facilitator's `/supported` status line reused from `status.ts`. Remove `src/cli/commands/withdraw.ts` and the `DashboardAPI` calls it alone used (check `getPendingEarnings` callers before deleting it; keep anything else uses).
4. Register `balance` (and the `withdraw` alias) in `src/cli/index.ts`; update all four completion scripts in `completions.ts`.
5. Tests: a unit test for the balance formatting and the config-to-token mapping; an integration test against a real chain read that is cheap and stable: run `anvil` (install foundry into `/tmp` if needed) forking Base Sepolia on port 6522, set a known USDC balance for a fresh address with `anvil_setStorageAt`, run the built CLI with `X402_RPC_URL=http://127.0.0.1:6522` and assert the printed amount (skipped with a message when anvil is absent). Delete the self-referential "should validate withdrawal amount" test.
6. Docs: `README.md` command table and the FAQ (payments settle straight to `payment.wallet`; use `balance` to see it), `docs/dashboard.md` (remove the invented withdraw flags and automatic withdrawals; document `balance`), `docs/examples.md`, `llms.txt`, `llms-full.txt`.
7. Tick the "Found along the way" withdraw line in `TODO.md` (turn it into a checked item with the commit). Progress entry; close out.

## Definition of done

- [ ] `grep -rn "/withdraw" src` prints nothing; `node dist/cli/index.js balance --help` and `node dist/cli/index.js withdraw --help` both work after `npm run build`.
- [ ] The anvil integration test prints the exact balance it set (output in the report) or is skipped with its message.
- [ ] `grep -rn "withdraw --\|automatic withdrawals\|Withdraw earnings" README.md docs llms.txt llms-full.txt` prints nothing.
- [ ] Completions list `balance` in all four shells (test or grep output).
- [ ] `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass; `CHANGELOG.md`, `TODO.md`, `prompts/PROGRESS.md` updated; `git log origin/main --oneline -5` shows the commits.

## Never blocked

| Blocker | Answer |
|---|---|
| Public RPC rate-limits in the test | The test uses the local anvil fork; only the fork's first state fetch hits the network (pin `--fork-block-number`). |
| USDC balance slot for `anvil_setStorageAt` | FiatToken v2 keeps balances in mapping slot 9: `keccak256(abi.encode(address, 9))`; confirm with `balanceOf` after writing. |
| `DashboardAPI` is used elsewhere | Keep the methods others use; delete only what `withdraw` alone used. |
| Removing a command breaks someone | That is why `withdraw` stays as an alias for one release with the explanation line. |
| `/home` is full | Work in `/tmp` (fresh `--filter=blob:none` clone), `npm ... --cache /tmp/npm-cache`, `TMPDIR=/tmp`. |
| `/tmp` wiped mid-task | Everything verified is already pushed. Re-clone and continue from `git log origin/main`. |
| Push rejected (non-fast-forward) | `git pull --rebase`, rerun lint, typecheck and the tests the rebase could affect, push again. Never force-push. |
| Another session edited the same file | Re-read it, rebase, keep both changes; never revert theirs. |
| npm 429 / registry flake | Retry with backoff (30 s, 60 s, 120 s), then `npm ci --prefer-offline --cache /tmp/npm-cache`. |
| A test fails on code this order did not touch | Run it on `origin/main` in a second clone or `git worktree add /tmp/...` (never `git stash`). Same failure there: "Found, not fixed". New failure: it is yours, fix it test-first. |
| An SDK export or option is not where this order says | Read the installed package (`node_modules/@x402/<pkg>/dist/esm/**/*.d.mts`) and the upstream source on `x402-foundation/x402` `main`; the installed version wins. Record the real name in the report. |

## Report

The final message contains, in this order and nothing else:

1. Step 0 output (the commands and what they printed, trimmed to the lines that matter).
2. Commits pushed (`git log origin/main --oneline -5`), one line each on what it changed.
3. Output of `npm run lint`, `npm run typecheck`, `npm test` and every other Definition of done check.
4. What is live vs only on `main` (this order publishes and deploys nothing; say which publish would ship it).
5. Owner steps, batched in ONE numbered list with the exact command or click for each (or "none").
6. One line per judgment call.
7. "Found, not fixed": bugs outside this order's scope, with file and line.
