# Generate x402 v2 code for Python projects: `generatePythonWrapper` on the official Python `x402` package

**How to run:** paste this whole file into a fresh Claude Code chat opened at the root of `nirholas/x402-deploy` (or say "run prompts/04-templates-python-v2.md"). Self-contained; depends on no other order; safe to run alone, in any order and in parallel with every other order. Path: `prompts/04-templates-python-v2.md`.

**Priority:** P1 (every deployed FastAPI project gets v1 code no x402 client can pay) · **Area:** templates / Python · **Dev port:** 6431 · **Written:** 2026-12-18 · **Source:** `TODO.md`, "Migrate to x402 v2" > Progress, item **Templates** (`src/templates/wrapper-code.ts`, Python half). The Node and Next.js generators are their own order; leave them alone here.

## Operating clause (binding)

- Read `CLAUDE.md` and `AGENTS.md` at the x402-deploy repo root first. They override this file where they disagree, except the push rule below, which is the owner's direct instruction.
- Finish 100% in this session. Never end with a question, an option list, a plan you did not execute, or "next steps" an agent could have done. Make the judgment call and note it in one line in the report.
- One task. Stay inside it. Bugs outside scope go in the report under "Found, not fixed".
- **Commit and push to `main` after every verified piece** (owner instruction 2026-12-18; the workspace can be wiped at any moment). `git pull --rebase` first, then `git push origin main`; never force-push, never open a PR or a branch. Work that does not build yet: push a snapshot to a hidden ref `git push origin HEAD:refs/wip/04-templates-python-v2` (not a branch) and delete that ref (`git push origin :refs/wip/04-templates-python-v2`) once the work is on main. This order is the owner's approval to push; it is NOT approval to deploy, publish or post.
- Commit identity: `nirholas <22895867+nirholas@users.noreply.github.com>` only. Check `git config user.email` before the first commit; never commit as `nich` or any other email.
- Stage explicit paths only (never `git add -A` / `git add .`); other sessions may run other orders in the same checkout. Never `git stash`, reset or revert files you did not change. Re-read a file right before editing it. Commit messages describe the diff: `type(scope): what changed and why`.
- Repo rules from `AGENTS.md`, binding here: payment verification stays fail-closed (release a resource only after the facilitator settles; keep the replay guard on the EIP-3009 nonce and the settlement ledger in `src/gateway/settlement.ts`); never log, store or request private keys in product code (`payment.wallet` is a public address; throwaway keys generated in memory inside a test are fine and never leave the test); change `src/types/config.ts` and the docs together; do not bump `version` in `package.json` and do not publish; do not add GitHub Actions workflows; match the existing code style; run `npm run lint`, `npm run typecheck` and `npm test` before every commit.
- From `CLAUDE.md`: run long commands in the background, and stop every process and terminal you start (servers, anvil, Redis) when its step is done, success or failure.
- Real implementations only: no mocks or fake data in product code, no placeholders, no TODO comments, no stubs, no commented-out code, no fake loading. Test doubles belong in `tests/` only. Bug fixes are test-first (failing test, fix, passing test, committed together).
- Never write the em-dash or en-dash characters anywhere (code, docs, generated templates, commits).
- Stop-and-ask gates (do everything else around them, batch every ask into ONE message at the end): production deploys, publishing to npm, PyPI or any registry, posting to X or any outside channel, opening PRs or issues on repos the owner does not own, spending or moving real funds, signing mainnet transactions, paying an x402 endpoint on mainnet, creating accounts, destroying data that cannot be regenerated. Testnets, forks (anvil) and local validators are fine. Never use anvil or Hardhat default keys as payers or payees: their addresses are publicly swept; generate fresh keys.
- Secrets never go into git or the transcript. Keys live in mode-600 files under `~/.config/x402-deploy/`. Never read other sessions' environment variables or processes to find a key.
- Disk: `/home` is usually full on this machine. Clone and build in `/tmp` (`git clone --filter=blob:none https://github.com/nirholas/x402-deploy.git /tmp/04-templates-python-v2`), pass `--cache /tmp/npm-cache` to npm, and push often because `/tmp` is wiped on restart.
- Build on the official x402 packages (`@x402/*`, Python `x402`) instead of hand-writing the wire format (TODO.md decision 2026-12-18). Don't onboard a new paid third-party API without the owner's yes.
- Docs and generated text promise only what the code does at run time. Never call Coinbase a "partner".
- Ports: tests listen on port 0. If you start a server by hand, use **6431** (and 6431 + 1 for a second process); never a port another order uses.
- When every definition-of-done line is verified: tick the matching box in `TODO.md` with the commit hash, and `git mv prompts/04-templates-python-v2.md prompts/done/04-templates-python-v2.md` in its own closing commit, then push. If only an owner step remains, leave the file where it is and add a dated `**Status (YYYY-MM-DD):**` line under the title naming that step.
- Append a dated entry to `prompts/PROGRESS.md` when you stop, finished or not: the order file name, commits pushed, tests run, what is left. Never edit an earlier entry.

## Step 0: re-derive the current state

```bash
df -h /home /tmp
git clone --filter=blob:none https://github.com/nirholas/x402-deploy.git /tmp/04-templates-python-v2 2>/dev/null || git -C /tmp/04-templates-python-v2 pull --rebase
cd /tmp/04-templates-python-v2 && git log --oneline -8
grep -n "Templates" TODO.md; tail -30 prompts/PROGRESS.md
grep -n "export function generatePythonWrapper" src/templates/wrapper-code.ts
grep -n "x-payment\|facilitator.x402.org\|from x402\|import x402" src/templates/wrapper-code.ts
sed -n '/function generateX402Requirements/,/^}/p' src/builders/python-builder.ts
curl -s -m 20 https://pypi.org/pypi/x402/json | jq -r '.info.version'
python3 --version; python3 -m venv --help >/dev/null && echo venv-ok
```

If `generatePythonWrapper` already emits `from x402 ...` imports and the requirements name `x402[fastapi,evm]`, this landed: run the Definition of done checks, fix gaps, close out.

## What is known (re-verify)

- `src/templates/wrapper-code.ts` `generatePythonWrapper(config)` returns `.x402/wrapper.py` (written by `src/builders/python-builder.ts` step "1. Generate Python wrapper"). The generated code is v1 and hand-rolled: `CONFIG` JSON, `ROUTE_PRICING`, `DEFAULT_PRICE` (`$0.001` fallback), `FACILITATOR_URL` from `X402_FACILITATOR_URL` defaulting to `https://facilitator.x402.org` (not an official facilitator), an `httpx` `verify_payment`, and `X402Middleware(BaseHTTPMiddleware)` reading `x-payment` and answering 402 with a custom JSON body (`x402: { version: "1.0", price, network, token, wallet, facilitator }`), plus metrics and discovery endpoints.
- `src/builders/python-builder.ts` `generateX402Requirements()` writes `.x402/requirements.txt` with only `fastapi`, `uvicorn`, `httpx`, `pydantic`.
- The official Python package is `x402` on PyPI (2.31.0 on 2026-12-18). Install for a FastAPI server with an EVM scheme: `x402[fastapi,httpx,evm]`. Server pieces (from `python/x402/README.md` on `x402-foundation/x402` `main`): `x402ResourceServer` and `ResourceConfig` from `x402`, `HTTPFacilitatorClient` from `x402.http`, `ExactEvmServerScheme` from `x402.mechanisms.evm.exact`; the FastAPI middleware lives in `x402.http.middleware.fastapi`. Client pieces for tests: `x402Client` and `ExactEvmScheme` from `x402.mechanisms.evm.exact`, plus the `httpx` client in `x402.http.clients`. Read the installed package for exact names before writing the generator.
- The gateway (`src/gateway/x402-server.ts`) uses `DEFAULT_FACILITATOR_URL = "https://x402.org/facilitator"` and refuses networks with no default asset at startup. The generated Python code should behave the same.
- Route keys: Express-style keys look like `GET /api/weather`; the Python wrapper matches on paths today (`get_route_price(path)`). Keep its matching semantics.
- `examples/fastapi-translation/` (its `requirements.txt` names a non-existent `x402-python-sdk`, and `main.py` has a "conceptual" commented import) is part of the docs/examples order, not this one; mention it under "Found, not fixed" if you touch nothing there.

## Tasks

1. Baseline: `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`. Create a venv in `/tmp/04-venv` and `pip install "x402[fastapi,httpx,evm]" uvicorn` (pin the current version; record it).
2. Read the installed package: `python -I -c "import x402, inspect; print(x402.__version__)"`, then the FastAPI middleware module and `x402.http` exports. Note the exact constructor and route-config shapes in your scratch directory (not committed).
3. Rewrite `generatePythonWrapper` to emit a FastAPI app module that: builds `x402ResourceServer(HTTPFacilitatorClient(<url>))` with the URL from `X402_FACILITATOR_URL`, else `config.payment.facilitator`, else `https://x402.org/facilitator`; registers `ExactEvmServerScheme` for `config.payment.network`; converts `config.pricing` to the package's route config (same matching semantics as today, `pricing.default` fallback); mounts the package's FastAPI payment middleware; keeps `/health` and `/.well-known/x402` free; mounts the user's app as today. Remove `verify_payment`, every `x-payment` read and the custom 402 body.
4. Update `generateX402Requirements()` to list `x402[fastapi,httpx,evm]==<version from Task 1>` (or a compatible `>=,<` range), `fastapi`, `uvicorn`, and whatever the middleware needs.
5. Prove the generated code runs (new test, skipped with a clear message when `python3` or the venv is unavailable): generate the wrapper for a small config into a temp dir with a minimal user FastAPI app, `pip install -r .x402/requirements.txt` into a venv under `/tmp` (cache with `PIP_CACHE_DIR=/tmp/pip-cache`), start it with `uvicorn` on a free port, point `X402_FACILITATOR_URL` at an in-test facilitator HTTP server (the signature-checking facilitator from `tests/unit/gateway-client-interop.test.ts`, served over HTTP), then (a) a plain request gets 402 with a base64 `PAYMENT-REQUIRED` header that decodes to `x402Version: 2`, and (b) a TypeScript `@x402/fetch` client with a fresh key pays and gets 200 with `PAYMENT-RESPONSE`. Cross-language interop is the point of this test. Stop uvicorn at the end.
6. Update the string assertions in `tests/unit/templates.test.ts` for the Python generator to v2 names, and make them fail on `x-payment`.
7. Docs: the Python parts of `docs/deployment.md`, `docs/getting-started.md` or wherever the generated `wrapper.py` and requirements are described. `CHANGELOG.md` Unreleased: generated Python code now speaks x402 v2 on the official `x402` package.
8. Tick the Python half of **Templates** in `TODO.md` (edit the line to show which half is done if the Node/Next half is still open). Progress entry; close out.

## Definition of done

- [ ] `sed -n '/export function generatePythonWrapper/,/^export function generateWrapperPackageAdditions/p' src/templates/wrapper-code.ts | grep -n "x-payment\|facilitator.x402.org\|verify_payment"` prints nothing.
- [ ] The interop test passes: Python server from the generated code, TypeScript `@x402/fetch` client, 402 then 200 (output in the report, with the pinned `x402` version).
- [ ] `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass.
- [ ] `CHANGELOG.md` entry; `TODO.md` updated; `prompts/PROGRESS.md` entry; `git log origin/main --oneline -5` shows the commits.

## Never blocked

| Blocker | Answer |
|---|---|
| `pip install` hits the full `/home` | Venv and caches under `/tmp` (`PIP_CACHE_DIR=/tmp/pip-cache`, `TMPDIR=/tmp`). |
| A native wheel fails to build (for example `cbor2`, `pynacl`) | Install only the extras you need (`fastapi,httpx,evm`); if one still fails, use a Python version with prebuilt wheels via `uv` in `/tmp` (`curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR=/tmp/uv sh`). |
| The Python middleware's route config differs from the TypeScript one | Generate whatever the installed Python package expects; the test is the judge. |
| Python and TypeScript disagree on a header detail | Decode both with the spec (`specs/transports-v2/http.md`); record the mismatch under "Found, not fixed" (an upstream issue is an owner step) and work around it only if the spec allows. |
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
