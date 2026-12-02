/**
 * Which browser checks a run picks: the three tiers and the legacy rule. Pure, so
 * `scripts/verify-tiers.test.mjs` can hold it without a browser.
 *
 * - `smoke`: every page loads, draws something and passes axe, in a few minutes
 *   (the checks marked `smoke: true`). `npm run check` adds it to `--changed`.
 * - `full`: every check but the legacy ones. A plain `npm run verify` and the nightly run.
 * - `legacy`: the old Diorama and Scene Creator (`?engine=old`, marked `legacy: true`).
 *   Only when asked by name, by `--legacy`, or when `--changed` finds their own
 *   page files changed (see `legacyHit`).
 */

export const TIERS = ['smoke', 'full', 'legacy']

/** Whether a name on the command line asks for this check: its own name, its group, or a tier it is in. */
export function asks(name, c) {
  if (name === 'smoke') return !!c.smoke
  if (name === 'full') return !c.legacy
  if (name === 'legacy') return !!c.legacy
  return name === c.name || name === c.group
}

/** Names that are neither a tier, a check nor a group. */
export const unknownNames = (checks, names) => names.filter((n) => !TIERS.includes(n) && !checks.some((c) => c.name === n || c.group === n))

/**
 * The checks a run picks, in the checks' own order.
 * - `names`: tiers, check names or groups from the command line. Alone they pick what they name (a legacy check
 *   or group named outright is picked); with `changed` they narrow it.
 * - `changed`: the names `--changed` (or `--files`) found the files reach, or null.
 * - `smoke`, `legacy`: add the whole tier (`--smoke`, `--legacy`).
 * With nothing asked, the run is `full`.
 */
export function pickChecks(checks, { names = [], changed = null, smoke = false, legacy = false } = {}) {
  const named = (c) => names.some((n) => asks(n, c))
  let base
  if (changed) base = checks.filter((c) => changed.has(c.name) && (!names.length || named(c)))
  else if (names.length) base = checks.filter(named)
  else base = checks.filter((c) => !c.legacy)
  const want = new Set(base.map((c) => c.name))
  for (const c of checks) if ((smoke && c.smoke) || (legacy && c.legacy)) want.add(c.name)
  return checks.filter((c) => want.has(c.name))
}

/**
 * Whether a changed file reaches a legacy check: only through what it alone covers. A file the rest of the
 * suite also reaches (shared engine code, the controls, the harness, the build) is checked by the rest; the
 * old pages' checks run only for their own page files, for what only they import, and for their own check file.
 * - `own`: the files the check's entries reach through imports; `files`: its plain `files` list
 * - `shared`: every file a non-legacy check reaches (entries, parts and plain files)
 * - `checkFile`: the check's own group file, `scripts/verify/checks/<group>.mjs`
 */
export function legacyHit(f, { own, files = [], shared, checkFile }) {
  if (f === checkFile) return true
  if (shared.has(f)) return false
  return own.has(f) || files.some((p) => (p.endsWith('/') ? f.startsWith(p) : f === p))
}

/** The backends a check draws with: WebGPU alone by day, both with `--both` (the nightly run). */
export const backendsFor = (both) => (both ? ['webgpu', 'webgl'] : ['webgpu'])
