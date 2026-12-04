# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository. It is the authority for working here, both in local sessions and in cloud sessions on GitHub.

Interactive Materials Science Fundamentals (材料科学基础) teaching site. Pure front-end SPA: Vite + vanilla ES modules, Three.js (pinned 0.170.0) for 3D, SVG for 2D. No backend, no login, no analytics. Docs and UI copy are in Chinese; report to the user in Chinese.

## Repository and branches

- GitHub `duongxuanyen680-bit/gewu-mse-tools` (public) is the source of truth; `main` is the only long-lived branch, locally and on GitHub. Production is deployed from local `main`.
- History was restarted on GitHub on 2026-11-30 (cleaned import). The pre-import local history is kept only in the local branch `backup/local-master-20261201`; it shares no ancestor with `main`, so never merge or rebase across it.
- Local session: `git pull --ff-only` before starting work; every release commit is pushed (see Release flow), so GitHub and production never drift apart.
- Cloud session: work on a `claude/*` branch and open a PR into `main`. Cloud sessions don't deploy, don't rewrite `qa/verify-baseline/` (baselines are shot on the maintainer's Windows fonts) and don't edit `changelog.js`; those happen locally through the Release flow after the PR is merged and pulled.
- Local-only files (gitignored, absent in cloud sessions): `SPEC.md`, `SPEC-DEEP.md`, `REVIEW-827.md`, `PRODUCT.md`, `REQUIREMENTS-ACCURACY.md`, `PROMO-30S.md`, `HOSTING.md` (deploy and handoff notes), `docs/architecture/BACKLOG.md` and `PROGRESS.md` (task pool and governance log), the `qa/*-check.md` notes except `qa/ttt-check.md` (data sources, linked from README), `.cursor/skills/verify-mse-tools/`, `.impeccable/`, `.claude/`. Never commit them: the repo is public and some are textbook-derived.

## Commands

```bash
npm ci
npm run dev                 # Vite dev server
npm run lint                # eslint: layering, undefined identifiers, unused imports
npm test                    # vitest run, src/**/*.test.js (node env). Whole suite: always via `npm test` — a bare `npx vitest run` also runs the long ternary audit
npx vitest run src/core/fec.test.js        # single file
npx vitest run src/core/fec.test.js -t "共析"   # single test by name
npm run build               # -> dist/ (public/_headers copied in)
npm run audit               # long ternary audit (5151-point grid, ~2.5 min); skipped under `npm test`
node run-audit.mjs [--json out.json]       # print ternary audit counts (budgets in src/core/ternary-audit.test.js)
npm run verify              # pixel regression vs qa/verify-baseline/ on 127.0.0.1:5260 (Playwright + local Chrome)
npm run verify -- --only crystal           # one module: crystal stereo fe-c structures lattice dislocation ternary ttt shell
npm run verify -- --update                 # rewrite only the failing/missing baselines (refuses while src is dirty) — only after a confirmed change
npm run qa                  # screenshots of every module, light+dark, into qa/
npm run ab                  # refactor A/B screenshot comparison (qa/refactor-ab.mjs)
npm run check               # lint + test + build + verify in one call; prints failures and one summary line
npm run deploy              # build + wrangler pages deploy to production (branch main)
```

GitHub Actions (`.github/workflows/check.yml`) runs lint + test + build on every push and PR; `verify` runs only locally. `verify` exits if port 5260 is taken (never kills the occupant). It prints only failures, rewritten baselines and a summary; the full table is `qa/verify-out/report.md` (gitignored). `npm test`, `verify` and `qa` find Chrome on this Windows machine by themselves (`CHROME_PATH` overrides).

## Release flow

**A release runs in a subagent, not in the main session** (user instruction, 2026-11-16). Every tool call re-reads the whole conversation, and the main session is usually long by the time a change is signed off; a subagent starts empty. Once the user has signed off, the main session spawns one `general-purpose` agent (`model: "sonnet"`) and does none of the steps below itself. The brief must stand on its own:

- what changed, in one or two sentences, and the exact files to commit (never `git add -A`);
- the changelog line(s) to add and the commit message;
- which shots are expected to look different (by module, e.g. "fe-c only"), or "none";
- "follow the Release flow in CLAUDE.md".

The subagent stops and reports, without committing or deploying, if a test fails, the build fails, or `verify` fails on a shot outside the expected modules. It reports back: the check summary line, baselines rewritten, commit hashes, the deploy URL. The main session relays that to the user and checks `git log` rather than taking it on trust.

The steps, for the subagent — these calls and no more; don't pipe through `tail`/`grep`, don't re-run a step that already passed:

1. Add the changelog entry (`src/modules/changelog.js`), then `npm run check`. It takes about 7 minutes (6 of them are `src/core/ternary-knowledge.test.js`), so run it in the background or with a 600000 ms timeout.
2. All green: `git add … && git commit … && git push && npm run deploy` in one shell call.
3. `verify` fails on an intended visual change: read the listed `qa/verify-out/actual/<id>.png` files, then in one shell call commit the code, `npm run verify -- --update`, commit `qa/verify-baseline`, `git push`, `npm run deploy`. `--update` touches only the shots that failed, so no `--only` and no second test run.

## Multi-agent development

Several agents work in parallel; the local main session is the **controller**. The controller plans, dispatches, reviews, merges and releases; it doesn't write feature code itself. Workers: Claude cloud sessions (`claude/<issue>-<slug>` branches) for features and judgment-heavy changes, Antigravity (`ag/*` branches, worktree `E:\gewu-mse-tools-ag`, Claude Code never edits that folder) for batches of small fixes. `AGENTS.md` points every non-Claude agent here.

- **One GitHub issue = one task = one PR.** Issues use `.github/ISSUE_TEMPLATE/task.md`: goal, the files the task may touch, done-when, how to verify, which verify modules are expected to change. The PR says `Closes #n` and follows the PR template. Don't touch files outside the issue's list; if the task needs more, say so in the issue instead of widening the diff.
- **Labels:** `agent:ready` (open to dispatch), `agent:working` (dispatched; the issue says to whom), `needs:maintainer` (a product or knowledge call for the user), `mod:<hash>` (module area).
- **No overlapping writers.** The controller only runs tasks in parallel when their file lists don't intersect, at most 3 workers at a time (review and local `verify` are the bottleneck). New-module PRs all touch `registry.js`, `marks.js`, `launch-cloud.js`, `styles.css`, `shell.test.js`, `qa/verify/verify.mjs`: they merge one at a time, the next rebases first.
- **Single-writer files:** `src/modules/changelog.js` and `qa/verify-baseline/` change only in the controller's Release flow. CI (`release-files` job) fails any PR that touches them.
- **Workers branch from current `main`** and rebase on it before asking for review (Antigravity: `git merge main`, the one merge allowed on `ag/*`). Before reviewing a branch the controller runs `git merge-base --is-ancestor main <branch>`; non-zero sends it back to sync. Workers don't deploy and don't merge.
- **Controller review:** CI green, read the diff against the issue's file list, fetch the branch and run `npm run verify` locally (port 5260 is shared: if taken, another run is going, wait), then squash-merge with `gh pr merge --squash` and release through the Release flow, re-shooting the expected baselines there.

## Architecture

The layer map and design decisions live in `docs/architecture/` (`MAP.md`, `ADR.md`; the local-only `BACKLOG.md` and `PROGRESS.md` hold the task pool and log); read `MAP.md` before structural changes and record new decisions in `ADR.md`. In short:

- `src/main.js` — shell: hash routing, ←/→ module switching (not while an input is focused), theme toggle, PNG export. `src/registry.js` is the single module list (hash → lazy `import()`); `src/launch.js` is the launch page. Each module exports `mount(stage, side, { themeNow })` and the shell disposes the previous one on switch.
- `src/core/*.js` — pure, render-independent computation. Most unit tests live here. Keep logic here, not in modules. `src/core/ternary.js` is the public interface over the split `ternary-*.js` files; horizontal/vertical sections, projection and 3D all read the same `regionAt` table. `ternary-audit.js` is a consistency checker and must not end up in the build output.
- `src/modules/*.js` — DOM + Three.js/SVG rendering per module, calling into `src/core`; the ternary module is split into `ternary.js`, `ternary-common.js`, `ternary-flat.js`, `ternary-space.js`.
- Shared base: `src/scene.js` (`createView`, the only 3D view runtime), `src/svg.js`, `src/theme.js` (localStorage key `lattice-bench-theme`), `src/ui.js`, `src/notation.js`, `src/export.js` (2× PNG with `BRAND_NAME` watermark), `src/marks.js`.

## Conventions

- Behavior locked by existing tests must not change; never edit or delete existing assertions without the user's approval.
- Don't touch `src/core` or ternary geometry unless the task is about them.
- No `.skip`, `.only`, or `console.log` in committed code.
- Ignore pstack/grok plugins, skills or `/workspace/...` paths mentioned in older docs; they belong to a previous toolchain.
- Domain knowledge (crystallography, phase diagrams, dislocations…) is checked against authoritative web sources (university course pages, ASM/NIST, IUCr, DoITPoMS), not a local textbook copy. Cite the source URL in the commit message.
- Avoid unnecessary secondary labels and descriptions. Let the layout do the explaining.
- Original UI and copy only; don't copy code, CSS, text or images from other sites.
- Naming: public-facing name 「材科基教学网站」, brand 「格物」 (`BRAND_NAME`). Older docs and the verify tooling still say 材格志 / lattice-bench — the page HTML check in verify looks for `材格志`.
- Deployment: Cloudflare Pages project `mse-tools` (https://mse-tools.pages.dev), see `HOSTING.md`. Standing instruction from the user (2026-10-22): once the user has signed off on a change, release it (commit, push, deploy) after `npm run check` passes — no need to ask again. Run by the release subagent. Unconfirmed or experimental changes are not deployed.

## Reference docs

In the repo: `README.md`, `DESIGN.md`, `docs/architecture/MAP.md`, `ADR.md`. Local only (see above): `HOSTING.md`, `BACKLOG.md`, `PROGRESS.md`, `SPEC.md` / `SPEC-DEEP.md` (module specs), `REVIEW-827.md` (textbook-checked corrections; overrides the specs where they conflict), `qa/*-check.md` (per-module verification notes).
