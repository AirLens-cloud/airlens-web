/**
 * External data source base URLs — single hardcoding-avoidance point.
 * Ported verbatim from AirLens-platform apps/web `src/lib/config/dataSources.ts`.
 *
 * `SNAPSHOT_CDN_BASE` points at the mac free-tier publish
 * (AirLens-platform `.github/workflows/mac-data-publish.yml`), converted to
 * the web Globe's `AQGridResponse` contract by `scripts/etl/build_web_aq_grid.py`
 * and landed at `mac-data/data/web/v1/current-{pm25,pm10}-grid.json` on the HF
 * dataset repo (moved off GitHub Pages ahead of the monorepo going private).
 * It is the pm25/pm10-only CDN fallback in the fetch cascade — a distinct
 * publish pipeline from the `aq-data/...` feeds below, same HF repo.
 *
 * `HF_LIVE_BASE` points at the public HF dataset repo (`Robeedau/airlens-live`)
 * that is this repo's data primary (the AirLens-platform monorepo now owns the
 * data pipeline only; this repo is a read-only consumer). Repo paths mirror
 * the former Supabase Storage bucket layout (`aq-data/...`, `wind-data/...`)
 * — the resolve URL is that path appended verbatim, no auth needed (public
 * repo, CDN-served).
 */
// `import.meta.env` is a Vite build-time injection, present in the SPA bundle
// but `undefined` when this module is pulled into a Cloudflare Pages Function
// (Wrangler's esbuild bundler doesn't inject it) — the optional chain avoids
// throwing at Function startup (`functions/_lib/data.ts`, Wave 1 SSR port).
export const SNAPSHOT_CDN_BASE: string =
  import.meta.env?.VITE_SNAPSHOT_CDN_BASE ??
  'https://huggingface.co/datasets/Robeedau/airlens-live/resolve/main/mac-data/data/web/v1';

export const HF_LIVE_BASE: string =
  import.meta.env?.VITE_HF_LIVE_BASE ?? 'https://huggingface.co/datasets/Robeedau/airlens-live/resolve/main';

/** The PM2.5 of now: the model's newest analysis of the whole world, and the city forecasts. */
export const ANALYSIS_URL: string = `${HF_LIVE_BASE}/aq-data/timeline/pm25-latest.v1.ndjson`;
export const FORECAST_URL: string = `${HF_LIVE_BASE}/aq-data/forecast.json`;

/** Our own stories, and the articles of other newsrooms. */
export const BLOG_FEED_URL: string = `${HF_LIVE_BASE}/blog-data/posts.json`;
export const NEWS_FEED_URL: string = `${HF_LIVE_BASE}/news-data/articles.json`;

/**
 * SDID policy-impact feed base — single source for the one path 3 call
 * sites need (`src/api/policy.ts`, `functions/_lib/data.ts`, and
 * `src/lib/seo/pageSeo.ts`'s country JSON-LD `distribution.contentUrl`).
 * Previously duplicated as a private literal in the first two; a country
 * hub's Dataset JSON-LD once emitted a *different*, never-published path
 * (`${CANONICAL_ORIGIN}/data/policy-impact/{cc}.json`) that 404s, since it
 * was hand-typed instead of sourced from here (code review finding, Wave 1
 * SSR port). If this path ever moves, this is the only place to update.
 */
export const POLICY_IMPACT_BASE: string = `${HF_LIVE_BASE}/insights-data/policy-impact`;

/**
 * Community API Worker (keyless, 30-minute cached proxy over Open-Meteo) —
 * the Weather page's `/api/proxy/open-meteo-weather` route lives here (its
 * `/api/proxy/open-meteo-aq` route is no longer read: since W1b commit ③ the
 * page's PM2.5 comes from the shared primary reading). Public and keyless, so it gets
 * the same baked-in default as the two bases above: leaving it to an env var
 * nobody sets is what shipped every Weather card as "unavailable".
 *
 * The empty-base branch downstream (`weatherProxy.ts` skipping the fetch,
 * `useWeatherPageData`'s `configured: false`, and the five section states it
 * feeds) is now reachable ONLY via an explicit `VITE_COMMUNITY_API_BASE=`
 * override. Nobody sets that — so treat it as a guard against a future
 * misconfiguration, kept covered by tests that force it, not as a state the
 * shipped app reaches. Do not read those branches as evidence the Weather
 * page has a live "not configured" mode; it does not.
 *
 * Note the worker answers only origins on its CORS allowlist (AirLens-platform
 * `apps/web/workers/api/wrangler.toml` `ALLOWED_ORIGINS`), which does not
 * include localhost — `npm run dev` gets a 403 here, deployed builds do not.
 */
export const COMMUNITY_API_BASE: string =
  import.meta.env?.VITE_COMMUNITY_API_BASE ?? 'https://airlens.cloud';

/**
 * Field Assistant Worker (`workers/assistant/`) — session issuance + SSE
 * chat, RAG + intent classification + live-data tool calls (C1 scaffold →
 * C2 RAG → C3 intent/liveData → C4 eval-verified, deployed A-4 as version
 * `13d9962e`, health `{"status":"ok","mode":"rag"}` at the URL below).
 *
 * Baked default rather than an env var, same reasoning as COMMUNITY_API_BASE
 * above: the worker was deployed and reachable for a full session before
 * anyone set `VITE_ASSISTANT_API_BASE` anywhere, and an empty default here
 * is what silently kept ChatPanel showing "assistant offline" during that
 * gap — nobody sets an env var for a URL that already works ("env nobody
 * sets" — COMMUNITY_API_BASE's note above, same failure mode). `ChatPanel`
 * still treats an explicitly-emptied base (`VITE_ASSISTANT_API_BASE=`) as
 * offline and renders the disabled state rather than a scripted/fake
 * conversation (Glass-box) — that override path stays live, just unused by
 * default now.
 */
export const ASSISTANT_API_BASE: string =
  import.meta.env?.VITE_ASSISTANT_API_BASE ?? 'https://airlens-assistant.joymin5655.workers.dev';

/**
 * Turnstile sitekey for the `airlens-assistant` widget (A-0, `wrangler
 * turnstile widget create`) — mode `managed`, domains `127.0.0.1,
 * airlens.cloud, airlens.pages.dev, localhost, www.airlens.cloud` (verified
 * via `wrangler turnstile widget list`, A-4). A sitekey is a public value by
 * design (it ships in every page load); the corresponding secret lives only
 * in the worker's `TURNSTILE_SECRET` binding, never here. Same baked-default
 * convention as ASSISTANT_API_BASE above — an env var nobody sets is not a
 * config surface, it is a way to ship a broken widget silently.
 */
export const TURNSTILE_SITE_KEY: string =
  import.meta.env?.VITE_TURNSTILE_SITE_KEY ?? '0x4AAAAAAElUpFb628-_BrfG';
