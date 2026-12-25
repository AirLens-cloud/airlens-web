#!/usr/bin/env node
/**
 * build-corpus.mjs — sends what the assistant reads to its worker: POST /api/admin/reindex embeds
 * each text with bge-m3 and puts it into Vectorize (workers/assistant/src/rag.ts reindexChunks).
 *
 * The texts are made of the files that the pages themselves are made of (src/next/plain/corpus.ts,
 * which has the tests), so the two cannot say different things. Run this again whenever those
 * change. An id stays with its text, so a run writes over what the last one wrote. What is gone
 * from the pages has to be deleted by its id (workers/assistant/README.md, "Removed entries").
 *
 * Usage:
 *   ADMIN_REINDEX_SECRET=... npm run build-corpus -- [worker-url]
 *   # worker-url defaults to http://localhost:8787 (wrangler dev)
 *
 * NOT run by CI: an operator runs it against the deployed worker.
 */
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'

/** Vectorize upsert batches — matches EMBED_BATCH_LIMIT in workers/assistant/
 *  src/rag.ts (bge-m3's 100-item-per-call ceiling). The worker itself loops
 *  in batches of this size too, so this script's batching is a second,
 *  outer safety margin on HTTP body size, not the only batching layer. */
const POST_BATCH_SIZE = 80

/** Vite loads it, as it does for the pages: Node alone would want the endings of all file names. */
async function buildChunks() {
  const file = fileURLToPath(new URL('../src/next/plain/corpus.ts', import.meta.url))
  const { module } = await runnerImport(file, { configFile: false, logLevel: 'error' })
  return module.corpus()
}

function batches(items, size) {
  const out = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

async function main() {
  const secret = process.env.ADMIN_REINDEX_SECRET
  if (!secret) {
    console.error('ADMIN_REINDEX_SECRET is not set — refusing to run (the reindex endpoint fails closed without it anyway).')
    process.exitCode = 1
    return
  }
  const workerUrl = (process.argv[2] ?? 'http://localhost:8787').replace(/\/$/, '')

  const chunks = await buildChunks()
  if (chunks.length === 0) {
    // "Done — 0 chunks indexed" would look like a clean run.
    console.error('Built 0 chunks — src/next/plain/corpus.ts gave none. Refusing to run (nothing to index).')
    process.exitCode = 1
    return
  }
  const byCategory = chunks.reduce((acc, c) => ({ ...acc, [c.category]: (acc[c.category] ?? 0) + 1 }), {})
  console.log(`Built ${chunks.length} chunks:`, byCategory)

  let totalIndexed = 0
  for (const batch of batches(chunks, POST_BATCH_SIZE)) {
    let res
    try {
      res = await fetch(`${workerUrl}/api/admin/reindex`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-admin-secret': secret },
        body: JSON.stringify({ chunks: batch }),
      })
    } catch (err) {
      console.error(`Could not reach ${workerUrl}/api/admin/reindex — is the worker deployed / running? (${err.message})`)
      process.exitCode = 1
      return
    }
    if (!res.ok) {
      console.error(`Reindex batch failed: ${res.status} ${await res.text()}`)
      process.exitCode = 1
      return
    }
    const body = await res.json()
    totalIndexed += body.indexed
    console.log(`  batch of ${batch.length} → indexed ${body.indexed} (worker reports ${body.batches} internal batch(es))`)
  }

  console.log(`Done — ${totalIndexed} chunks indexed at ${workerUrl}.`)
}

main().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
