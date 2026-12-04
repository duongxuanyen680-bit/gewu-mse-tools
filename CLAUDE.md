# CLAUDE.md

Guidance for Claude Code and other coding agents working in this repository (`AGENTS.md` points here). Human contributors follow the same rules.

Interactive Materials Science Fundamentals (材料科学基础) teaching site. Pure front-end SPA: Vite + vanilla ES modules, Three.js (pinned 0.170.0) for 3D, SVG for 2D. No backend, no login, no analytics. Docs and UI copy are in Chinese; report in Chinese.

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
npm run qa                  # screenshots of every module, light+dark, into qa/
npm run ab                  # refactor A/B screenshot comparison (qa/refactor-ab.mjs)
npm run check               # lint + test + build + verify in one call
```

GitHub Actions (`.github/workflows/check.yml`) runs lint + test + build on every push and PR. `verify` runs only on the maintainer's machine: its baselines are shot with that machine's fonts, so text differs anywhere else. `verify` exits if port 5260 is taken (never kills the occupant). `CHROME_PATH` overrides where Chrome is found.

## How work is organised

- **One GitHub issue = one task = one PR into `main`.** Issues follow `.github/ISSUE_TEMPLATE/task.md`: goal, the files the task may touch, done-when, how to verify, which verify modules are expected to change. The PR says `Closes #n` and follows the PR template.
- **Stay inside the issue's file list.** If the task needs another file, say so in the issue instead of widening the diff. Several tasks run in parallel; disjoint file lists are what keeps them from colliding.
- **Branch from current `main`**, named `<agent>/<issue>-<slug>` (e.g. `codex/6-binary-spec`; human contributors use any name), and rebase on it before asking for review. Don't merge or deploy; the maintainer reviews, merges and releases.
- **Maintainer-only files:** `src/modules/changelog.js` and `qa/verify-baseline/` change only when the maintainer releases. CI (`release-files` job) fails any PR that touches them. Say in the PR which verify modules should look different.
- **New modules** all touch `registry.js`, `marks.js`, `launch-cloud.js`, `styles.css`, `shell.test.js` and `qa/verify/verify.mjs`, so they merge one at a time; the next one rebases first.
- **Labels:** `agent:ready` (open to pick up), `agent:working` (taken; the issue says by whom), `needs:maintainer` (waiting for a product or knowledge decision), `mod:<hash>` (module area).

## Architecture

The layer map and design decisions live in `docs/architecture/` (`MAP.md`, `ADR.md`); read `MAP.md` before structural changes and record new decisions in `ADR.md`. In short:

- `src/main.js` — shell: hash routing, ←/→ module switching (not while an input is focused), theme toggle, PNG export. `src/registry.js` is the single module list (hash → lazy `import()`); `src/launch.js` is the launch page. Each module exports `mount(stage, side, { themeNow })` and the shell disposes the previous one on switch.
- `src/core/*.js` — pure, render-independent computation. Most unit tests live here. Keep logic here, not in modules. `src/core/ternary.js` is the public interface over the split `ternary-*.js` files; horizontal/vertical sections, projection and 3D all read the same `regionAt` table. `ternary-audit.js` is a consistency checker and must not end up in the build output.
- `src/modules/*.js` — DOM + Three.js/SVG rendering per module, calling into `src/core`; the ternary module is split into `ternary.js`, `ternary-common.js`, `ternary-flat.js`, `ternary-space.js`.
- Shared base: `src/scene.js` (`createView`, the only 3D view runtime), `src/svg.js`, `src/theme.js` (localStorage key `lattice-bench-theme`), `src/ui.js`, `src/notation.js`, `src/export.js` (2× PNG with `BRAND_NAME` watermark), `src/marks.js`.

## Conventions

- Behavior locked by existing tests must not change; never edit or delete existing assertions without the maintainer's approval.
- Don't touch `src/core` or ternary geometry unless the task is about them.
- No `.skip`, `.only`, or `console.log` in committed code.
- Domain knowledge (crystallography, phase diagrams, dislocations…) is checked against authoritative public sources (university course pages, ASM/NIST, IUCr, DoITPoMS). Cite the source URL in the PR and commit message; never paste textbook text into the repo.
- Avoid unnecessary secondary labels and descriptions. Let the layout do the explaining.
- Original UI and copy only; don't copy code, CSS, text or images from other sites (ADR-020).
- The repository is public: no internal notes, local paths or private tooling in code, comments, docs, issues or PRs.
- Naming: public-facing name 「材科基教学网站」, brand 「格物」 (`BRAND_NAME`). The verify tooling still says 材格志 / lattice-bench — the page HTML check in verify looks for `材格志`.

## Reference docs

`README.md`, `DESIGN.md` (visual system), `docs/architecture/MAP.md`, `docs/architecture/ADR.md`.
