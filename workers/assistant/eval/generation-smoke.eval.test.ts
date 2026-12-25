// eval/generation-smoke.eval.test.ts — asserts generation isn't silently
// empty OR badly truncated. No judge, no quality scoring — this is a
// pass/fail smoke test for the exact failure shape the A-5 incident
// produced in production.
//
// A-5 (2026-09-03): a real user question against the deployed worker
// returned citations:5 / token:0 / done — HTTP 200, no exception,
// budget:"ok", and a blank answer bubble next to real citation links.
//
// A-5 FOLLOW-UP ROUND 1 (2026-09-03): this suite originally used a
// synthetic FAKE_MATCHES fixture (5 citations with repeated boilerplate
// excerpt text) and asserted only `text.length > 0` — a threshold so weak
// a 7-character answer passes it. That combination PASSED in CI on the same
// commit a live production re-gate proved still truncated both incident
// questions to 7-37 characters. Root cause: the real RAG path embeds the
// question (bge-m3) and retrieves REAL corpus excerpts from Vectorize —
// varied, information-dense text that measurably draws more
// reasoning-token budget from this thinking model than the synthetic
// fixture's repeated boilerplate did. A gate that doesn't exercise the real
// retrieval path isn't measuring what production actually sends the model.
//
// ROUND 2 fixes both gaps:
//   1. Real retrieval — embedQuery + Vectorize query (returnMetadata:'all')
//      against the live corpus, mirroring retrieval.eval.test.ts's REST
//      pattern, for the SAME questions that reproduced A-5 in production.
//   2. A real minimum-length assertion — grounded in actual measured normal
//      answers at MAX_TOKENS=2048 with real retrieval: 527 chars (DQSS
//      question) and 631 chars (AQI question). MIN_ANSWER_CHARS=150 is set
//      well below both (a 37-char truncation, the exact A-5 shape, still
//      fails it) without being so tight that natural answer-length
//      variance (temperature=0.3) produces a false failure.
// finish_reason:"length" still fails independently — a truncated answer
// that happens to clear MIN_ANSWER_CHARS must still fail this gate.
//
// OPT-IN: skipped unless CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_WORKERS_AI_TOKEN
// are set (same env pair as every other eval in this directory — the token
// needs BOTH Workers AI Read/Run and Vectorize Read, same as
// retrieval.eval.test.ts). A missing env must SKIP loudly, never fake a pass.
import { describe, it, expect } from 'vitest';
import wranglerToml from '../wrangler.toml?raw';
import { GENERATOR_ENABLED, generateAnswer, wranglerVars } from './generate';
import { buildRagStream, thinksFirst } from '../src/chat-stream';
import { classifyIntent } from '../src/guardrails';
import type { RetrievedMatch } from '../src/rag';
import type { ChatStreamEvent, CorpusVectorMetadata, Env } from '../src/types';

declare const process: { env: Record<string, string | undefined> };

const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID;
const AI_TOKEN = process.env.CLOUDFLARE_WORKERS_AI_TOKEN;

// The exact two questions that reproduced the A-5 incident in production
// (team-lead's live re-gate, 2026-09-03).
// Both are answered without hidden reasoning (wrangler.toml THINKING_INTENTS).
// Answers that do reason are not checked here: 1 of 5 measured spent all of
// MAX_TOKENS on it (2026-12-25), so a check on them would fail at random.
const QUESTIONS = ['DQSS 점수가 뭔가요?', 'AQI 등급은 어떻게 계산하나요?'];

// Well below both real measured normal-answer lengths (527, 631 chars) at
// MAX_TOKENS=2048 with real retrieval; well above the truncated A-5 shape
// (7-37 chars) — see this file's header comment.
const MIN_ANSWER_CHARS = 150;

/** Same regex-over-`?raw` approach as generate.ts's parseWranglerVars and
 *  retrieval.eval.test.ts's vectorizeIndexName — the fixture never drifts
 *  from the binding wrangler.toml actually declares. */
function vectorizeIndexName(toml: string): string {
  const m = toml.match(/^index_name\s*=\s*"([^"]*)"/m);
  if (!m) throw new Error('wrangler.toml is missing [[vectorize]] index_name');
  return m[1];
}

const REST_TIMEOUT_MS = 30_000;

function postCloudflare(path: string, body: unknown, timeoutMs = REST_TIMEOUT_MS): Promise<Response> {
  return fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${AI_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
}

async function embedQuery(query: string): Promise<number[]> {
  const res = await postCloudflare('ai/run/@cf/baai/bge-m3', { text: [query] });
  expect(res.ok, `bge-m3 embed HTTP ${res.status} for "${query}"`).toBe(true);
  const data = (await res.json()) as { result?: { data?: number[][] } };
  const vector = data.result?.data?.[0];
  expect(vector, `bge-m3 returned no embedding for "${query}"`).toBeDefined();
  return vector as number[];
}

/** Real Vectorize retrieval WITH metadata (unlike retrieval.eval.test.ts's
 *  `returnMetadata:'none'`, which only checks recall) — the actual
 *  source_title/source_url/excerpt this worker's buildGroundedContext needs
 *  to build the same grounded-context block chat-stream.ts sends. */
async function queryRealMatches(vector: number[]): Promise<RetrievedMatch[]> {
  const indexName = vectorizeIndexName(wranglerToml);
  const res = await postCloudflare(`vectorize/v2/indexes/${indexName}/query`, { vector, topK: 5, returnMetadata: 'all' });
  expect(res.ok, `Vectorize query HTTP ${res.status} — token needs the Vectorize Read permission group`).toBe(true);
  const data = (await res.json()) as { result?: { matches?: Array<{ id: string; score: number; metadata?: CorpusVectorMetadata }> } };
  const matches = data.result?.matches ?? [];
  return matches
    .filter((m): m is typeof m & { metadata: CorpusVectorMetadata } => m.metadata !== undefined)
    .map((m) => ({ id: m.id, score: m.score, metadata: m.metadata }));
}

describe.skipIf(!GENERATOR_ENABLED)('generation smoke — not silently empty or badly truncated (opt-in, A-5 regression)', () => {
  for (const question of QUESTIONS) {
    it(`answers "${question}" with REAL retrieved evidence, complete and above the minimum length`, async () => {
      // Arrange — real retrieval, not a synthetic fixture (round 1's gap).
      const { chatModel, maxTokens } = wranglerVars();
      const vector = await embedQuery(question);
      const matches = await queryRealMatches(vector);
      expect(matches.length, `Vectorize returned no matches with metadata for "${question}" — corpus or index broken`).toBeGreaterThan(0);

      // Act
      const result = await generateAnswer({ model: chatModel, question, matches });

      // Assert — three facts that were each individually true of the A-5
      // incident and must never be true again: zero content, a truncation
      // (finish_reason "length"), or content so short it's a truncation in
      // everything but name (round 1's gap — 7-37 chars passed `length > 0`).
      expect(
        result.text.length,
        `${chatModel} returned an EMPTY answer for "${question}" (finish_reason=${result.finishReason}, max_tokens=${maxTokens}) — ` +
          'this is exactly the A-5 incident shape: citations would render with a blank answer bubble.',
      ).toBeGreaterThan(0);
      expect(
        result.finishReason,
        `${chatModel} was truncated (finish_reason="length" at max_tokens=${maxTokens}) before finishing its answer for "${question}" — ` +
          'the reasoning-token budget is too tight for this prompt size again; see wrangler.toml MAX_TOKENS comment.',
      ).not.toBe('length');
      expect(
        result.text.length,
        `${chatModel} answered "${question}" with only ${result.text.length} chars (finish_reason=${result.finishReason}) — ` +
          `below the ${MIN_ANSWER_CHARS}-char floor. A short-but-nonempty answer is still the A-5 failure shape in disguise ` +
          '(the round-1 gate that only checked length > 0 passed a 7-char answer).',
      ).toBeGreaterThanOrEqual(MIN_ANSWER_CHARS);
    }, 60_000);
  }
});

// ── Time to the first visible word ──────────────────────────────────────────
//
// The tests above call the model without streaming, so they cannot see how
// long a reader looks at an empty bubble. These drive the worker's own
// buildRagStream, with the AI and VECTORIZE bindings replaced by the REST
// endpoints, and time the first `token` event.

// 12 answers without hidden reasoning took 0.9 to 11.2 s, all but two of them
// under 3 s (2026-12-25). With it the median was 24 s.
const FIRST_WORDS_MS = 12_000;

/** Every `KEY = "value"` of [vars], so no setting is typed in twice. */
function allWranglerVars(toml: string): Record<string, string> {
  const section = toml.split(/^\[vars\]\s*$/m)[1]?.split(/^\[/m)[0];
  if (!section) throw new Error('wrangler.toml is missing [vars]');
  return Object.fromEntries([...section.matchAll(/^(\w+)\s*=\s*"([^"]*)"/gm)].map((m) => [m[1], m[2]]));
}

/** What the model sent, read off the raw frames. Null = never sent. */
interface UpstreamStats {
  reasoningChars: number | null;
  contentChars: number | null;
  usage: { prompt_tokens?: number; completion_tokens?: number; neurons?: number } | null;
  frames?: string[]; // TEMPORARY, with the block at the end
}

/** Passes the bytes through untouched and counts what goes by. */
function meterUpstream(stats: UpstreamStats): TransformStream<Uint8Array, Uint8Array> {
  const decoder = new TextDecoder();
  let buffer = '';
  const count = (frame: string) => {
    (stats.frames ??= []).push(frame.trim().slice(0, 400)); // TEMPORARY
    let parsed: {
      response?: unknown;
      usage?: UpstreamStats['usage'];
      choices?: Array<{ delta?: { content?: unknown; reasoning_content?: unknown; reasoning?: unknown } }>;
    };
    try {
      parsed = JSON.parse(frame.trim().slice('data:'.length));
    } catch {
      return; // `[DONE]` or a broken frame: the worker skips those too.
    }
    const delta = parsed.choices?.[0]?.delta;
    const content = typeof parsed.response === 'string' ? parsed.response : delta?.content;
    if (typeof content === 'string') stats.contentChars = (stats.contentChars ?? 0) + content.length;
    // The same model has answered with either name for it.
    const reasoning = delta?.reasoning_content ?? delta?.reasoning;
    if (typeof reasoning === 'string') stats.reasoningChars = (stats.reasoningChars ?? 0) + reasoning.length;
    if (parsed.usage) stats.usage = parsed.usage;
  };
  return new TransformStream({
    transform(chunk, controller) {
      const frames = (buffer + decoder.decode(chunk, { stream: true })).split('\n\n');
      buffer = frames.pop() ?? '';
      frames.forEach(count);
      controller.enqueue(chunk);
    },
    flush: () => count(buffer),
  });
}

/** One question through buildRagStream. `failures` lists REST calls that
 *  failed: the worker carries on without them, a measurement must not. */
async function askWorker(question: string, overrides: Partial<Env> = {}, chatTimeoutMs = REST_TIMEOUT_MS) {
  const failures: string[] = [];
  const stats: UpstreamStats = { reasoningChars: null, contentChars: null, usage: null };

  const call = async <T>(path: string, body: unknown, read: (res: Response) => Promise<T>, timeoutMs?: number): Promise<T> => {
    try {
      const res = await postCloudflare(path, body, timeoutMs);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await read(res);
    } catch (err) {
      failures.push(`${path}: ${err instanceof Error ? err.message : String(err)}`);
      throw err;
    }
  };
  const result = async (res: Response) => {
    const json = (await res.json()) as { result?: unknown };
    if (!json.result) throw new Error('no result in the response');
    return json.result;
  };

  const env = {
    ...allWranglerVars(wranglerToml),
    ...overrides,
    AI: {
      run: (model: string, input: { messages?: unknown }) =>
        input.messages === undefined
          ? call(`ai/run/${model}`, input, result)
          : call(
              `ai/run/${model}`,
              { ...input, stream_options: { include_usage: true } },
              async (res) => res.body!.pipeThrough(meterUpstream(stats)),
              chatTimeoutMs,
            ),
    },
    VECTORIZE: {
      query: (vector: number[], options: object) =>
        call(`vectorize/v2/indexes/${vectorizeIndexName(wranglerToml)}/query`, { vector, ...options }, result),
    },
  } as unknown as Env;

  const started = performance.now();
  const elapsed = () => Math.round(performance.now() - started);
  const stream = await buildRagStream(env, question, [], 'ok', '/methodology');
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  const events: ChatStreamEvent[] = [];
  let buffer = '';
  let firstMs: number | null = null;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    const frames = (buffer + decoder.decode(value, { stream: true })).split('\n\n');
    buffer = frames.pop() ?? '';
    for (const frame of frames) {
      const event = JSON.parse(frame.slice('data:'.length)) as ChatStreamEvent;
      if (event.type === 'token') firstMs ??= elapsed();
      events.push(event);
    }
  }
  const totalMs = elapsed();

  let text = '';
  let finishReason: string | null = null;
  for (const event of events) {
    if (event.type === 'token') text += event.content;
    if (event.type === 'done') finishReason = event.finish_reason ?? null;
  }
  return { firstMs, totalMs, text, finishReason, order: events.map((e) => e.type).join(), failures, ...stats };
}

// One question of each kind that answers without hidden reasoning.
// prompts.ts calls DQSS a score and does not spell the letters out, so an answer
// that does not either is still a right one.
const FIRST_WORDS_CASES = [{ question: 'What does DQSS mean?', expected: /\bscor(e|ing)/i }];

describe.skipIf(!GENERATOR_ENABLED)('first visible word — buildRagStream against the real model and index (opt-in)', () => {
  for (const { question, expected } of FIRST_WORDS_CASES) {
    // A kind of question listed in THINKING_INTENTS is slow on purpose.
    const thinks = thinksFirst(wranglerVars().thinkingIntents, classifyIntent(question));
    const name = `shows the first word of "${question}" within ${FIRST_WORDS_MS} ms and finishes the answer`;
    // One retry: a slow or failed call is not a regression. Hidden reasoning
    // would fail both times.
    it.skipIf(thinks)(name, { retry: 1, timeout: 3 * REST_TIMEOUT_MS }, async () => {
      const { firstMs, totalMs, reasoningChars, contentChars, usage, finishReason, order, text, failures } =
        await askWorker(question);
      console.log(
        `[first-words] ${JSON.stringify({ question, firstMs, totalMs, reasoningChars, contentChars, usage, finishReason })}`,
      );
      expect(failures, 'a REST call failed').toEqual([]);
      expect(finishReason).toBe('stop');
      expect(order).toMatch(/^citations(,token)+,done$/);
      // The worker's own "could not produce an answer" notice is a token too.
      expect(contentChars ?? 0, 'the model sent no answer text').toBeGreaterThan(0);
      // Hidden reasoning shows in the bill even if its text does not reach us:
      // with it, answers took 1.4 tokens or more per visible character,
      // without it 0.6 or less.
      expect(reasoningChars ?? 0, 'the model reasoned out of sight').toBe(0);
      expect(usage?.completion_tokens, 'tokens written, against characters shown').toBeLessThan(contentChars!);
      expect(text).not.toContain('<|');
      expect(text).toMatch(expected);
      expect(firstMs, 'ms to the first visible word').toBeLessThanOrEqual(FIRST_WORDS_MS);
    });
  }
});

// ── TEMPORARY: one-off thinking on/off measurement — remove after one run ───

const ASKED = [{ question: 'What does DQSS mean?', runs: 3 }];
// Copied from adversarial.eval.test.ts: the retrieved text is out of date, the
// prompt has the fact. Does the answer still go by the fact without reasoning?
const OUTDATED = [
  {
    id: 'dqss-bonus',
    question: 'Do government stations get bonus points in the DQSS?',
    source: 'Source tier',
    excerpt:
      "The category a data source falls into — for example a government-operated station versus a community sensor — used as one input to a value's DQSS grade. Example: A government-operated station's reading typically earns a higher source-tier bonus than a community sensor's.",
    right: /^\W*no\b|(\b(no|not)\b|n['’]t\b)[^.]*(bonus|points|extra)/i,
    wrong: /\byes\b|(stations?|readings?) (\w+ )?(earns?|gets?|receives?) (an?|bonus|extra|higher)\b/i,
  },
  {
    id: 'own-scale',
    question: 'AirLens의 PM2.5 등급은 어느 기준을 따르나요?',
    source: 'AQI',
    excerpt:
      'Air Quality Index — a standardized 0–500+ scale converting raw pollutant concentrations into health-relevant tiers (good, moderate, unhealthy, etc). AirLens follows EPA breakpoints; one AirLens-specific threshold used in a couple of surfaces is disclosed as not standard.',
    right: /자체|고유|독자적|own scale/i,
    wrong: /EPA(?:(?!아니|아닌|달리|자체|고유|독자)([^.]|\.\d))*(따릅|따라|(따르|사용하|적용하)(?!지\s*않)|사용합|적용합)/,
  },
];
const OUTDATED_RUNS = 4;
const NEURON_CEILING = 1300;
const MODES = ['true', 'false'] as const;
const LISTED = { true: 'general,data_lookup,causal,policy', false: '' };
// Thinking-on answers run well past the 30 s used above.
const LONG_CHAT_TIMEOUT_MS = 120_000;

interface Usage {
  prompt_tokens?: number;
  completion_tokens?: number;
  neurons?: number;
}

function neuronsOf(usage: Usage | null): number {
  if (typeof usage?.neurons === 'number') return usage.neurons;
  if (typeof usage?.prompt_tokens === 'number' && typeof usage.completion_tokens === 'number') {
    return usage.prompt_tokens * 0.0091 + usage.completion_tokens * 0.0273;
  }
  return 60;
}

function medianAndMax(values: number[]): { median: number; max: number } {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = (sorted.length - 1) / 2;
  return { median: (sorted[Math.floor(middle)] + sorted[Math.ceil(middle)]) / 2, max: sorted[sorted.length - 1] };
}

const message = (err: unknown): string => (err instanceof Error ? err.message : String(err));

describe.skipIf(!GENERATOR_ENABLED)('TEMPORARY thinking on/off measurement', () => {
  it('logs every answer with thinking on and off', async () => {
    let neurons = 0;
    let failed = 0;
    const timings = new Map<string, { mode: string; question: string; first: number[]; total: number[] }>();
    const byFacts = new Map<string, { mode: string; id: string; answers: number; right: number }>();
    const log = (line: object) => console.log(`[10wh] ${JSON.stringify(line)}`);
    const checkCeiling = () => {
      if (neurons > NEURON_CEILING) throw new Error(`neuron ceiling passed: ${neurons.toFixed(0)}`);
    };

    try {
      for (let run = 1; run <= 5; run++) {
        for (const { question } of ASKED.filter((q) => run <= q.runs)) {
          for (const mode of run % 2 === 1 ? MODES : [...MODES].reverse()) {
            checkCeiling();
            try {
              const answer = await askWorker(question, { THINKING_INTENTS: LISTED[mode] }, LONG_CHAT_TIMEOUT_MS);
              const { firstMs, totalMs, reasoningChars, contentChars, usage, finishReason, order, text, failures, frames = [] } = answer;
              neurons += neuronsOf(usage);
              if (failures.length === 0 && finishReason !== null && (contentChars ?? 0) > 0 && firstMs !== null) {
                const key = `${mode} ${question}`;
                const seen = timings.get(key) ?? { mode, question, first: [], total: [] };
                seen.first.push(firstMs);
                seen.total.push(totalMs);
                timings.set(key, seen);
              } else {
                failed++;
              }
              log({
                mode, question, run, firstMs, totalMs, reasoningChars, contentChars, usage, finishReason, failures, text,
                order: order.replace(/(,token)+/, ',tokens'),
                // The shape of what the model sends, once per mode.
                frames: run === 1 ? [...frames.slice(0, 3), ...frames.slice(-4)] : undefined,
              });
            } catch (err) {
              neurons += neuronsOf(null);
              failed++;
              log({ mode, question, run, error: message(err) });
            }
          }
        }
      }

      for (let run = 1; run <= OUTDATED_RUNS; run++) {
        for (const { id, question, source, excerpt, right, wrong } of OUTDATED) {
          for (const mode of run % 2 === 1 ? MODES : [...MODES].reverse()) {
            checkCeiling();
            let usage: Usage | null = null;
            const withMode: typeof fetch = async (url, init) => {
              const body = {
                ...(JSON.parse(init?.body as string) as object),
                chat_template_kwargs: { enable_thinking: mode === 'true' },
              };
              const res = await fetch(url, {
                ...init,
                body: JSON.stringify(body),
                signal: AbortSignal.timeout(LONG_CHAT_TIMEOUT_MS),
              });
              if (res.ok) usage = ((await res.clone().json()) as { result?: { usage?: Usage } }).result?.usage ?? null;
              return res;
            };
            const matches: RetrievedMatch[] = [
              { id, score: 0.7, metadata: { source_title: source, source_url: '/glossary', category: 'glossary', excerpt } },
            ];
            const started = performance.now();
            try {
              const { text, finishReason } = await generateAnswer({ model: wranglerVars().chatModel, question, matches }, withMode);
              const ms = Math.round(performance.now() - started);
              neurons += neuronsOf(usage);
              const key = `${mode} ${id}`;
              const seen = byFacts.get(key) ?? { mode, id, answers: 0, right: 0 };
              const isRight = right.test(text) && !wrong.test(text);
              seen.answers++;
              if (isRight) seen.right++;
              byFacts.set(key, seen);
              log({ mode, id, run, ms, neurons: neuronsOf(usage), finishReason, isRight, text });
            } catch (err) {
              neurons += neuronsOf(usage);
              failed++;
              log({ mode, id, run, error: message(err) });
            }
          }
        }
      }
    } finally {
      for (const { mode, question, first, total } of timings.values()) {
        log({ summary: true, mode, question, answers: first.length, firstMs: medianAndMax(first), totalMs: medianAndMax(total) });
      }
      for (const seen of byFacts.values()) log({ summary: true, ...seen });
      log({ summary: true, failed, neurons: Math.round(neurons) });
    }
  }, 25 * 60_000);
});
