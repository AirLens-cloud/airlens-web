/**
 * Runtime bindings + wire shapes for the Field Assistant worker.
 *
 * No Supabase, no auth JWT — this worker is keyless/anonymous by design
 * (Field Assistant v2 design §1 D-2). `SESSION_HMAC_SECRET`, `TURNSTILE_SECRET`
 * and `ADMIN_REINDEX_SECRET` are Workers secrets (`wrangler secret put`),
 * never declared in wrangler.toml — see the comment block at the bottom of
 * that file for what each one does and its dev-bypass behavior.
 */

export interface Env {
  /** Rate-limit / daily-quota / global-budget counter store. Optional — all
   *  three guards fail OPEN when this binding is absent (dev/test, or before
   *  an operator provisions the KV namespace). */
  CHAT_QUOTA?: KVNamespace;

  /** Cloudflare native Rate Limiting binding (wrangler.toml [[ratelimits]]) —
   *  guards session issuance and reindex auth. Unlike the KV counters in
   *  quota.ts this one is ATOMIC, which is why the two endpoints that must
   *  not be farmable (mint-a-session, guess-the-admin-secret) sit behind it
   *  rather than behind a read-then-write KV counter. Its `period` can only
   *  be 10 or 60 seconds and counting is per Cloudflare location, so it
   *  cannot express a daily cap — that stays in quota.ts, keyed by the
   *  per-caller identifier from session.ts resolveIdentifier.
   *  Optional: absent (dev/test, or before the binding is provisioned) means
   *  the check is skipped, same fail-open convention as CHAT_QUOTA. */
  SESSION_RATE_LIMIT?: RateLimit;

  /** Buffer bucket for chat-turn records (persist.ts). Optional and OFF by
   *  default: an absent binding, or CHATLOG_ENABLED !== 'true', means nothing
   *  is written at all. R2 rather than KV deliberately — KV's free limits are
   *  ACCOUNT-wide, quota.ts already spends ~60% of the daily write allowance
   *  on its three counters per turn, and quota.ts fails OPEN, so a KV write
   *  ceiling breached by logging would silently disable the budget guard
   *  instead of just losing a log line. */
  CHATLOG?: R2Bucket;

  /** Workers AI binding — bge-m3 embeddings (RAG query + reindex) and the
   *  gemma chat model (design §1 D-4). Always remote, even in `wrangler dev`. */
  AI: Ai;

  /** Corpus vector store (design §1 D-3) — content/*.ts chunks, indexed via
   *  POST /api/admin/reindex. Optional so the worker still boots (RAG
   *  degrades to "no evidence found" rather than crashing) before an
   *  operator has run `wrangler vectorize create`. */
  VECTORIZE?: VectorizeIndex;

  SESSION_HMAC_SECRET?: string;
  TURNSTILE_SECRET?: string;
  /** Shared secret for POST /api/admin/reindex. Absent = endpoint refuses
   *  every request (fail CLOSED — unlike the user-facing guards, an
   *  unauthenticated reindex is a corpus-poisoning vector, not an
   *  availability tradeoff). */
  ADMIN_REINDEX_SECRET?: string;

  SESSION_TTL_SECONDS: string;
  RATE_LIMIT_PER_MINUTE: string;
  DAILY_MESSAGE_LIMIT: string;
  DAILY_REQUEST_BUDGET: string;
  REQUEST_COST_ESTIMATE: string;
  MAX_MESSAGE_LENGTH: string;
  MAX_HISTORY_TURNS: string;
  /** Comma-separated CORS allowlist. No "*" — this worker issues session
   *  tokens and accepts chat input, unlike the keyless public-api worker. */
  ALLOWED_ORIGINS: string;

  /** Workers AI catalog ids — see wrangler.toml for the "why this model"
   *  rationale (design §1 D-4). Vars, not hardcoded, so a model swap after
   *  the model-ab eval (C4) is a config change, not a code change. */
  CHAT_MODEL: string;
  EMBEDDING_MODEL: string;
  MAX_TOKENS: string;
  TEMPERATURE: string;
  /** Question kinds (guardrails.ts classifyIntent) for which CHAT_MODEL writes
   *  hidden reasoning before it answers, comma-separated. Absent or empty means
   *  none. */
  THINKING_INTENTS?: string;
  /** 'low' | 'medium' | 'high' — CHAT_MODEL is a reasoning-capable model
   *  whose thinking tokens draw from the SAME MAX_TOKENS budget as the
   *  visible answer. `reasoning_effort` is no longer in the published input
   *  schema of gemma-4-26b-a4b-it (read 2026-12-25); it is still sent so that
   *  nothing else changes for questions in THINKING_INTENTS. Left unset in
   *  production, some questions spent the entire 512-token budget on
   *  reasoning and streamed zero `token` events — citations only, an empty
   *  answer bubble, no error anywhere (A-5 incident, chat-stream.ts
   *  buildRagStream). 'low' leaves
   *  more of the fixed budget for the actual answer. */
  REASONING_EFFORT: string;
  /** Vectorize topK per query (design §1 D-3, ported RAG_TOP_K=5 default). */
  RAG_TOP_K: string;

  /** Chat-turn logging master switch. Anything other than the exact string
   *  'true' means OFF. Kept as a var (not merely "is CHATLOG bound?") so the
   *  binding can be deployed and verified BEFORE any conversation is stored —
   *  /legal/privacy has to describe the storage before the storage happens. */
  CHATLOG_ENABLED?: string;
  /** Self-imposed ceiling on stored turns per UTC hour (persist.ts). A
   *  backstop for the case where the abuse guards are outrun, not an exact
   *  limit — see persist.ts for why it cannot be exact. */
  CHATLOG_HOURLY_MAX?: string;

  /** Base URL for the public HF live-data dataset this repo reads as its data
   *  primary (`src/lib/config/dataSources.ts` HF_LIVE_BASE — same repo, same
   *  publish pipeline). C3 live-data tool calls (liveData.ts) fetch
   *  `${HF_LIVE_BASE}/ml-data/predictions/grid_latest.json` (city PM2.5
   *  predictions) and `${HF_LIVE_BASE}/insights-data/policy-impact/{cc}.json`
   *  (SDID policy impact) from here — a worker-side var rather than
   *  `import.meta.env` (Vite-only, unavailable to a plain Workers deploy). */
  HF_LIVE_BASE: string;
}

export type ChatRole = 'user' | 'assistant';

export interface ChatMessageWire {
  role: ChatRole;
  content: string;
}

/** POST /api/chat body — Field Assistant v2 design §2. */
export interface ChatRequestBody {
  session: string;
  messages: ChatMessageWire[];
  locale?: 'en' | 'ko';
  page?: string;
}

/** POST /api/session body — turnstileToken is absent/ignored in dev-bypass. */
export interface SessionRequestBody {
  turnstileToken?: string;
}

export type ChatIntent = 'causal' | 'policy' | 'data_lookup' | 'general';
export type ChatBudgetStatus = 'ok' | 'exhausted';

/** guardrails.ts checkGuardrails result — ported from the retired chatbot
 *  worker's types.ts. `reason`/`fallback_message` are non-null together
 *  (`passed: false`) or both null (`passed: true`). */
export interface GuardrailResult {
  passed: boolean;
  reason: 'injection' | 'system_probe' | 'out_of_scope' | null;
  fallback_message: string | null;
}

/** SSE payload shapes streamed from POST /api/chat — design §2. A `citations`
 *  event is emitted only when Vectorize actually returned matches — an empty
 *  array would look like "we searched and found nothing" rather than "we
 *  didn't search" (Glass-box — never imply work that didn't happen). C1's
 *  echo path never emitted one; the C2 RAG path emits it, when non-empty,
 *  before the first `token` event (retrieval already completed by the time
 *  generation starts — see chat-stream.ts buildRagStream). */
export type ChatStreamEvent =
  | { type: 'token'; content: string }
  | { type: 'citations'; citations: ChatCitationWire[] }
  | { type: 'done'; budget: ChatBudgetStatus; intent: ChatIntent; finish_reason: string | null };

/**
 * How a turn ended. Kept as a stored field rather than inferred from
 * `answer IS NULL`, because dropping incomplete turns from the corpus creates
 * survivorship bias in exactly the direction that hides bugs: the A-5 incident
 * was an HTTP 200 with zero content, and a dataset that quietly excluded it
 * would have reported perfect health. 'blocked' covers guardrail rejections,
 * which never open a stream at all.
 */
export type TurnCompletionStatus = 'complete' | 'empty' | 'stream_error' | 'client_abort' | 'blocked';

/** What the stream learned while running — resolved exactly once, on every
 *  exit path including client cancellation (chat-stream.ts). */
export interface TurnOutcome {
  /** Answer text as the USER received it (post output-gate), or null when
   *  nothing was delivered. */
  answer: string | null;
  intent: ChatIntent;
  finishReason: string | null;
  status: TurnCompletionStatus;
  citations: ChatCitationWire[];
  /** Best Vectorize score for this query — the retrieval-miss signal. */
  topScore: number | null;
  /** True on the budget-exhausted path (no generation happened). */
  degraded: boolean;
}

/** Request-side facts handleChat knows before generation starts. */
export interface TurnContext {
  sid: string;
  turnIndex: number;
  question: string;
  locale?: string;
  page?: string;
  startedAtMs: number;
  guardrailReason: GuardrailResult['reason'];
}

/** One stored turn — mirrors the SQLite `chat_turn` table the pull job on
 *  airlens-e2 inserts into (see workers/assistant/README.md). Deliberately
 *  absent: IP, User-Agent, Turnstile token, the raw session id, and precise
 *  coordinates. */
export interface ChatTurnRecord {
  id: string;
  conversation_id: string;
  turn_index: number;
  ts: string;
  locale: string | null;
  page: string | null;
  question: string | null;
  answer: string | null;
  intent: ChatIntent | null;
  guardrail_reason: string | null;
  citations_json: string | null;
  retrieval_top_score: number | null;
  finish_reason: string | null;
  answer_chars: number | null;
  degraded: 0 | 1;
  model: string | null;
  latency_ms: number | null;
  redacted_count: number;
  /** Coordinate pairs coarsened rather than masked — counted separately so it
   *  does not dilute redacted_count, which is the "is the sanitizer still
   *  alive?" canary. */
  coords_truncated: number;
  sanitizer_version: string;
  completion_status: TurnCompletionStatus;
}

export interface ChatCitationWire {
  source_title: string;
  source_url: string | null;
  relevance: number | null;
  excerpt?: string;
}

export type ChatErrorCode =
  | 'turnstile_failed'
  | 'rate_limited'
  | 'quota_exceeded'
  /** The quota counters could not be read, so the request was refused rather
   *  than served uncapped (quota.ts fails closed). Distinct from
   *  rate_limited/quota_exceeded on purpose: the caller exceeded nothing. */
  | 'quota_unavailable'
  | 'origin_denied'
  | 'invalid_body'
  /** guardrails.ts checkGuardrails rejected the message (injection attempt,
   *  system-probe, or out-of-scope topic) — see GuardrailResult.reason for
   *  which. */
  | 'blocked';

export interface ChatErrorBody {
  error: string;
  code?: ChatErrorCode;
  retry_after?: number;
}

// ── Corpus reindexing (POST /api/admin/reindex) ─────────────────────────────
// One chunk = one embeddable unit from content/*.ts (build-corpus.mjs is the
// only producer — see that script's header for the chunking rules per
// content module). `category` is metadata only (not yet used for filtered
// retrieval) — kept so a future query can scope to e.g. "glossary" only.

export type CorpusChunkCategory = 'methodology' | 'faq' | 'glossary' | 'about' | 'legal' | 'static';

export interface CorpusChunk {
  /** Stable id, e.g. "glossary:pm25" — becomes the Vectorize vector id, so
   *  re-running reindex with the same id set overwrites in place rather than
   *  accumulating duplicates. */
  id: string;
  /** Text actually embedded. */
  text: string;
  source_title: string;
  /** In-repo route this chunk documents (e.g. "/glossary#pm25"). Every
   *  content/*.ts source in this corpus has a real route — never empty. */
  source_url: string;
  category: CorpusChunkCategory;
}

export interface ReindexRequestBody {
  chunks: CorpusChunk[];
}

export interface ReindexResponseBody {
  indexed: number;
  batches: number;
}

/** Vectorize vector metadata — the subset of CorpusChunk carried alongside
 *  each embedding, read back on query to build ChatCitationWire without a
 *  second lookup. Vectorize metadata values must be string/number/boolean
 *  (no null, no nested objects) — source_url is always a real route (see
 *  CorpusChunk), so no null-sentinel is needed here. */
export interface CorpusVectorMetadata {
  source_title: string;
  source_url: string;
  category: CorpusChunkCategory;
  /** First N chars of `text`, shown in the citation card. */
  excerpt: string;
  [key: string]: string | number | boolean;
}
