// Temporary: builds the site with several ways to group its chunks and prints what each screen
// would load. Runs in CI only, and goes before this branch is merged.
import { brotliCompressSync, constants } from 'node:zlib'
import { build } from 'vite'

const NEXT = /[\\/]src[\\/]next[\\/]/
const FIRST =
  /[\\/]src[\\/](next[\\/](routes|screens|main)|app[\\/]redirects|content[\\/]legacyRedirects|lib[\\/]config[\\/]dataSources)\.ts$/

const aware = (threshold, more = {}) => ({
  name: 'part',
  test: NEXT,
  minShareCount: 2,
  entriesAware: true,
  entriesAwareMergeThreshold: threshold,
  ...more,
})
const first = { name: 'first', test: FIRST, priority: 1, includeDependenciesRecursively: false }
const groupsOnly = (...groups) => ({ groups })

const WAYS = {
  now: undefined,
  'aware 0': groupsOnly(aware(0)),
  'aware 8k': groupsOnly(aware(8_000)),
  'aware 20k': groupsOnly(aware(20_000)),
  'aware 50k': groupsOnly(aware(50_000)),
  'first, 8k': groupsOnly(first, aware(8_000)),
  'first, 20k': groupsOnly(first, aware(20_000)),
  'first, 50k': groupsOnly(first, aware(50_000)),
  'first, 100k': groupsOnly(first, aware(100_000)),
  'first, 20k, no deps': groupsOnly(first, aware(20_000, { includeDependenciesRecursively: false })),
  'first, 50k, no deps': groupsOnly(first, aware(50_000, { includeDependenciesRecursively: false })),
}

const small = (text) =>
  brotliCompressSync(text, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }).length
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
  const by = (part) => [...chunks.values()].find((one) => one.facadeModuleId?.endsWith(part))
  const main = by('next.html') ?? by('src/next/main.ts')
  const start = by('src/next/start.tsx')
  const old = by('/index.html')

  console.log(`\n== ${name}: ${chunks.size} chunks`)
  const early = closure(main.fileName)
  console.log(`   before anything else is asked for: ${early.size} files ${kb(sum(early))} KB`)
  const screens = [...chunks.values()].filter(
    (one) => one.isDynamicEntry && NEXT.test(one.facadeModuleId ?? '') && one !== start,
  )
  const shared = closure(start.fileName, new Set(early))
  console.log(`   home ${shared.size} files ${kb(sum(shared))} KB`)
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
  return { chunks, sizes, closure, main, start }
}

for (const [name, way] of Object.entries(WAYS)) {
  try {
    const { chunks, sizes, closure, main, start } = await look(name, way)
    if (/^(now|first)/.test(name)) {
      const parts = [...chunks.values()].filter(
        (one) => !one.isEntry && !one.isDynamicEntry && one.moduleIds.some((id) => NEXT.test(id)),
      )
      const base = closure(start.fileName, closure(main.fileName))
      for (const one of parts.sort((a, b) => sizes.get(b.fileName) - sizes.get(a.fileName)).slice(0, 14)) {
        const ids = one.moduleIds.map((id) => id.replace(/^.*[\\/](src|node_modules)[\\/]/, '').replace(/\?.*$/, ''))
        console.log(
          `      ${base.has(one.fileName) ? '*' : ' '} ${kb(sizes.get(one.fileName))} ${one.name}: ${ids.slice(0, 24).join(' ')}${ids.length > 24 ? ` … ${ids.length}` : ''}`,
        )
      }
    }
  } catch (error) {
    console.log(`\n== ${name}: ${String(error?.message ?? error).slice(0, 600)}`)
  }
}
