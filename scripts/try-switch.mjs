// Temporary: runs after the build, in CI only, and goes before this branch is merged. Serves the
// real build on Cloudflare's own runtime and asks it for addresses, then takes the change back and
// builds again, to see that the files are those of main.
// With BASE set it only asks that server.
import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

const run = (name, ...args) => execFileSync(name, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
const wrong = []
const ok = (what, is, seen = '') => {
  console.log(`${is ? '  ok  ' : '  NO  '} ${what}  ${seen}`)
  if (!is) wrong.push(what)
}
const tree = (folder, at = '') =>
  readdirSync(path.join(folder, at), { withFileTypes: true }).flatMap((one) => {
    const file = path.posix.join(at, one.name)
    const hash = () => createHash('sha256').update(readFileSync(path.join(folder, file))).digest('hex')
    return one.isDirectory() ? tree(folder, file) : [[file, hash()]]
  })
const isScript = (file) => /^assets\/.*\.js$/.test(file)

const PORT = '8798'
const BASE = process.env.BASE ?? `http://127.0.0.1:${PORT}`
const PAGE = process.env.BASE ? 'index.html' : 'dist/index.html'
const built = process.env.BASE ? null : new Map(tree('dist'))

if (built) {
  cpSync('dist', '/tmp/dist-switch', { recursive: true }) // the step after this one keeps it
  console.log('== the files of the build')
  const scripts = [...built.keys()].filter(isScript)
  ok('two start pages, and no next.html', built.has('index.html') && built.has('old.html') && !built.has('next.html'))
  const first = scripts.filter((file) => /^assets\/index-/.test(file))
  ok('one index-*.js, as deploy.yml wants', first.length === 1, first)
  for (const name of ['Globe3DScene', 'Insights', 'idw.worker', 'OceanSphere']) {
    ok(`a chunk ${name}, as deploy.yml wants`, scripts.some((file) => file.startsWith(`assets/${name}-`)))
  }
  for (const name of ['earth-land-mask.png', 'earth-bump.png', 'earth-night-2k.jpg']) {
    ok(`textures/${name}, as deploy.yml wants`, built.has(`textures/${name}`))
  }
  for (const page of ['index.html', 'old.html']) {
    const html = readFileSync(`dist/${page}`, 'utf8')
    const asks = [...html.matchAll(/(?:src|href)="\/((?!\/)[^"?#]+\.(?:js|css|svg|png|json|woff2|webp|jpg|ico))"/g)].map(([, file]) => file)
    const lacks = asks.filter((file) => !built.has(file))
    ok(`${page} asks for ${asks.length} files, and they are there`, asks.length > 3 && !lacks.length, lacks)
  }
}

let log = ''
let server
if (built) {
  server = spawn('npx', ['--yes', 'wrangler@4', 'pages', 'dev', 'dist', '--port', PORT, '--ip', '127.0.0.1', '--compatibility-date', '2026-09-01'], {
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' },
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  for (const pipe of [server.stdout, server.stderr]) pipe.on('data', (text) => (log += text))
}
const ask = (at, more = {}) => fetch(BASE + at, { redirect: 'manual', ...more })
const header = (answer, name) => answer.headers.get(name) ?? ''
try {
  for (let i = 0; ; i++) {
    try {
      await ask('/robots.txt')
      break
    } catch (error) {
      if (i > 240) throw new Error(`the server did not start: ${log.slice(-3000)}`, { cause: error })
      await new Promise((goOn) => setTimeout(goOn, 500))
    }
  }

  console.log('== addresses that lead on')
  const start = readFileSync(PAGE, 'utf8').match(/assets\/index-[^"]+\.js|src\/next\/main\.ts/)[0]
  const leads = {
    '/next': '/', '/next/': '/', '/next/today?city=seoul&lang=ko': '/today?city=seoul&lang=ko', '/next/blog/x': '/blog/x',
    '/ko': '/?lang=ko', '/ko/country/KR': '/country/KR?lang=ko', '/old': '/', '/old.html': '/old', '/index.html': '/',
    '/ko/insights?country=kr': '/insights?country=kr&lang=ko', '/ko/today?city=seoul': '/today?city=seoul&lang=ko',
    '//example.com': '/example.com', '/next//example.com/a': '/next/example.com/a', '/ko//example.com': '/ko/example.com',
    '//today': '/today', '/today//': '/today/', '/country//KR': '/country/KR',
    '/policy': '/insights', '/analytics?lang=ko': '/insights?lang=ko', '/insights?country=kr': '/country/KR',
    '/camera': '/today', '/weather': '/today?tab=conditions', '/data-sources': '/trust#sources', '/datasets': '/trust#api',
    '/research': '/methodology#papers', '/learn': '/methodology#reading', '/our-story': '/about', '/faq': '/about#faq',
    '/news': '/dispatch', '/legal': '/legal/privacy', '/privacy': '/legal/privacy', '/terms': '/legal/terms',
  }
  for (const [at, to] of Object.entries(leads)) {
    const answer = await ask(at)
    const where = header(answer, 'location').replace(BASE, '')
    ok(`${at} leads on`, [301, 302, 308].includes(answer.status) && where === to, `${answer.status} ${where}`)
  }

  console.log('== pages')
  const pages = [
    '/', '/today', '/today?city=seoul', '/globe', '/insights', '/country/KR', '/country/US?lang=ko', '/trust', '/methodology',
    '/glossary', '/blog', '/dispatch', '/about', '/legal/privacy', '/legal/model-card?lang=ko',
  ]
  const titles = new Map()
  for (const at of pages) {
    const answer = await ask(at)
    const text = await answer.text()
    const title = text.match(/<title[^>]*>([^<]*)/)?.[1]
    titles.set(at, title)
    const has = {
      start: text.includes(start),
      heading: /<h1/.test(text),
      listed: /name="robots" content="index, follow/.test(text),
      policy: !!header(answer, 'content-security-policy') || !built,
    }
    ok(`${at} is a page of its own`, answer.status === 200 && Object.values(has).every(Boolean), `${answer.status} “${title}” ${JSON.stringify(has)}`)
  }
  // The glossary is a part of the methods, and the news of the stories.
  ok('their titles differ', new Set(titles.values()).size === pages.length - 2, new Set(titles.values()).size)
  for (const at of ['/nowhere', '/country/XX', '/legal/nothing', '/air/', '/none.js', '/example.com']) {
    const answer = await ask(at)
    const text = await answer.text()
    const head = await ask(at, { method: 'HEAD' })
    const hidden = /name="robots" content="noindex/.test(text) && text.includes(start)
    ok(`${at} is not there`, answer.status === 404 && head.status === 404 && hidden, `${answer.status}, HEAD ${head.status}`)
  }

  console.log('== files')
  for (const at of ['/assets/none.js', '/data/none.json']) {
    const answer = await ask(at)
    const page = (await answer.text()).includes(start)
    ok(`${at} is not there, and is no page`, answer.status === 404 && !page, `${answer.status} ${header(answer, 'content-type')} ${header(answer, 'cache-control')}`)
  }
  const files = {
    '/robots.txt': 'text/plain', '/ads.txt': 'text/plain', '/llms.txt': 'text/plain', '/manifest.json': 'application/json', '/favicon.svg': 'image/svg',
    '/og-image.png': 'image/png', '/icon-512.png': 'image/png', '/apple-touch-icon.png': 'image/png', '/sitemap.xml': 'application/xml', '/edge-geo': 'application/json',
    ...(built && {
      [`/${start}`]: 'javascript', '/textures/earth-bump.png': 'image/png', '/data/pm25-latest.v1.ndjson': '',
      '/data/predictions/cams_forecast.json': 'application/json', '/fonts/wanted-sans/WantedSansVariable.css': 'text/css',
    }),
  }
  for (const [file, kind] of Object.entries(files)) {
    const answer = await ask(file)
    const text = await answer.text()
    const is = answer.status === 200 && header(answer, 'content-type').includes(kind) && !text.includes('<!doctype html')
    ok(`${file} is a file`, is, `${answer.status} ${header(answer, 'content-type')} ${header(answer, 'cache-control')} ${text.length}`)
  }

  console.log('== every page that the sitemap names')
  const map = await (await ask('/sitemap.xml')).text()
  const places = [...map.matchAll(/<loc>https:\/\/airlens\.cloud([^<]*)<\/loc>/g)].map(([, at]) => at.replace(/&amp;/g, '&') || '/')
  const bad = []
  for (let i = 0; i < places.length; i += 8) {
    await Promise.all(
      places.slice(i, i + 8).map(async (at) => {
        const answer = await ask(at)
        const text = await answer.text()
        const own = text.match(/rel="canonical" href="https:\/\/airlens\.cloud([^"]*)"/)?.[1].replace(/&amp;/g, '&')
        if (answer.status !== 200 || (own || '/') !== at) bad.push([at, answer.status, own])
      }),
    )
  }
  ok(`all ${places.length} are there and name themselves`, places.length > 370 && !bad.length, JSON.stringify(bad.slice(0, 5)))
  const errors = log.split('\n').filter((line) => /error|exceeded/i.test(line))
  console.log(`  lines with an error in the log of the server: ${errors.length}`, errors.slice(0, 5))
} finally {
  if (server) process.kill(-server.pid, 'SIGTERM')
}

if (built) {
  console.log('== and the way back')
  const MAIN = 'origin/main'
  const here = run('git', 'rev-parse', 'HEAD').trim()
  const buildAgain = () => {
    run('npx', 'vite', 'build', '--logLevel', 'error')
    return new Map(tree('dist'))
  }
  run('git', 'checkout', '-q', '-f', '--detach', MAIN)
  const before = buildAgain()
  const kept = [...before.keys()].filter(isScript)
  const lost = kept.filter((file) => !built.has(file))
  console.log(`  of the ${kept.length} scripts of main ${kept.length - lost.length} keep their name after the switch; gone:`, lost)
  // As GitHub merges it and takes it back: one commit, and its opposite.
  const me = ['-c', 'user.name=trial', '-c', 'user.email=trial@example.com']
  run('git', 'merge', '-q', '--squash', here)
  run('git', ...me, 'commit', '-q', '-m', 'switch')
  run('git', ...me, 'revert', '--no-edit', 'HEAD')
  ok('taken back, the sources are those of main', run('git', 'diff', '--stat', MAIN) === '')
  const after = buildAgain()
  const differ = [...new Set([...before.keys(), ...after.keys()])].filter((file) => before.get(file) !== after.get(file))
  ok(`taken back, all ${before.size} files of the build are those of main`, !differ.length, differ.slice(0, 10))
}

console.log(wrong.length ? `\n${wrong.length} WRONG: ${wrong.join(' | ')}` : '\nall as it should be')
process.exit(wrong.length ? 1 : 0)
