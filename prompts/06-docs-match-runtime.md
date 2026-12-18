# Make the README, `docs/`, `llms.txt`, `llms-full.txt` and `examples/` describe what the code on `main` really does

**How to run:** paste this whole file into a fresh Claude Code chat opened at the root of `nirholas/x402-deploy` (or say "run prompts/06-docs-match-runtime.md"). Self-contained; depends on no other order and never waits for one: it documents whatever the code on `main` does at run time on the day it runs, and can be run again after any other order lands. Safe to run alone, in any order and in parallel with every other order. Path: `prompts/06-docs-match-runtime.md`.

**Priority:** P2 · **Area:** docs · **Dev port:** 6451 · **Written:** 2026-12-18 · **Source:** `TODO.md`, "Migrate to x402 v2" > Progress, item **Docs** (README, `docs/`, `llms.txt`, `llms-full.txt`, `examples/`).

## Operating clause (binding)

- Read `CLAUDE.md` and `AGENTS.md` at the x402-deploy repo root first. They override this file where they disagree, except the push rule below, which is the owner's direct instruction.
- Finish 100% in this session. Never end with a question, an option list, a plan you did not execute, or "next steps" an agent could have done. Make the judgment call and note it in one line in the report.
- One task. Stay inside it. Bugs outside scope go in the report under "Found, not fixed".
- **Commit and push to `main` after every verified piece** (owner instruction 2026-12-18; the workspace can be wiped at any moment). `git pull --rebase` first, then `git push origin main`; never force-push, never open a PR or a branch. Work that does not build yet: push a snapshot to a hidden ref `git push origin HEAD:refs/wip/06-docs-match-runtime` (not a branch) and delete that ref (`git push origin :refs/wip/06-docs-match-runtime`) once the work is on main. This order is the owner's approval to push; it is NOT approval to deploy, publish or post.
- Commit identity: `nirholas <22895867+nirholas@users.noreply.github.com>` only. Check `git config user.email` before the first commit; never commit as `nich` or any other email.
- Stage explicit paths only (never `git add -A` / `git add .`); other sessions may run other orders in the same checkout. Never `git stash`, reset or revert files you did not change. Re-read a file right before editing it. Commit messages describe the diff: `type(scope): what changed and why`.
- Repo rules from `AGENTS.md`, binding here: payment verification stays fail-closed (release a resource only after the facilitator settles; keep the replay guard on the EIP-3009 nonce and the settlement ledger in `src/gateway/settlement.ts`); never log, store or request private keys in product code (`payment.wallet` is a public address; throwaway keys generated in memory inside a test are fine and never leave the test); change `src/types/config.ts` and the docs together; do not bump `version` in `package.json` and do not publish; do not add GitHub Actions workflows; match the existing code style; run `npm run lint`, `npm run typecheck` and `npm test` before every commit.
- From `CLAUDE.md`: run long commands in the background, and stop every process and terminal you start (servers, anvil, Redis) when its step is done, success or failure.
- Real implementations only: no mocks or fake data in product code, no placeholders, no TODO comments, no stubs, no commented-out code, no fake loading. Test doubles belong in `tests/` only. Bug fixes are test-first (failing test, fix, passing test, committed together).
- Never write the em-dash or en-dash characters anywhere (code, docs, generated templates, commits).
- Stop-and-ask gates (do everything else around them, batch every ask into ONE message at the end): production deploys, publishing to npm, PyPI or any registry, posting to X or any outside channel, opening PRs or issues on repos the owner does not own, spending or moving real funds, signing mainnet transactions, paying an x402 endpoint on mainnet, creating accounts, destroying data that cannot be regenerated. Testnets, forks (anvil) and local validators are fine. Never use anvil or Hardhat default keys as payers or payees: their addresses are publicly swept; generate fresh keys.
- Secrets never go into git or the transcript. Keys live in mode-600 files under `~/.config/x402-deploy/`. Never read other sessions' environment variables or processes to find a key.
- Disk: `/home` is usually full on this machine. Clone and build in `/tmp` (`git clone --filter=blob:none https://github.com/nirholas/x402-deploy.git /tmp/06-docs-match-runtime`), pass `--cache /tmp/npm-cache` to npm, and push often because `/tmp` is wiped on restart.
- Build on the official x402 packages (`@x402/*`, Python `x402`) instead of hand-writing the wire format (TODO.md decision 2026-12-18). Don't onboard a new paid third-party API without the owner's yes.
- Docs and generated text promise only what the code does at run time. Never call Coinbase a "partner".
- Ports: tests listen on port 0. If you start a server by hand, use **6451** (and 6451 + 1 for a second process); never a port another order uses.
- When every definition-of-done line is verified: tick the matching box in `TODO.md` with the commit hash, and `git mv prompts/06-docs-match-runtime.md prompts/done/06-docs-match-runtime.md` in its own closing commit, then push. If only an owner step remains, leave the file where it is and add a dated `**Status (YYYY-MM-DD):**` line under the title naming that step.
- Append a dated entry to `prompts/PROGRESS.md` when you stop, finished or not: the order file name, commits pushed, tests run, what is left. Never edit an earlier entry.

## Step 0: re-derive the current state

Measure what the code does today; the docs follow the code, not `TODO.md` and not this file.

```bash
df -h /home /tmp
git clone --filter=blob:none https://github.com/nirholas/x402-deploy.git /tmp/06-docs-match-runtime 2>/dev/null || git -C /tmp/06-docs-match-runtime pull --rebase
cd /tmp/06-docs-match-runtime && git log --oneline -15
sed -n '/### Progress/,/### Found/p' TODO.md; tail -40 prompts/PROGRESS.md
# Runtime facts, one per surface:
grep -n "PAYMENT_\|LEGACY\|DEFAULT_FACILITATOR_URL\|isSupportedNetwork" src/gateway/x402-server.ts
grep -n "x402Middleware\|@x402/mcp" src/gateway/mcp-wrapper.ts
grep -c "x-payment\|X-Payment" src/templates/wrapper-code.ts src/templates/vercel.ts src/discovery/openapi.ts src/discovery/ai-instructions.ts
grep -n "x402Version\|@x402/" x402-facilitator/src/routes/supported.ts x402-facilitator/package.json
grep -n "withdraw" src/cli/index.ts
node -e "const s=require('fs').readFileSync('src/types/config.ts','utf8'); console.log(s.match(/NetworkSchema = z.enum\(\[[\s\S]*?\]\)/)[0])"
# Docs that still describe v1 or removed behavior:
grep -rlni "x-payment\|maxAmountRequired\|facilitator\.x402\.dev\|facilitator\.x402\.org\|x402Version.: *1\|payment proof" README.md docs llms.txt llms-full.txt examples
```

Build a table: surface (gateway HTTP, MCP wrapper, Node/Next templates, Python template, discovery output, facilitator, CLI commands, networks and schemes, extensions) and what it does on `main` today, with the file and line that proves it. Every doc statement you write traces to a row of that table.

## What is known (re-verify)

- On 2026-12-18 (`15219b1`): the gateway (`src/gateway/x402-server.ts`, `src/gateway/middleware.ts`) speaks x402 v2 on `@x402/core` + `@x402/evm`: 402 with base64 `PAYMENT-REQUIRED`, payment in `PAYMENT-SIGNATURE`, settlement in `PAYMENT-RESPONSE`, `X-PAYMENT` answered with a "server speaks v2" 402, default facilitator `https://x402.org/facilitator`, `x402-deploy status` checks the facilitator's `/supported`, only `exact` on EVM (`eip155:*` networks with a default asset in `@x402/evm`; BSC and Solana refused at startup). `CHANGELOG.md` Unreleased already records the gateway change.
- Still v1 or otherwise not matching the docs on that date (each may have changed by the time you run; Step 0 decides): `src/gateway/mcp-wrapper.ts` gates every `/mcp` JSON-RPC call at the HTTP level; `src/templates/wrapper-code.ts` and `src/templates/vercel.ts` generate v1 code with `X-Payment*` headers and the unofficial `https://facilitator.x402.org`; `src/discovery/openapi.ts` and `ai-instructions.ts` describe `x-payment`; `x402-facilitator/` is v1 only; `x402-deploy withdraw` posts to a `/withdraw` endpoint no facilitator has.
- Doc files (line counts 2026-12-18): `README.md` (197), `docs/` (`api.md`, `configuration.md`, `dashboard.md`, `deployment.md`, `DEPLOYMENT.md`, `examples.md`, `getting-started.md`, `installation.md`, `mcp-servers.md`, `networks.md`, `pricing.md`, `troubleshooting.md`, `ADVANCED_FEATURES.md`, plus `docs/index.html`, `docs/llms.txt`, `docs/sitemap.xml`), root `llms.txt` (18) and `llms-full.txt` (35), `examples/README.md` and each example's README and code. Files with v1 or removed-feature text on that date: `README.md`, `docs/dashboard.md`, `docs/troubleshooting.md`, `docs/examples.md`, `docs/index.html`, `examples/README.md`, `examples/express-weather/{README.md,src/index.ts}`, `examples/mcp-calculator/README.md`, `examples/fastapi-translation/README.md`, `examples/marketplace-integration.ts`.
- `docs/dashboard.md` documents `withdraw --balance`, `--amount`, `--to`, `--dry-run` and automatic withdrawals that the CLI does not implement.
- `examples/fastapi-translation/requirements.txt` names `x402-python-sdk` (not a real package; the official one is `x402` on PyPI) and `main.py` has a "conceptual" commented-out import and a hardcoded wallet default.
- `AGENTS.md`: change `src/types/config.ts` and the docs together; the docs have drifted from the schema before. `src/types/config.ts` is the source of truth for the config shape.

## Tasks

1. Baseline: `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`. Build the Step 0 truth table (keep it in your scratch directory, it goes into the report).
2. README: protocol section (v2 headers and flow), default facilitator, supported networks and schemes exactly as `src/types/config.ts` and `isSupportedNetwork` allow, the CLI command table matching `src/cli/index.ts` (remove or relabel commands that do not do what the table says), the FAQ on getting paid (payments settle straight to `payment.wallet`; there is nothing to withdraw unless the CLI on main has a balance check), and an honest status line for any surface that is still v1 on main ("the generated Python wrapper still uses the v1 header; standard v2 clients cannot pay it yet").
3. `docs/`: fix every page found by the Step 0 grep and every page that contradicts the truth table: `configuration.md` against `src/types/config.ts` field by field; `networks.md` against the network enum and the startup refusal; `pricing.md` against `src/gateway/pricing-engine.ts` and `helpers.ts`; `mcp-servers.md` against `mcp-wrapper.ts`; `dashboard.md` (drop the withdraw flags that do not exist); `troubleshooting.md` (v2 header errors and their `code` values from `middleware.ts` `PaymentErrorCode`); `api.md` (exported API from `src/index.ts` and `src/gateway/index.ts`); `docs/index.html` and `docs/llms.txt`. Merge or cross-link `deployment.md` and `DEPLOYMENT.md` if they duplicate each other (keep both URLs working).
4. `llms.txt` and `llms-full.txt`: regenerate their content from the updated docs (same facts, short form), with the v2 flow and the real command list.
5. `examples/`: each example must either run against the code on main or say plainly what it shows. Fix `express-weather` (client snippet on `@x402/fetch`, v2 headers), `mcp-calculator` README (the current charging model), `fastapi-translation` (real `x402` package name in `requirements.txt`, remove the commented "conceptual" import and either use the package for real or say the example is server-side only), `marketplace-integration.ts`, `examples/README.md`. Run each Node example's typecheck if it has one (`npx tsc --noEmit -p examples/express-weather`), and `python3 -I -m py_compile examples/fastapi-translation/main.py`.
6. Checks: `grep -rni "x-payment\|maxAmountRequired\|facilitator\.x402\.dev\|facilitator\.x402\.org" README.md docs llms.txt llms-full.txt examples` prints only lines that describe a surface still v1 on main (each one matched to a truth-table row), and no em-dash or en-dash anywhere you touched. Check every relative link you touched resolves (`grep -o "](\([^)#]*\))" ...` and `test -e`).
7. Commit per area (README + llms files; docs pages; examples), push after each. Tick **Docs** in `TODO.md` only if no surface is described as "still v1"; otherwise leave it open and add the dated Status line naming which surfaces the docs will need to follow when their orders land. Progress entry; close out.

## Definition of done

- [ ] The truth table is in the report, one row per surface with file:line evidence.
- [ ] The Task 6 grep prints only lines tied to a still-v1 surface (listed in the report), or nothing.
- [ ] Every command in the README command table exists in `src/cli/index.ts` and does what the table says.
- [ ] `docs/configuration.md` matches `src/types/config.ts` field by field (list of fields checked in the report).
- [ ] Example checks pass (`tsc --noEmit` where present, `py_compile`), and `npm run lint`, `npm run typecheck`, `npm test` still pass.
- [ ] `CHANGELOG.md` Unreleased has a "Docs" line; `TODO.md` updated per Task 7; `prompts/PROGRESS.md` entry; `git log origin/main --oneline -5` shows the commits.

## Never blocked

| Blocker | Answer |
|---|---|
| Another order changes a surface while you write | Rebase, rerun Step 0's runtime greps, update the affected rows and pages. The docs follow main at the moment you push. |
| A doc describes a feature that is half built | Describe what runs today and nothing more; no "coming soon" promises. |
| An example cannot run without a funded key | Say so in its README and show the testnet path (Base Sepolia, `https://x402.org/facilitator`); never put a key in the example. |
| `docs/index.html` is a hand-built page | Edit the text in place; keep its structure and styling. |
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
