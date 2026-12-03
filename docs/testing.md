# Testing Blobscape

Blobscape has two kinds of checks: unit tests in Node (`npm test`, under a
minute, no GPU) and browser checks (`npm run verify`), which load the built site
in a real Chromium under the production headers. Every page and experiment
has its own browser checks, so a change only needs the ones it can reach.

## Which command for which change

Run the one that fits before merging. Say in the PR which one ran.

| The change | Run |
| --- | --- |
| Docs, tests only, copy in a `.md` file | `npm test` |
| Anything else (the usual case) | `npm run check` (the checks your change reaches, plus the smoke tier) |
| The build, hosting headers, `package.json` beyond its runtime `dependencies`, the check harness; or before a release | `npm test && npm run build && npm run verify` (the full tier) |
| The old Diorama or Scene Creator (`?engine=old`) | `npm run check` finds them; `npm run verify -- legacy` for all of them |
| Just want one area again after fixing it | `npm run verify -- <check, group or tier>` |

## Three tiers

The browser checks come in three tiers (`scripts/verify/tiers.mjs`, held by `scripts/verify-tiers.test.mjs`):

| Tier | What | How long here (3 at a time) |
| --- | --- | --- |
| `smoke` | every page loads, draws something and passes axe: `site`, `whats-new`, the desktop page sweeps, `layout`, the engine page, its docs and spec, the dark tools, the new Diorama and Scene Creator, and `smoke-draw-1`/`-2` (`checks/smoke.mjs`: each page that draws comes up and draws a picture that is not blank) | under 10 minutes |
| `full` | every check but the legacy ones: a plain `npm run verify`, and the nightly run | see `--list` |
| `legacy` | the old Diorama and Scene Creator (`?engine=old`: `checks/legacy.mjs` and `checks/creator.mjs`) | about an hour |

- `npm run verify -- smoke`, `-- full`, `-- legacy` run a tier; names, groups and tiers mix (`-- smoke creature`).
- `--smoke` and `--legacy` add a tier to whatever else is picked; `npm run check` is `--changed --smoke`.
- Legacy checks run only when asked: by name, group or tier, by `--legacy`, or when `--changed` finds a file only
  they cover: the old pages themselves, what only they import, and their own check files. A file the rest of the
  suite also reaches (the engine, the shared controls, the harness, the build) is left to the rest.
- Checks that can draw on both backends draw on WebGPU alone unless given `--both`, which the nightly run passes;
  what compares the two backends is skipped then. `t.backends` (`['webgpu']`, or both) and `t.both` are what a
  check loops over. The engine lab (a core check) and the creature tag keep both every time, so WebGL is still
  drawn by day.

The engine docs' reference is checked against the code by a unit test that needs TypeDoc, which lives in its own
small package (`tools/api-docs`); `npm run check` installs it first (`npm run docs:deps`), and without it that one
test is skipped.

## Keeping the unit tests quick

`npm test` runs on every pull request, so it should stay a few minutes. Test files run side by side, one for each
processor but one; the tests inside a file run one after another. So:

- Plan or cut a heavy thing once in a file and share it between its tests (`islands.test.ts` keeps each island and
  world it plans; `grass.test.ts` cuts its island once).
- Cut far coarser than the page does. What a test measures seldom depends on the grid: `islands/cut.test.ts` cuts an
  island at a ninth of the page's blobs and gets the same answers.
- Inside a loop over blobs or pixels, build no message for a check that passes: `if (!ok) assert.fail(...)`, not
  `assert.ok(ok, \`...\`)`, which writes the message out every time.
- A test that has to stay heavy gets a file of its own, or is dealt over several (`diorama/scenesBuild.ts` and its
  four `scenes.build<n>.test.ts` files), so it runs beside the others and not after them.

`node --test --experimental-strip-types --test-reporter=spec <file>` prints each test's time.

## What you read

Every command says little when it passes, so a run costs a few lines to read
(it used to print about 60,000 tokens of "ok"):

- `npm test` prints each failure and one line of totals (`540 tests pass, 1
  skipped`). The full report is `verify-shots/tests.txt`; `npm run test:loud`
  prints it.
- `npm run verify` prints a line a check, then each failure once (a line
  repeated is counted, a long one cut). Every step of every check is in
  `verify-shots/report.txt`; `--loud` prints it all.
- `npm run check` (`scripts/check.mjs`) prints `build ok` for the build and
  keeps its output in `verify-shots/build.txt`.

Read the summary. Open a report only for a failure it names.

A check that fails is run once more on its own before it counts: side by side,
software rendering misses a wait now and then. One that then passes is listed
as `flaky` and the run stays green; say so in the PR, and fix the check's wait
if it keeps coming up. More than five failures are a break, not flakes, and are
not run again. `--no-retry` skips this.

## On GitHub

`.github/workflows/check.yml` runs the unit tests and the build on every pull
request, and the full tier of browser checks on both backends (`--both`) each
night on `main` (and by hand: Actions, Check, Run workflow, with an optional
list of check names, groups or tiers; `legacy` runs the old pages' checks). A night
that fails opens one issue, "Nightly browser checks are failing", with a link to
the run; later failed nights add a line to it, and the first green night closes
it. The run keeps `verify-shots/` for a week.

The browser checks are not run on pull requests there: every check takes about
40 minutes on GitHub's shared runners, against a few minutes for the checks one
change reaches in a session. So a session still runs `npm run check` itself
before merging, and the nightly run is the net under it: it catches what
`--changed` did not think to run.

Two things made the checks hold on those runners. `VERIFY_SLOW=3` gives every
wait three times as long (a runner's speed swings a lot from run to run), with
two checks at a time instead of three. And an `offscreen` stage copies its
frames to a CPU canvas (`willReadFrequently`): on a GPU canvas the first read
of a picture came back with a few faint pixels rounded differently from every
later read, which a check that draws one moment twice took for a flicker.

`scripts/verify/known-failures.json` is for the rare case where main is red and
the fix will take more than a day: `{ "check", "issue", "until" }` names a
check, the issue that tracks it and the day the excuse runs out (a week at
most). A named check that fails is said in one line and doesn't fail the run;
one that passes again asks to be taken off. Keep the list empty. It is never
the answer to a check a branch broke.

## How `--changed` picks

`npm run check` is `npm test`, `npm run build` and then
`npm run verify -- --changed`: the browser checks that the files changed since
`main` (committed, uncommitted and new) can reach, and no others. If the changes
touch the build or the harness, that is every check, so it becomes the full run
on its own; you never have to work out the reach by hand.

Some examples of what `--changed` runs:

| Change | Checks |
| --- | --- |
| One scene description (`diorama/scenes/bee.ts`) | that scene only |
| One lesson (`lessons/Paint.tsx`) | its lesson check and that page in the desktop and phone sweeps |
| The site's copy and dates (`site.ts`, `meta.ts`) | `site` |
| Header or footer | `site`, `lessons-basics`, both page sweeps |
| The pixel pass (`splat-engine/pixelPass.ts`) | every page drawn by the engine |
| The engine's renderer (`splat-engine/engine.ts`, `shadow.ts`) or `splat-core/pixel.ts` | the `core` checks among those they reach: `creature`, `engine-lab`, `diorama-next`, `scene-creator-next`, `sandbox-tools` (and `sprite` for `pixel.ts`); `--wide` runs the rest |
| A file most checks import (`splat-core/blobs.ts`, `shared/ui.tsx`, `routes.ts`, the lesson shell) | the 10 `core` checks (see below) |

To see what a change would run without running it:

```sh
npm run verify -- --files=src/blobscape/lessons/Paint.tsx --why --list   # any files
npm run verify -- --changed --why --list                                  # your branch
```

## How it works

- The checks live in `scripts/verify/checks/<group>.mjs`, one object per check:
  `name`, `about`, `entries` (source files, followed through their imports),
  `files` (paths or folders taken as they are: HTML, `public/` assets, docs)
  and `run(t)`. `t` is the shared kit from `scripts/verify/lib.mjs`: `open`,
  `ok`, `fails`, `axe`, `tabClick`, `solidPixels`, `ballPly`. Each check opens
  its own pages and closes them; nothing is shared between checks.
- `npm run verify -- --list` lists every check with its last time.
- A check can have `parts` (the page sweeps have one per page, the
  `diorama-next-scenes` lanes one per scene file, `smoke-draw` one per page):
  `--changed` then runs only the parts a change reaches, and the check asks
  `t.wants(key)`.
- A check marked `smoke: true` is in the smoke tier; one marked `legacy: true`
  only runs when asked (see Three tiers).
- `scripts/verify/graph.mjs` reads imports (static, `import()`, `new URL()`
  workers, `?raw`), and which packages each file imports by name. A change to
  `package.json` that only adds, bumps or drops runtime `dependencies` reaches
  just the checks whose files import those packages (the lock file goes with
  it; `--why` shows them as `pkg:<name>`, and `--files=pkg:<name>` asks the same
  by hand). Any other change to `package.json` (scripts, `devDependencies`,
  which build and test the site), a lock file change on its own,
  `vite.config.ts`, `vercel.json`, `tsconfig.json` or the harness reach every
  check; tests, `docs/` (except the
  spec) and the loop recorder reach none. The app shell and the site's chrome
  and copy (`App.tsx`, `site.ts`, `meta.ts`, `engineCopy.ts`, header, footer,
  logo) are not followed into from other checks: what they can break is the
  chrome, which the checks that name them cover.
- A file that reaches half or more of the checks through imports (the blobs,
  the shared controls, the router, the lesson shell, toasts, the engine's
  renderer and pixel pipeline) runs only the checks
  marked `core: true`: `site`, `lessons-basics`, `lessons-rigs`,
  `sandbox-tools`, `creature`, `diorama-next`, `scene-creator-next`,
  `engine-lab`, `sprite`, `fit` and `layout`. Between them they draw with Spark
  and with the engine on WebGPU and WebGL, draw on the new pixel renderer, make
  sprite sheets, train, pose on the CPU, edit in the sandbox and lay out every
  experiment, in a few minutes instead of an hour. Add
  `--wide` to run everything such a file reaches, for example when a change to
  the shared controls could show on every page.
- `--changed` prints any changed file no check covers. That usually means a new
  page or asset that needs a check.
- A page that draws needs a line in `checks/smoke.mjs` (its address, what to wait
  for, what draws a frame and the element that shows it), so the smoke tier sees it.
- Checks run three at a time, each in its own Chromium (`--jobs=N` to change it),
  longest first by the times in `verify-shots/timings.json` (one with no time yet
  first of all). A check that runs
  past 15 minutes is stopped and failed (`--limit=<seconds>`).
- The browser here renders WebGPU and WebGL in software (SwiftShader), so a
  scene build or a frame costs far more than on a laptop. Engine pages draw
  off-screen (`?offscreen=1`) and the check calls `stage.frame(t)`.

## Writing a check

- Add it to the group file it belongs with, or a new file in `checks/`. Give it
  `entries` (the page component is usually enough) so `--changed` finds it.
- Off-screen engine pages have no frame loop, so a waiting mark stays up until
  the check draws a frame. Wait for the stage (`window.__engine`,
  `window.__creature`, …), not for the mark to go: a wait for the mark
  times out every run (this cost 8 minutes a run until 2026-11-17).
- Judge drawing by what must be true for any input, not by exact counts tuned
  to one creature or seed: a seeded monster can be dark, and a creature that
  changes shape changes its pixel counts. Compare two frames, or a share of the
  frame, before reaching for a fixed number.
- Anything that doesn't need a browser (data, math, file round trips, baking on
  the CPU) is a unit test next to its module instead: it runs in seconds and
  every time.
- The pages on the new pixel renderer (`?engine=new`) are `diorama-next` and `scene-creator-next`
  (`checks/next.mjs`). Their hooks (`window.__dioramaNext`, `window.__creatorNext`) draw a moment on demand with
  `draw(t)`; read the picture straight after with `read()` (or `stage.read()`) in the same `evaluate`. Options there
  are `<select>`s: pick with `selectOption` after opening the tab.
- Click a control in a tab with `tabClick`: it opens the tab (the sandbox's
  mode) and any folded section (`details`, as in the sandbox's Scene) that
  holds it first. The sandbox's own layout (every mode on a desktop and a
  390 px phone, the view keeping half the phone's height, `?mode=`, the mode
  and tool keys) is `sandbox-modes`. The sandbox's checks are slow here: run
  them with `--jobs=1` when one times out on a click.
