// Temporary: builds the site with several ways to group its chunks and prints what each screen
// would load. Runs in CI only, and goes before this branch is merged.
import { brotliCompressSync, constants } from 'node:zlib'
import { build } from 'vite'

const NEXT = /[\\/]src[\\/]next[\\/]/
const short = (id) => id.replace(/^.*[\\/](src|node_modules)[\\/]/, '').replace(/\?.*$/, '').replaceAll('\0', '')

/** Every module that has to be there before `start` can run, or that it can ask for later. */
function needs(start, info, later = false) {
  const found = new Set()
  const queue = [start]
  while (queue.length) {
    const id = queue.shift()
    if (found.has(id)) continue
    found.add(id)
    const one = info(id)
    if (one) queue.splice(0, 0, ...one.importedIds, ...(later ? one.dynamicallyImportedIds : []))
  }
  return found
}

/** The sets that a way of grouping can use. */
function sets(info) {
  const root = process.cwd()
  return {
    start: needs(`${root}/src/next/start.tsx`, info),
    main: needs(`${root}/src/next/main.ts`, info),
    oldFirst: needs(`${root}/src/main.tsx`, info),
    oldAll: needs(`${root}/src/main.tsx`, info, true),
  }
}

/** A group whose name `pick` gives from the sets. */
function group(pick, more = {}) {
  let known
  return {
    test: (id) => !id.startsWith('\0'),
    name: (id, context) => {
      const info = (one) => context.getModuleInfo(one)
      known ??= sets(info)
      if (info(id)?.dynamicImporters.length) return null
      return pick(id, known) || null
    },
    includeDependenciesRecursively: false,
    ...more,
  }
}

const isLibrary = (id) => id.includes('node_modules')
const ours = (id, s) => {
  if (!s.start.has(id) || s.main.has(id) || isLibrary(id)) return null
  return !s.oldAll.has(id) ? 'all' : s.oldFirst.has(id) ? 'both' : null
}
const WAYS = {
  now: () => undefined,
  // What every screen loads, in one file: all that the present site does not use as well.
  all: () => ({ groups: [group((id, s) => s.start.has(id) && !s.main.has(id) && !s.oldAll.has(id) && 'all')] }),
  // The same, and what both sites load at once in a second one.
  'all, both': () => ({ groups: [group(ours)] }),
  // The same, and small ones of the screens put together.
  'all, both, aware 4k': () => ({
    groups: [
      group(ours, { priority: 2 }),
      {
        name: 'part',
        test: NEXT,
        minShareCount: 2,
        entriesAware: true,
        entriesAwareMergeThreshold: 4000,
        includeDependenciesRecursively: false,
      },
    ],
  }),
  // As if the present site were gone.
  'all of it': () => ({
    groups: [group((id, s) => s.start.has(id) && !s.main.has(id) && !isLibrary(id) && 'all')],
  }),
  'all of it, and the library': () => ({
    groups: [group((id, s) => s.start.has(id) && !s.main.has(id) && 'all')],
  }),
}

const small = (text) => brotliCompressSync(text, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }).length
const kb = (bytes) => (bytes / 1000).toFixed(1).padStart(6)

async function look(name, codeSplitting) {
  const { output } = await build({
    logLevel: 'error',
    build: { write: false, rolldownOptions: { output: { codeSplitting } } },
  })
  const chunks = new Map(output.filter((file) => file.type === 'chunk').map((one) => [one.fileName, one]))
  const sizes = new Map(output.map((file) => [file.fileName, small(file.code ?? file.source)]))
  const closure = (start, found = new Set()) => {
    if (found.has(start) || !chunks.has(start)) return found
    found.add(start)
    for (const one of chunks.get(start).imports) closure(one, found)
    for (const css of chunks.get(start).viteMetadata?.importedCss ?? []) found.add(css)
    return found
  }
  const sum = (files) => [...files].reduce((all, file) => all + sizes.get(file), 0)
  const by = (part) => [...chunks.values()].find((one) => one.moduleIds.some((id) => id.endsWith(part)))
  const main = by('/src/next/main.ts')
  const start = by('/src/next/start.tsx')
  const old = by('/src/main.tsx')

  console.log(`\n== ${name}: ${chunks.size} chunks`)
  const early = closure(main.fileName)
  console.log(`   before anything else is asked for: ${early.size} files ${kb(sum(early))} KB`)
  const shared = closure(start.fileName, new Set(early))
  console.log(`   home ${shared.size} files ${kb(sum(shared))} KB`)
  const screens = [...chunks.values()].filter(
    (one) => one.isDynamicEntry && NEXT.test(one.facadeModuleId ?? '') && one !== start,
  )
  for (const one of screens) {
    const all = closure(one.fileName, new Set(shared))
    const style = [...all].filter((file) => file.endsWith('.css'))
    console.log(
      `   ${one.name.padEnd(12)} ${String(all.size).padStart(3)} files ${kb(sum(all))} KB, of it ${style.length} css ${kb(sum(style))} KB`,
    )
  }
  const before = closure(old.fileName)
  const pages = [...chunks.values()].filter(
    (one) => one.isDynamicEntry && /[\\/]src[\\/]pages[\\/]/.test(one.facadeModuleId ?? ''),
  )
  console.log(
    `   the present site: ${before.size} files ${kb(sum(before))} KB; its pages: ${pages
      .map((one) => `${one.name} ${kb(sum(closure(one.fileName, new Set(before)))).trim()}`)
      .join(', ')}`,
  )
  const names = ['Globe3DScene', 'Insights', 'idw.worker', 'OceanSphere']
  const missing = names.filter((one) => !output.some((file) => file.fileName.startsWith(`assets/${one}-`)))
  const entries = output.filter((file) => /^assets\/index-.*\.js$/.test(file.fileName)).length
  console.log(`   names that deploy.yml looks for: ${missing.length ? `MISSING ${missing}` : 'all'}, index-*.js: ${entries}`)
  // What every screen loads: which files (^ at once, o the present site too), and from which modules.
  for (const file of [...shared].sort((a, b) => sizes.get(b) - sizes.get(a)).slice(0, name === 'now' ? 60 : 8)) {
    const parts = Object.entries(chunks.get(file)?.modules ?? {})
      .map(([id, { renderedLength }]) => [short(id), renderedLength])
      .sort((a, b) => b[1] - a[1])
    const shown = parts.slice(0, name === 'now' ? 30 : 6).map(([id, size]) => `${id}=${size}`)
    const mark = early.has(file) ? '^' : before.has(file) ? 'o' : ' '
    console.log(`      ${mark} ${kb(sizes.get(file))} ${file.slice(7)} ${shown.join(' ')}`)
  }
}

for (const [name, way] of Object.entries(WAYS)) {
  try {
    await look(name, way())
  } catch (error) {
    console.log(`\n== ${name}: ${String(error?.stack ?? error).slice(0, 900)}`)
  }
}
