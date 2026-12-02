# Draft: CLAUDE.md's `npm run check` bullet

A draft replacement for the second bullet of CLAUDE.md's Commands section, for whoever merges this branch to paste
in (CLAUDE.md itself is left alone here). The rest of the change is described in docs/testing.md ("Three tiers").

---

- `npm run check` before merging: `npm test`, the build, then `verify --changed --smoke` (the browser checks the changed files reach, by imports, plus the smoke tier; a file half the checks import runs the `core` set, `--wide` for all). All three print a line or two when they pass and each failure once; the rest is in `verify-shots/` (`tests.txt`, `build.txt`, `report.txt`): read the summary, open a report only for a failure it names (`npm run test:loud`, `verify --loud` for everything). A failed browser check runs once more alone; one that then passes is `flaky`, not a failure. The browser checks come in three tiers (`scripts/verify/tiers.mjs`, docs/testing.md): `smoke` (every page loads, draws something and passes axe, under 10 minutes here: `npm run verify -- smoke`), `full` (every check but the legacy ones: a plain `npm run verify`, and the nightly run) and `legacy` (the old Diorama and Scene Creator at `?engine=old`, `checks/legacy.mjs` and `checks/creator.mjs`: only by name, `npm run verify -- legacy`, `--legacy`, or when `--changed` finds a file only they cover). Checks that can draw on both backends draw on WebGPU alone unless given `--both`. `.github/workflows/check.yml` runs the unit tests and the build on every PR, and the full tier on both backends (`--both`) nightly on main (a failed night opens the issue "Nightly browser checks are failing", which closes itself when green; look at it before blaming a branch for a failure it didn't cause); PRs don't get the browser checks there: run `npm run check` yourself. Full `npm run build && npm run verify` (the full tier, three at a time) for build, hosting or harness changes, or when asked. Real Chromium against dist with vercel.json headers, plus axe; screenshots in verify-shots/. Checks live in `scripts/verify/checks/` with the source files they cover; a new page or experiment needs one, and a page that draws a line in `checks/smoke.mjs`. See docs/testing.md.

---

Other lines in CLAUDE.md that name checks and would want the same care when this lands:

- The Diorama section's "Verify: `diorama-picker`", "`diorama-glow`", "`diorama-model`", "`diorama-transition`" and
  Scene Creator's `scene-creator*` lines now name legacy checks (run with `npm run verify -- legacy`).
- "The switch is made" names verify's `experiments.mjs`, `creator.mjs` and `transitions.mjs` as driving the old pages:
  the old Diorama's checks and the transition check are now in `checks/legacy.mjs` (`transitions.mjs` is gone), and
  `layout` expects the new Diorama's tabs (Scene, Style, Export, View).
- "Every scene also has a recorded loop … Verify's Diorama … checks" and the "whole browser suite on the branch"
  bullet describe the three old `diorama-scenes` checks: they are gone; every scene is now opened on the new page by
  `diorama-next-scenes-1` to `-3` (`checks/next.mjs`).
