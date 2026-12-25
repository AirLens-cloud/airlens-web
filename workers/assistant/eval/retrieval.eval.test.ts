// eval/retrieval.eval.test.ts — retrieval recall@3 against the LIVE
// Vectorize corpus (design §1 D-3).
//
// REWRITTEN, not ported — the retired chatbot worker measured recall
// against a Supabase `vector-search` Edge Function; this worker's RAG
// backend is Cloudflare Vectorize (rag.ts embedQuery/queryCorpus), a
// different retrieval surface entirely, queried here over Cloudflare's
// REST APIs (Workers AI ai/run for the bge-m3 embed, Vectorize v2
// indexes/query for the search) rather than the `env.AI`/`env.VECTORIZE`
// bindings — vitest.config.ts runs this suite in a plain Node environment,
// with no Workers runtime bindings available (same portability rationale as
// generate.ts's REST-based CHAT_MODEL calls).
//
// OPT-IN: skipped unless CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_WORKERS_AI_TOKEN
// are set — the same env pair eval/generate.ts's GENERATOR_ENABLED reads.
// The token needs BOTH the "Workers AI" (Read/Run) permission group used
// for generation AND "Vectorize" (Read) — the query endpoint below 401s
// without the latter even if generation already works with the same token.
// A missing env must SKIP loudly, never fake a pass:
//   CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_WORKERS_AI_TOKEN=... \
//   npx vitest run eval/retrieval.eval.test.ts
import { describe, it, expect } from 'vitest';
import wranglerToml from '../wrangler.toml?raw';
import { checkGate } from './gate';

declare const process: { env: Record<string, string | undefined> };

const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID;
const AI_TOKEN = process.env.CLOUDFLARE_WORKERS_AI_TOKEN;
const enabled = Boolean(ACCOUNT_ID && AI_TOKEN);

/** Reads `index_name = "..."` out of the `[[vectorize]]` block — same
 *  `?raw` + regex approach as generate.ts's parseWranglerVars, so the
 *  fixture never drifts from the binding wrangler.toml actually declares. */
function vectorizeIndexName(toml: string): string {
  const m = toml.match(/^index_name\s*=\s*"([^"]*)"/m);
  if (!m) throw new Error('wrangler.toml is missing [[vectorize]] index_name');
  return m[1];
}

interface RetrievalCase {
  q: string;
  /** The Vectorize ids of the texts that answer it, by the exact
   *  `${category}:${slug}` scheme of src/next/plain/corpus.ts (e.g.
   *  `methodology:aqi-conversion`, `faq:value-not-showing`). One of them is
   *  enough: the glossary and the Methods page often say the same, and it
   *  does not matter to the model from which of the two it has it. The test
   *  next to that file checks that there is still a text under each. */
  answers: string[];
}

// Reworded (not the words of the page itself) so this measures semantic
// retrieval, not an exact-string match.
const CASES: RetrievalCase[] = [
  { q: 'AQI 등급은 어떻게 계산하나요?', answers: ['methodology:aqi-conversion', 'faq:aqi-scale'] },
  {
    q: '예측 불확실성 구간(p10-p90)은 무엇을 의미하나요?',
    answers: ['methodology:uncertainty', 'glossary:p10-p90'],
  },
  {
    q: '위성 데이터로 대기질을 어떻게 추정하나요?',
    answers: ['methodology:nature-satellite-derived', 'glossary:satellite-derived'],
  },
  { q: 'DQSS 점수가 뭔가요?', answers: ['methodology:dqss', 'glossary:dqss'] },
  { q: '지금 이 값이 왜 안 보이는 거예요?', answers: ['faq:value-not-showing'] },
  { q: '내일 공기 예보는 누가 계산한 거예요?', answers: ['faq:forecast-source', 'faq:data-origin'] },
];

async function embedQuery(query: string): Promise<number[]> {
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/ai/run/@cf/baai/bge-m3`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${AI_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: [query] }),
    },
  );
  expect(res.ok, `bge-m3 embed HTTP ${res.status} for "${query}"`).toBe(true);
  const data = (await res.json()) as { result?: { data?: number[][] } };
  const vector = data.result?.data?.[0];
  expect(vector, `bge-m3 returned no embedding for "${query}"`).toBeDefined();
  return vector as number[];
}

interface VectorizeMatch {
  id: string;
  score: number;
}

async function queryTop3(vector: number[]): Promise<VectorizeMatch[]> {
  const indexName = vectorizeIndexName(wranglerToml);
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/vectorize/v2/indexes/${indexName}/query`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${AI_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ vector, topK: 3, returnMetadata: 'none' }),
    },
  );
  expect(res.ok, `Vectorize query HTTP ${res.status} — token needs the Vectorize Read permission group`).toBe(true);
  const data = (await res.json()) as { result?: { matches?: VectorizeMatch[] } };
  return data.result?.matches ?? [];
}

describe.skipIf(!enabled)('retrieval recall@3 (opt-in — live Vectorize corpus)', () => {
  it(`recall@3 over ${CASES.length} fixture questions meets the baseline gate`, async () => {
    // Arrange / Act
    let hits = 0;
    const misses: string[] = [];
    for (const { q, answers } of CASES) {
      const vector = await embedQuery(q);
      const top3 = await queryTop3(vector);
      const hit = top3.some((m) => answers.includes(m.id));
      if (hit) hits += 1;
      else misses.push(`${q} (expected ${answers.join(' or ')}, got [${top3.map((m) => m.id).join(', ')}])`);
    }
    const recall = hits / CASES.length;
    if (misses.length > 0) console.log(`[retrieval-eval] misses:\n  ${misses.join('\n  ')}`);

    // Assert — baseline gate (null baseline → report-only until first commit)
    checkGate('retrieval_recall_at_3', recall);
    expect(recall).toBeGreaterThan(0); // total-miss = corpus or endpoint broken
  }, 60_000);
});
