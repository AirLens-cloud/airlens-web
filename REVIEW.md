# Review rules

Rules for reviewers of this repository. Read from the base branch, so a PR cannot
change the rules it is judged by. Every rule has evidence from git history.

## 규칙

- **R-01** · workers/assistant/src/quota.ts · Rate-limit, daily-quota and budget guards refuse (fail closed) when the KV counter store throws, and the caller reports that as a 503 outage, not as "limit reached" · `grep -n "store_unavailable" workers/assistant/src/quota.ts workers/assistant/src/index.ts` and `npx vitest run workers/assistant/src/quota.test.ts` · f70e0dc
- **R-02** · workers/public-api/wrangler.toml · `RATE_LIMIT_MAX` / `RATE_LIMIT_WINDOW_SECONDS` equal the `[[ratelimits]]` `simple = { limit, period }` values, and any new top-level key sits above the first table header · `grep -nE "RATE_LIMIT_(MAX|WINDOW)|simple =|^\[\[" workers/public-api/wrangler.toml` · 0a3f1a7
- **R-03** · src/api/airQualityGrid.ts · A null or non-number grid `value` stays NaN (no data) and is never coerced to 0, because 0 renders as the cleanest air on the globe · `npx vitest run src/api/airQualityGrid.test.ts` · 1814116
- **R-04** · src/lib/config/globeOntology.ts · `ProvenanceKind` keeps the Evidence Contract v1 vocabulary (observation, analysis, interpolated, forecast, satellite-derived, inferred, policy), each phenomenon claims only provenance its real pipeline has, and a phenomenon with `pipeline: null` has `provenance: []` · `npx vitest run src/lib/config/globeOntology.provenance.test.ts` · 2086d97
- **R-05** · src/api/registry.ts · A feed's `tier` text matches how its data is actually produced, and a licence-mandated `attribution` sentence is copied verbatim from the licence, not paraphrased · `npx vitest run src/api/registry.test.ts` and `grep -n "attribution" ATTRIBUTION.md` · 2086d97 (tier), 3a3551c (attribution)
- **R-06** · functions/** · No Pages Function is added under `functions/api/`, because the `airlens.cloud/api/*` Worker route shadows it in production and answers its own 404 · `find functions/api -type f 2>/dev/null` prints nothing · 1f6d29c
- **R-07** · functions/data/[[path]].ts · A missing `/data/*` file answers a JSON 404 and never falls through to the SPA `index.html` with status 200; client fetchers still reject `text/html` bodies · `grep -n "text/html" functions/data/[[path]].ts src/api/gridSnapshot.ts` · adb3c79
- **R-08** · gitleaks.toml · The gitleaks `paths` allowlist holds only build output and vendor files; whole-file exclusions for `.env.example` / `.env.sample` / `.env.template` stay out, since a real secret pasted there would pass unseen · `sed -n "/^paths = \[/,/^\]/p" gitleaks.toml` shows no `.env.*` entry · 638de3b
- **R-09** · scripts/git-hooks/pre-commit · The pre-commit hook blocks the commit (exit 1) when gitleaks is not installed instead of skipping the scan, because the repository is public · `grep -n "exit 1" scripts/git-hooks/pre-commit` · 638de3b
- **R-10** · .gitignore · Local secret and agent state stays ignored: `.dev.vars*`, `.agent/`, `.serena/`, `.worktrees/` · `git check-ignore .dev.vars .agent/x .serena/x .worktrees/x` lists all four · 3a3551c (.dev.vars), b841a26 (agent state)
- **R-11** · .github/workflows/assistant-generation-smoke.yml · A job that needs repository secrets keeps the same-repository guard on `pull_request`, and nobody enables "send secrets to fork PRs" to make a red run green · `grep -n "head.repo.full_name" .github/workflows/assistant-generation-smoke.yml` · 3a3551c
- **R-12** · workers/assistant/eval/baseline.json · A change to a baseline metric comes with a matching `BASELINE.md` entry that names the CI run it was measured in; no hand-tuned numbers · `git diff --name-only origin/main...HEAD` lists both files · fd07795, f70e0dc
- **R-13** · src/app/redirects.ts · Rows in `LEGACY_REDIRECTS` are not removed (old links and SEO), and every `to` is an existing route in `src/App.tsx` · `npx vitest run src/App.test.tsx` · fa49795
- **R-14** · src/lib/seo/pageSeo.ts · Page copy and SEO text claim only data signals the serving grid really uses; compare each named source with `src/lib/config/dataSources.ts` and `src/api/registry.ts` · `grep -n "satellite\|MAIAC\|FIRMS" src/lib/seo/pageSeo.ts src/landing -r` · c5b92a7

## 검사

Commands CI runs (`.github/workflows/ci.yml`), also listed in AGENTS.md:

- Repository root: `npm ci`, `npm run typecheck`, `npm run lint`, `npm run lint:design -- --base origin/main` (pull requests only), `npm run test:run`, `npm run build`
- `workers/api` and `workers/public-api`, each inside its folder: `npm ci`, `npm run type-check`, `npm test`
- Secret scan: `gitleaks detect --config=gitleaks.toml --no-banner --redact`

## 보고하지 않음

- Anything under `dist/` and `coverage/` (ignored in `eslint.config.js`), and the generated `public/data/current-pm25-grid.json` and `public/data/predictions/` (gitignored, rebuilt by `scripts/prefetch-fallback-data.mjs`).
- `package-lock.json` churn from dependency bump PRs, and gitleaks hits inside `package-lock.json` (excluded in `gitleaks.toml`).
- A `tsc --noEmit` failure in `workers/assistant` (`src/liveData.test.ts`, `src/rag.test.ts`): `ci.yml` documents it as a known issue outside the CI matrix.
- Findings about the Korean/English mix in comments and commit messages.

@review-history.md
