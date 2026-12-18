# Generate x402 v2 code for Node and Next.js projects: `generateNodeWrapper` on `@x402/express`, `vercel.ts` on `@x402/next`

**How to run:** paste this whole file into a fresh Claude Code chat opened at the root of `nirholas/x402-deploy` (or say "run prompts/03-templates-node-next-v2.md"). Self-contained; depends on no other order; safe to run alone, in any order and in parallel with every other order. Path: `prompts/03-templates-node-next-v2.md`.

**Priority:** P1 (every deployed Node or Next.js project gets v1 code with invented headers that no x402 client can pay) · **Area:** templates · **Dev port:** 6421 · **Written:** 2026-12-18 · **Source:** `TODO.md`, "Migrate to x402 v2" > Progress, item **Templates** (`src/templates/vercel.ts`, `src/templates/wrapper-code.ts` Node half). The Python half is its own order (`prompts/04-templates-python-v2.md`) and the MCP generator `generateMcpWrapper` belongs to the MCP order; leave both alone here.

## Operating clause (binding)

- Read `CLAUDE.md` and `AGENTS.md` at the x402-deploy repo root first. They override this file where they disagree, except the push rule below, which is the owner's direct instruction.
- Finish 100% in this session. Never end with a question, an option list, a plan you did not execute, or "next steps" an agent could have done. Make the judgment call and note it in one line in the report.
- One task. Stay inside it. Bugs outside scope go in the report under "Found, not fixed".
- **Commit and push to `main` after every verified piece** (owner instruction 2026-12-18; the workspace can be wiped at any moment). `git pull --rebase` first, then `git push origin main`; never force-push, never open a PR or a branch. Work that does not build yet: push a snapshot to a hidden ref `git push origin HEAD:refs/wip/03-templates-node-next-v2` (not a branch) and delete that ref (`git push origin :refs/wip/03-templates-node-next-v2`) once the work is on main. This order is the owner's approval to push; it is NOT approval to deploy, publish or post.
- Commit identity: `nirholas <22895867+nirholas@users.noreply.github.com>` only. Check `git config user.email` before the first commit; never commit as `nich` or any other email.
- Stage explicit paths only (never `git add -A` / `git add .`); other sessions may run other orders in the same checkout. Never `git stash`, reset or revert files you did not change. Re-read a file right before editing it. Commit messages describe the diff: `type(scope): what changed and why`.
- Repo rules from `AGENTS.md`, binding here: payment verification stays fail-closed (release a resource only after the facilitator settles; keep the replay guard on the EIP-3009 nonce and the settlement ledger in `src/gateway/settlement.ts`); never log, store or request private keys in product code (`payment.wallet` is a public address; throwaway keys generated in memory inside a test are fine and never leave the test); change `src/types/config.ts` and the docs together; do not bump `version` in `package.json` and do not publish; do not add GitHub Actions workflows; match the existing code style; run `npm run lint`, `npm run typecheck` and `npm test` before every commit.
- From `CLAUDE.md`: run long commands in the background, and stop every process and terminal you start (servers, anvil, Redis) when its step is done, success or failure.
- Real implementations only: no mocks or fake data in product code, no placeholders, no TODO comments, no stubs, no commented-out code, no fake loading. Test doubles belong in `tests/` only. Bug fixes are test-first (failing test, fix, passing test, committed together).
- Never write the em-dash or en-dash characters anywhere (code, docs, generated templates, commits).
- Stop-and-ask gates (do everything else around them, batch every ask into ONE message at the end): production deploys, publishing to npm, PyPI or any registry, posting to X or any outside channel, opening PRs or issues on repos the owner does not own, spending or moving real funds, signing mainnet transactions, paying an x402 endpoint on mainnet, creating accounts, destroying data that cannot be regenerated. Testnets, forks (anvil) and local validators are fine. Never use anvil or Hardhat default keys as payers or payees: their addresses are publicly swept; generate fresh keys.
- Secrets never go into git or the transcript. Keys live in mode-600 files under `~/.config/x402-deploy/`. Never read other sessions' environment variables or processes to find a key.
- Disk: `/home` is usually full on this machine. Clone and build in `/tmp` (`git clone --filter=blob:none https://github.com/nirholas/x402-deploy.git /tmp/03-templates-node-next-v2`), pass `--cache /tmp/npm-cache` to npm, and push often because `/tmp` is wiped on restart.
- Build on the official x402 packages (`@x402/*`, Python `x402`) instead of hand-writing the wire format (TODO.md decision 2026-12-18). Don't onboard a new paid third-party API without the owner's yes.
- Docs and generated text promise only what the code does at run time. Never call Coinbase a "partner".
- Ports: tests listen on port 0. If you start a server by hand, use **6421** (and 6421 + 1 for a second process); never a port another order uses.
- When every definition-of-done line is verified: tick the matching box in `TODO.md` with the commit hash, and `git mv prompts/03-templates-node-next-v2.md prompts/done/03-templates-node-next-v2.md` in its own closing commit, then push. If only an owner step remains, leave the file where it is and add a dated `**Status (YYYY-MM-DD):**` line under the title naming that step.
- Append a dated entry to `prompts/PROGRESS.md` when you stop, finished or not: the order file name, commits pushed, tests run, what is left. Never edit an earlier entry.

## Step 0: re-derive the current state

```bash
df -h /home /tmp
git clone --filter=blob:none https://github.com/nirholas/x402-deploy.git /tmp/03-templates-node-next-v2 2>/dev/null || git -C /tmp/03-templates-node-next-v2 pull --rebase
cd /tmp/03-templates-node-next-v2 && git log --oneline -8
grep -n "Templates" TODO.md; tail -30 prompts/PROGRESS.md
grep -n "X-Payment\|x-payment\|facilitator.x402.org\|@x402/" src/templates/vercel.ts src/templates/wrapper-code.ts | head -40
grep -rn "generateNodeWrapper\|generateNextMiddleware\|generateNextApiWrapper\|generateVercelJson\|generateWrapperPackageAdditions" src --include=*.ts | grep -v "^src/templates/"
npm view @x402/express@latest version peerDependencies --json --cache /tmp/npm-cache
npm view @x402/next@latest version peerDependencies --json --cache /tmp/npm-cache
npm ci --cache /tmp/npm-cache && npm test -- tests/unit/templates.test.ts 2>&1 | tail -5
```

If the generated Node wrapper already imports `@x402/express` and the Next middleware imports `@x402/next`, this landed: run the Definition of done checks, fix gaps, close out.

## What is known (re-verify)

- `src/templates/wrapper-code.ts` `generateNodeWrapper(config)` returns the text of `.x402/wrapper.js` (written by `src/builders/node-builder.ts` for every non-MCP Node project). The generated code is v1 and hand-rolled: it embeds the whole config, a `ROUTE_PRICING` map and `DEFAULT_PRICE` (`$0.001` fallback), `FACILITATOR_URL` defaulting to `https://facilitator.x402.org` (not an official facilitator), a custom `verifyPayment(paymentHeader, expectedAmount)`, an `x402Middleware` reading `x-payment` and answering 402 with invented `X-Payment-Required` / `X-Payment-Accepts` headers, metrics, discovery endpoints (`setupDiscoveryEndpoints`), and a `main()` that mounts the user's app from `../dist/index.js` (`default`, `createServer()` or `app` export).
- `generateWrapperPackageAdditions` adds `"express": "^4.18.0"` and `x402:start` / `x402:dev` scripts.
- `src/templates/vercel.ts`: `generateVercelJson(config)` sets CORS headers `Access-Control-Allow-Headers: Content-Type, Authorization, X-Payment, X-Payment-Response` and `Access-Control-Expose-Headers: X-Payment-Required, X-Payment-Accepts`; `generateNextMiddleware(config)` emits a Next `middleware.ts` that answers 402 with a v1-style JSON (`x402: { version: "1.0", price, network }`) and headers `X-Payment-Required: true`, `X-Payment-Accepts: x402`, and sets `x-payment-verified` / `x-payment-amount`; `generateNextApiWrapper(config)` emits a `withX402` handler wrapper reading `X-Payment`. `generateVercelEnvs` / `toVercelApiEnvs` produce env vars. `src/index.ts` re-exports all of these.
- Config facts (`src/types/config.ts`): `payment.wallet` (EVM address), `payment.network` (CAIP-2 enum), `payment.token` (default `USDC`), `payment.facilitator` (optional URL); `pricing.default`; `pricing.routes` values are a string or `{ price, description, ... }`. Express route keys look like `GET /api/weather`; Next uses pathnames.
- The gateway itself already speaks v2 (`src/gateway/x402-server.ts`, `DEFAULT_FACILITATOR_URL = "https://x402.org/facilitator"`, unsupported networks refused at startup). Generated code should behave the same: same default facilitator, same refusal for networks `@x402/evm` has no default asset for.
- SDK targets (2.34.0): `@x402/express` (`paymentMiddleware(routes, resourceServer)`, peers `express ^4.22.3 || ^5.3.0` and `@x402/paywall`), `@x402/next` (peer `next >=16.4.6` and `@x402/paywall`; exports a route-level wrapper and a proxy/middleware helper; read its `dist` types for the exact names), `x402ResourceServer` and `HTTPFacilitatorClient` from `@x402/core/server`, `ExactEvmScheme` from `@x402/evm/exact/server`. Routes config is `{ "GET /path": { accepts: [{ scheme: "exact", price, network, payTo }], description } }`.
- `tests/unit/templates.test.ts` covers these generators with string assertions ("should include payment verification logic", "should set proper headers for CORS", ...). String checks alone do not prove the code runs.

## Tasks

1. Baseline: `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`.
2. Rewrite `generateNodeWrapper` to emit an ES module that builds an `x402ResourceServer` with `HTTPFacilitatorClient({ url: process.env.X402_FACILITATOR_URL || <config.payment.facilitator> || "https://x402.org/facilitator" })`, registers `ExactEvmScheme` for `config.payment.network`, converts `config.pricing` to the SDK routes map (route-key translation for `*` patterns and the `pricing.default` fallback for `/api/*` as today; document the mapping in a comment), and mounts `paymentMiddleware` from `@x402/express` before the user's app. Keep discovery endpoints and the user-app mounting logic. Drop the hand-rolled verify, metrics that read invented headers, and every `X-Payment*` header.
3. Update `generateWrapperPackageAdditions` (and the builder if it writes dependencies elsewhere) to add `@x402/express`, `@x402/core`, `@x402/evm`, `@x402/paywall` (peer) and `express` at versions matching this repo's `@x402/core` and the peer ranges.
4. Rewrite `generateNextMiddleware` and `generateNextApiWrapper` on `@x402/next` (route wrapper for API routes, middleware/proxy helper for path-based gating, whichever the installed `@x402/next` exports), and fix `generateVercelJson` CORS: allow `PAYMENT-SIGNATURE`, expose `PAYMENT-REQUIRED` and `PAYMENT-RESPONSE`.
5. Prove the generated code runs (new tests, real packages, no network):
   a. Node: generate the wrapper for `examples/express-weather/x402.config.json` into a temp project with a minimal `dist/index.js` Express app, resolve `@x402/*` and `express` from the repo's `node_modules` (add `@x402/express` as a devDependency of this repo if needed), start it on port 0 with `X402_FACILITATOR_URL` pointing at an in-test facilitator HTTP server (reuse the signature-checking facilitator from `tests/unit/gateway-client-interop.test.ts`, served over HTTP), then pay with `wrapFetchWithPayment` + `x402Client` + `ExactEvmScheme` (`@x402/evm/exact/client`) and a fresh key: expect 402 with a decodable `PAYMENT-REQUIRED`, then 200 with `PAYMENT-RESPONSE`.
   b. Next: type-check the generated middleware and API wrapper against the installed `next` and `@x402/next` types (`tsc --noEmit` on the generated files in a temp dir with a `tsconfig` that resolves the repo's `node_modules`). If `next` is not a devDependency, add it as one only if the type check needs it; say so. A full `next build` is not required.
   c. Keep or update the string tests in `tests/unit/templates.test.ts` so they assert v2 names (`PAYMENT-REQUIRED`, `@x402/express`) and fail on `X-Payment`.
6. Docs: `docs/deployment.md` / `docs/DEPLOYMENT.md` and `examples/nextjs-image-api/README.md`, `examples/express-weather/README.md` only where they show generated code or headers. `CHANGELOG.md` Unreleased: generated Node and Next.js code now speaks x402 v2 on the official packages.
7. Tick the Node/Next half of **Templates** in `TODO.md` (edit the line to show which half is done if the Python half is still open). Progress entry; close out.

## Definition of done

- [ ] `grep -n "X-Payment\|x-payment\|facilitator.x402.org" src/templates/vercel.ts src/templates/wrapper-code.ts` prints only lines inside `generatePythonWrapper` or `generateMcpWrapper` (other orders), or nothing.
- [ ] The generated Node wrapper test does 402, pay, 200 with a real `@x402/fetch` client (output in the report).
- [ ] The generated Next files type-check against the installed `@x402/next`.
- [ ] `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass.
- [ ] `CHANGELOG.md` entry; `TODO.md` updated; `prompts/PROGRESS.md` entry; `git log origin/main --oneline -5` shows the commits.

## Never blocked

| Blocker | Answer |
|---|---|
| `@x402/paywall` peer pulls a large UI bundle | It is a declared peer of `@x402/express` and `@x402/next`; add it to the generated dependencies. Do not vendor or stub it. |
| `@x402/next` needs `next >=16.4.6` and this repo has no `next` | Type-check in a temp dir that installs `next` and `@x402/next` with `--cache /tmp/npm-cache`, outside the repo's lockfile, and say so. |
| A `pricing.routes` pattern has no SDK equivalent | Keep the current matching semantics in a small route-key translation in the generated code, covered by a test. |
| Generated code needs the user's app shape | Keep today's mounting rules (`default`, `createServer()`, `app`); test the `default` export path. |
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
