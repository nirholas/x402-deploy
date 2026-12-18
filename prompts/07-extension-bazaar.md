# Declare every paid route in the x402 `bazaar` extension so facilitators can list it for discovery

**How to run:** paste this whole file into a fresh Claude Code chat opened at the root of `nirholas/x402-deploy` (or say "run prompts/07-extension-bazaar.md"). Self-contained; depends on no other order; safe to run alone, in any order and in parallel with every other order. Path: `prompts/07-extension-bazaar.md`. It changes what the gateway puts in its 402; it registers nothing with any outside catalog.

**Priority:** P2 · **Area:** gateway / extensions · **Dev port:** 6461 · **Written:** 2026-12-18 · **Source:** `TODO.md`, "Migrate to x402 v2" > Progress, item **Extensions** (`bazaar`, discovery listing). The three extensions are independent, so `payment_identifier` and `sign-in-with-x` have their own orders.

## Operating clause (binding)

- Read `CLAUDE.md` and `AGENTS.md` at the x402-deploy repo root first. They override this file where they disagree, except the push rule below, which is the owner's direct instruction.
- Finish 100% in this session. Never end with a question, an option list, a plan you did not execute, or "next steps" an agent could have done. Make the judgment call and note it in one line in the report.
- One task. Stay inside it. Bugs outside scope go in the report under "Found, not fixed".
- **Commit and push to `main` after every verified piece** (owner instruction 2026-12-18; the workspace can be wiped at any moment). `git pull --rebase` first, then `git push origin main`; never force-push, never open a PR or a branch. Work that does not build yet: push a snapshot to a hidden ref `git push origin HEAD:refs/wip/07-extension-bazaar` (not a branch) and delete that ref (`git push origin :refs/wip/07-extension-bazaar`) once the work is on main. This order is the owner's approval to push; it is NOT approval to deploy, publish or post.
- Commit identity: `nirholas <22895867+nirholas@users.noreply.github.com>` only. Check `git config user.email` before the first commit; never commit as `nich` or any other email.
- Stage explicit paths only (never `git add -A` / `git add .`); other sessions may run other orders in the same checkout. Never `git stash`, reset or revert files you did not change. Re-read a file right before editing it. Commit messages describe the diff: `type(scope): what changed and why`.
- Repo rules from `AGENTS.md`, binding here: payment verification stays fail-closed (release a resource only after the facilitator settles; keep the replay guard on the EIP-3009 nonce and the settlement ledger in `src/gateway/settlement.ts`); never log, store or request private keys in product code (`payment.wallet` is a public address; throwaway keys generated in memory inside a test are fine and never leave the test); change `src/types/config.ts` and the docs together; do not bump `version` in `package.json` and do not publish; do not add GitHub Actions workflows; match the existing code style; run `npm run lint`, `npm run typecheck` and `npm test` before every commit.
- From `CLAUDE.md`: run long commands in the background, and stop every process and terminal you start (servers, anvil, Redis) when its step is done, success or failure.
- Real implementations only: no mocks or fake data in product code, no placeholders, no TODO comments, no stubs, no commented-out code, no fake loading. Test doubles belong in `tests/` only. Bug fixes are test-first (failing test, fix, passing test, committed together).
- Never write the em-dash or en-dash characters anywhere (code, docs, generated templates, commits).
- Stop-and-ask gates (do everything else around them, batch every ask into ONE message at the end): production deploys, publishing to npm, PyPI or any registry, posting to X or any outside channel, opening PRs or issues on repos the owner does not own, spending or moving real funds, signing mainnet transactions, paying an x402 endpoint on mainnet, creating accounts, destroying data that cannot be regenerated. Testnets, forks (anvil) and local validators are fine. Never use anvil or Hardhat default keys as payers or payees: their addresses are publicly swept; generate fresh keys.
- Secrets never go into git or the transcript. Keys live in mode-600 files under `~/.config/x402-deploy/`. Never read other sessions' environment variables or processes to find a key.
- Disk: `/home` is usually full on this machine. Clone and build in `/tmp` (`git clone --filter=blob:none https://github.com/nirholas/x402-deploy.git /tmp/07-extension-bazaar`), pass `--cache /tmp/npm-cache` to npm, and push often because `/tmp` is wiped on restart.
- Build on the official x402 packages (`@x402/*`, Python `x402`) instead of hand-writing the wire format (TODO.md decision 2026-12-18). Don't onboard a new paid third-party API without the owner's yes.
- Docs and generated text promise only what the code does at run time. Never call Coinbase a "partner".
- Ports: tests listen on port 0. If you start a server by hand, use **6461** (and 6461 + 1 for a second process); never a port another order uses.
- When every definition-of-done line is verified: tick the matching box in `TODO.md` with the commit hash, and `git mv prompts/07-extension-bazaar.md prompts/done/07-extension-bazaar.md` in its own closing commit, then push. If only an owner step remains, leave the file where it is and add a dated `**Status (YYYY-MM-DD):**` line under the title naming that step.
- Append a dated entry to `prompts/PROGRESS.md` when you stop, finished or not: the order file name, commits pushed, tests run, what is left. Never edit an earlier entry.

## Step 0: re-derive the current state

```bash
df -h /home /tmp
git clone --filter=blob:none https://github.com/nirholas/x402-deploy.git /tmp/07-extension-bazaar 2>/dev/null || git -C /tmp/07-extension-bazaar pull --rebase
cd /tmp/07-extension-bazaar && git log --oneline -8
grep -n "Extensions" TODO.md; tail -30 prompts/PROGRESS.md
grep -rn "bazaar\|@x402/extensions" src package.json | head
npm view @x402/extensions version exports --json --cache /tmp/npm-cache | head -30
gh api repos/x402-foundation/x402/contents/specs/extensions/bazaar.md -H "Accept: application/vnd.github.raw" | head -120
npm ci --cache /tmp/npm-cache && npm test 2>&1 | tail -5
```

If the gateway's 402 already carries `extensions.bazaar`, this landed: run the Definition of done checks, fix gaps, close out.

## What is known (re-verify)

- Spec `specs/extensions/bazaar.md` (x402-foundation/x402 `main`): the server adds `extensions.bazaar` to `PaymentRequired`, with `info` (`input`: `type: "http"`, `method`, query params or body type and body for POST, optional headers; `output`: type and an `example`) and a JSON `schema` describing `info`. A facilitator that supports bazaar catalogs resources it settles for and serves them from its discovery list. The public `https://x402.org/facilitator` `/supported` listed extensions `builder-code`, `eip2612GasSponsoring`, `erc20ApprovalGasSponsoring` on 2026-12-18 (no `bazaar` there that day; re-check, it is a finding either way, not a blocker).
- `@x402/extensions` 2.34.0 exports `./bazaar` (server helpers to declare discovery info and the resource-server extension, plus facilitator-side helpers), `./payment-identifier`, `./sign-in-with-x`, `./builder-code`, `./offer-receipt`. It is not yet a dependency of this repo (`package.json` has `@x402/core`, `@x402/evm`). Read `node_modules/@x402/extensions/dist/esm/bazaar/*.d.mts` for exact names; the upstream example `examples/typescript/facilitator/advanced/bazaar.ts` and the servers under `examples/typescript/servers/` show the server side.
- The gateway builds its 402 in `src/gateway/middleware.ts` `sendPaymentRequired(res, server, requirements, resource, code, error)` through `X402Server.paymentRequired(requirements, resource, error)` (`src/gateway/x402-server.ts`), which calls `x402ResourceServer.createPaymentRequiredResponse`. The resource server supports registered extensions (`registerExtension` or similar on `x402ResourceServer` in 2.34; check the installed types).
- Per-route metadata available today: `pricing.routes` values may be `{ price, description, currency, rateLimit, premium, route }` (`src/types/config.ts` `RoutePricingSchema`), route keys like `GET /api/weather`, and `discovery` config (`DiscoveryConfigSchema`: `enabled`, `autoRegister`, `instructions`, `ownershipProofs`). There is no field for input or output schemas yet.
- Related existing discovery code: `/.well-known/x402` document (`src/discovery/document.ts`), x402scan registration (`src/discovery/x402scan.ts`, `register.ts`), OpenAPI (`src/discovery/openapi.ts`). The bazaar info should be derived from the same route metadata so the three never disagree.

## Tasks

1. Baseline: `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`.
2. Config: extend `RoutePricingSchema` object form with an optional `discovery` block (for example `input` query/body schema, `output` example or schema, `discoverable` boolean default true when `discovery.enabled`), with zod validation, and document every new field in `docs/configuration.md` in the same commit (AGENTS.md rule).
3. Add `@x402/extensions` (same version as `@x402/core`). In `X402Server`, register the bazaar resource-server extension when `config.discovery.enabled` is not false, and have the middleware attach per-route bazaar info (method from the route key, input from the route's `discovery` block, output example when given) to every 402 it sends. Free routes get nothing. A route marked `discoverable: false` gets no bazaar block.
4. Tests (`tests/unit/gateway-bazaar.test.ts`): decode `PAYMENT-REQUIRED` from a real 402 and check `extensions.bazaar.info` and `schema` validate against the spec shapes (GET with query params, POST with a JSON body); with `discovery.enabled: false` there is no bazaar block; the `@x402/fetch` client from `tests/unit/gateway-client-interop.test.ts` still pays (extensions must not break payment); the payload a client sends back echoes or ignores the extension as the spec says, and the gateway accepts it.
5. Facilitator side (only if `x402-facilitator/` on main is built on `@x402/core/facilitator`, check Step 0): advertise `bazaar` in `/supported` `extensions` only if you also implement the catalog it implies; otherwise leave the facilitator alone and say so. Do not register anything with a third-party catalog.
6. Docs: a "Discovery listing (bazaar)" section in `docs/configuration.md` or `docs/pricing.md`, a line in `README.md`, `CHANGELOG.md` Unreleased "Added".
7. Tick the bazaar part of **Extensions** in `TODO.md` (edit the line to show which extensions are done). Progress entry; close out.

## Definition of done

- [ ] A real 402 from the gateway for a priced route decodes to a `PaymentRequired` whose `extensions.bazaar` matches the spec (test output in the report).
- [ ] `discovery.enabled: false` and `discoverable: false` both suppress it (tests).
- [ ] The `@x402/fetch` interop test still passes.
- [ ] `src/types/config.ts` and `docs/configuration.md` change in the same commit (`git show --stat <commit>`).
- [ ] `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass.
- [ ] `CHANGELOG.md`, `TODO.md`, `prompts/PROGRESS.md` updated; `git log origin/main --oneline -5` shows the commits.

## Never blocked

| Blocker | Answer |
|---|---|
| `x402ResourceServer` has no extension hook in the installed version | Add the `extensions` object to the `PaymentRequired` returned by `createPaymentRequiredResponse` before encoding, using the bazaar helpers to build it; keep it in one function in `x402-server.ts`. |
| No facilitator lists `bazaar` | Ship the server side anyway: the declaration is part of the 402 and costs nothing; report the facilitator finding. |
| Route input schemas unknown for existing configs | Emit the method and the route only; `input` details appear when the owner's config adds them. |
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
