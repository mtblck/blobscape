// The @blobscape/engine package's entry reaches only the engine, splat-core and three.js when it runs: no Spark, no
// site code (pages, React, shared UI). Type-only imports don't count, since they leave nothing in the build.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'

const root = resolve(new URL('..', import.meta.url).pathname)

function graph(entry) {
  const files = new Set(), outside = new Set()
  const walk = (f) => {
    if (files.has(f)) return
    files.add(f)
    const src = readFileSync(f, 'utf8')
    for (const m of src.matchAll(/^\s*(import|export)\s+(type\s+)?([^'";]*?)\s*from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/gm)) {
      if (m[2] || /^\{\s*type\s/.test(m[3] ?? '') && !/,\s*(?!type\s)\w/.test(m[3])) continue
      const spec = m[4] ?? m[5]
      if (spec.startsWith('.')) walk(resolve(dirname(f), spec))
      else outside.add(spec)
    }
  }
  walk(entry)
  return { files: [...files].map((f) => relative(root, f)), outside: [...outside] }
}

test('the engine package runs on three.js alone, with no Spark and no site code', () => {
  const { files, outside } = graph(resolve(root, 'src/splat-engine/index.ts'))
  assert.deepEqual(outside.filter((s) => s !== 'three' && !s.startsWith('three/')), [])
  const site = files.filter((f) => !/^src\/(splat-engine|splat-core|splat-to-sprite)\//.test(f))
  assert.deepEqual(site, [])
  assert.ok(files.length > 30, `only ${files.length} files reached`)
})

test('the <blobscape-creature> element is part of the package: engine files and three.js alone, and exported', () => {
  const { files, outside } = graph(resolve(root, 'src/splat-engine/element.ts'))
  assert.deepEqual(outside.filter((s) => s !== 'three' && !s.startsWith('three/')), [])
  assert.deepEqual(files.filter((f) => !/^src\/(splat-engine|splat-core|splat-to-sprite)\//.test(f)), [])
  const pkg = JSON.parse(readFileSync(resolve(root, 'packages/engine/package.json'), 'utf8'))
  assert.equal(pkg.exports['./element'].import, './dist/element.js')
  assert.equal(pkg.exports['./blobscape-creature.js'], './dist/blobscape-creature.js')
  // importing it defines the element, so a bundler must not drop the import
  assert.ok(pkg.sideEffects.includes('./dist/element.js'))
  // the site serves the one-file build to other sites, which needs the header that lets them load it
  const v = JSON.parse(readFileSync(resolve(root, 'vercel.json'), 'utf8'))
  const open = v.headers.find((h) => new RegExp(`^${h.source}$`).test('/embed/blobscape-creature.js') && h.headers.some((x) => x.key === 'Access-Control-Allow-Origin' && x.value === '*'))
  assert.ok(open && new RegExp(`^${open.source}$`).test('/rigged-splats/fox.glb'), 'vercel.json must send Access-Control-Allow-Origin: * for /embed/ and /rigged-splats/')
})

test('the package manifest is publishable (Matt said go, 2026-11-17), and three.js is a peer', () => {
  const pkg = JSON.parse(readFileSync(resolve(root, 'packages/engine/package.json'), 'utf8'))
  assert.equal(pkg.name, '@blobscape/engine')
  assert.ok(!pkg.private)
  assert.ok(pkg.peerDependencies.three)
  assert.ok(!pkg.dependencies)
  // one version for the site and the package: `npm run release` sets both, and the release workflow publishes it
  assert.equal(pkg.version, JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')).version)
  assert.equal(pkg.publishConfig?.access, 'public')
})

test('the pixel renderer is its own door: engine files alone, no three.js, every public name in its types', () => {
  const { files, outside } = graph(resolve(root, 'src/splat-engine/pixel/index.ts'))
  assert.deepEqual(outside, [], 'the pixel entry reaches past the engine at run time')
  assert.deepEqual(files.filter((f) => !/^src\/(splat-engine|splat-core)\//.test(f)), [])
  const pkg = JSON.parse(readFileSync(resolve(root, 'packages/engine/package.json'), 'utf8'))
  assert.equal(pkg.exports['./pixel'].import, './dist/pixel.js')
  assert.equal(pkg.exports['./pixel'].types, './dist/types/splat-engine/pixel/index.d.ts')
  assert.ok(readFileSync(resolve(root, 'tsconfig.engine.json'), 'utf8').includes('src/splat-engine/pixel/index.ts'))
  // the entry's own comment sits on its first export: `@internal` written there would strip PixelStage from the types
  assert.doesNotMatch(readFileSync(resolve(root, 'src/splat-engine/pixel/index.ts'), 'utf8').split(/^export /m)[0], /@internal/)
})

/** Every file a built entry loads (static and dynamic imports alike), and the bare names it asks for. */
function builtGraph(entry) {
  const files = new Set(), outside = new Set()
  const walk = (f) => {
    if (files.has(f)) return
    files.add(f)
    for (const m of readFileSync(f, 'utf8').matchAll(/^(?:import|export)\b[^'";]*?from\s*['"]([^'"]+)['"]|^import\s*['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]\s*\)/gm)) {
      const spec = m[1] ?? m[2] ?? m[3]
      if (spec.startsWith('.')) walk(resolve(dirname(f), spec))
      else outside.add(spec)
    }
  }
  walk(entry)
  return { files: [...files], outside: [...outside] }
}

test('built, the pixel entry and the chunks it loads reach no three.js, and share their engine code with the main entry', { skip: !existsSync(resolve(root, 'packages/engine/dist/pixel.js')) && 'run npm run engine:build first' }, () => {
  const dist = resolve(root, 'packages/engine/dist')
  const pixel = builtGraph(resolve(dist, 'pixel.js'))
  assert.deepEqual(pixel.outside, [], 'a chunk the pixel entry loads imports a package (three.js would need to be installed)')
  const main = builtGraph(resolve(dist, 'index.js'))
  const shared = pixel.files.filter((f) => main.files.includes(f))
  assert.ok(shared.length > 0, 'the two entries share no chunk, so the engine is shipped twice')
  // a class written once: one copy of Skeleton, so a skeleton from one entry is an instance of the other's
  const skeletons = [...new Set([...pixel.files, ...main.files])].filter((f) => /^(?:class Skeleton\b|var Skeleton = class\b)/m.test(readFileSync(f, 'utf8')))
  assert.equal(skeletons.length, 1, `Skeleton is declared in ${skeletons.length} built files`)
  // the chunks ship: they sit under dist, which the manifest publishes
  const pkg = JSON.parse(readFileSync(resolve(root, 'packages/engine/package.json'), 'utf8'))
  assert.ok(pkg.files.includes('dist'))
})

/** The fenced `ts` blocks of one section of the package README. */
const readmeBlocks = (heading) => {
  const text = readFileSync(resolve(root, 'packages/engine/README.md'), 'utf8')
  const at = text.indexOf(`\n## ${heading}\n`)
  assert.ok(at >= 0, `the README has no section ${heading}`)
  const section = text.slice(at + 1).split(/\n## /)[0]
  return [...section.matchAll(/^```ts\n([\s\S]*?)^```$/gm)].map((m) => m[1])
}

/** The fenced blocks of one kind in the package's guide for writing scenes (packages/engine/AGENTS.md), shipped in the package. */
const guideBlocks = (kind) => [...readFileSync(resolve(root, 'packages/engine/AGENTS.md'), 'utf8').matchAll(new RegExp('^```' + kind + '\\n([\\s\\S]*?)^```$', 'gm'))].map((m) => m[1])

test('the package ships its guide for writing scenes, and every scene in it is sound and compiles', async () => {
  const pkg = JSON.parse(readFileSync(resolve(root, 'packages/engine/package.json'), 'utf8'))
  assert.ok(pkg.files.includes('AGENTS.md'))
  assert.match(readFileSync(resolve(root, 'packages/engine/README.md'), 'utf8'), /\(AGENTS\.md\)/)
  const { checkScene, compileScene } = await import('../src/splat-engine/sceneDoc.ts')
  const { outsideProps } = await import('../src/splat-engine/project.ts')
  const scenes = guideBlocks('json')
  assert.ok(scenes.length >= 2)
  for (const text of scenes) {
    const doc = JSON.parse(text)
    assert.deepEqual(checkScene(doc), [], doc.name)
    assert.deepEqual(outsideProps(doc), [], doc.name)
    compileScene(doc)
  }
})

test("the engine lessons' take-away code, the scene guide's examples and the README's pixel renderer compile against the package", async () => {
  const { mkdtempSync, writeFileSync, rmSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { execFileSync } = await import('node:child_process')
  const { lessonCodes } = await import('../src/blobscape/build/codes.ts')
  const dir = mkdtempSync(resolve(tmpdir(), 'lesson-code-'))
  try {
    const codes = [...lessonCodes(), ...guideBlocks('ts').map((source, i) => ({ name: `guide-${i}`, source })), ...readmeBlocks('The pixel renderer').map((source, i) => ({ name: `readme-pixel-${i}`, source }))]
    for (const c of codes) writeFileSync(resolve(dir, `${c.name}.ts`), `${c.source}\nexport {}\n`)
    writeFileSync(resolve(dir, 'tsconfig.json'), JSON.stringify({
      compilerOptions: {
        target: 'ES2022', module: 'ESNext', moduleResolution: 'bundler', strict: true, noEmit: true, skipLibCheck: true,
        allowImportingTsExtensions: true, lib: ['ES2023', 'DOM'], types: [],
        // the package's entry as source: its own imports (three.js) resolve from the repo
        paths: { '@blobscape/engine': [resolve(root, 'src/splat-engine/index.ts')], '@blobscape/engine/pixel': [resolve(root, 'src/splat-engine/pixel/index.ts')] },
      },
      files: codes.map((c) => `${c.name}.ts`),
    }))
    try {
      execFileSync(resolve(root, 'node_modules/.bin/tsc'), ['-p', dir], { encoding: 'utf8' })
    } catch (e) {
      assert.fail(`the lessons' code or the guide's examples don't compile:\n${e.stdout}`)
    }
  } finally { rmSync(dir, { recursive: true, force: true }) }
})
