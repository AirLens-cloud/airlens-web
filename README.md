# airlens-web

The web app behind **[airlens.cloud](https://airlens.cloud)**: free, no-account global air quality from public models and stations. Every value shows its source and age, and a range or quality grade where one has been published.

[![Live](https://img.shields.io/badge/Live-airlens.cloud-blue?style=flat-square)](https://airlens.cloud)
[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-blue?style=flat-square)](LICENSE)
[![CI](https://github.com/AirLens-cloud/airlens-web/actions/workflows/ci.yml/badge.svg)](https://github.com/AirLens-cloud/airlens-web/actions/workflows/ci.yml)

## Use the data

The air-quality grids, forecasts and PM2.5 estimates in the app are open to anyone, read-only, with no account or key.

**REST API** at `https://api.airlens.cloud/v1` ([OpenAPI 3.1 spec](https://api.airlens.cloud/v1/openapi.json)):

```bash
# PM2.5 estimates from the AirLens model, each with a p10–p90 interval.
# One row per monitoring station: `name` is a station ID, the position is `lat`/`lon`
curl -s https://api.airlens.cloud/v1/predictions/cities \
  | jq '.cities[0] | {name, lat, lon, as_of, pm25, confidence_grade}'
```

The other endpoints are `/v1/grid/latest?variable=pm25` (the whole world: `pm25` and `pm10` in cells of 1° from NOAA GEFS-Aerosols, and `o3`, `no2` and `co` in cells of 5° from Copernicus CAMS through Open-Meteo), `/v1/stations` (ground stations with their DQSS data-quality scores) and `/v1/ontology/summary` (the data catalog). Each dataset response states its provenance (observed, model forecast or inferred) and its source. The limit is about 120 requests per minute per IP address.

**MCP server** at `https://api.airlens.cloud/mcp` (streamable HTTP), with the tools `get_city_predictions` (one row per monitoring station), `get_pollutant_at`, `get_stations` and `get_catalog`. To add it to Claude Code:

```bash
claude mcp add --transport http airlens https://api.airlens.cloud/mcp
```

**Raw snapshots.** The API reshapes JSON files in the Hugging Face dataset [`Robeedau/airlens-live`](https://huggingface.co/datasets/Robeedau/airlens-live), which the [`airlens-data`](https://github.com/AirLens-cloud/airlens-data) collectors refresh. You can read them directly:

```bash
curl -sL https://huggingface.co/datasets/Robeedau/airlens-live/resolve/main/aq-data/predictions/grid_latest.json \
  | jq '.predictions[0] | {name, lat, lon, predicted_p10, predicted_p50, predicted_p90}'
```

The dataset card lists every file and how often it changes. The API's implementation and rate-limit details are in [`workers/public-api/`](workers/public-api/README.md). Values shown in the app are meant to follow the [Evidence Contract](https://github.com/AirLens-cloud/airlens-data/blob/main/contracts/EVIDENCE_CONTRACT.md): each one should state its unit, its nature (observed, forecast or inferred, for example), its valid time and its source.

## Project status

As of 2026-12-15:

- The app is live at [airlens.cloud](https://airlens.cloud). This repository was split out of the original monorepo on 2026-08-26.
- 118 pull requests have been merged here since the split: 112 from the maintainer and 6 Dependabot updates. Every pull request runs type-checking, lint, design lint, unit tests, a production build, the type-checks and tests of the `api` and `public-api` Workers, and a gitleaks secret scan ([`ci.yml`](.github/workflows/ci.yml)).
- The collectors refresh the data on schedules from hourly to weekly. See the [`airlens-data` workflow table](https://github.com/AirLens-cloud/airlens-data#워크플로).
- Hugging Face reports 32,059 downloads of the dataset in the last 30 days and 234,872 in total. The app and the public API read the dataset directly, so these numbers include AirLens's own traffic. They are not a count of independent users.
- One primary maintainer ([@joymin5655](https://github.com/joymin5655)). Outside contributions are welcome: start with [CONTRIBUTING.md](CONTRIBUTING.md) and the issues labeled [`good first issue`](https://github.com/AirLens-cloud/airlens-web/labels/good%20first%20issue).

## What is in this repo

| Path | What it is | Deploys to |
|---|---|---|
| `src/next/` | The screens of [airlens.cloud](https://airlens.cloud): React 19 + Vite 8 + TypeScript, with one start page (`index.html`) for all of them | Cloudflare Pages project `airlens` |
| `src/` | What the screens read and share (`api/`, `lib/`, `hooks/`, `content/`), and the former screens with their Three.js globe (`App.tsx`, `pages/`, `components/`). Those are still built, from `old.html`, but no address leads to them any more | Same Pages project |
| `functions/` | Pages Functions: `[[path]].ts` gives every page its title, text and links and answers 404 for what is not there. Also the sitemap, `data/`, the visitor's rough location, and edge middleware | Same Pages project |
| `workers/assistant/` | The air-quality interpretation assistant (`airlens-assistant`): Workers AI with Vectorize retrieval, guardrails, KV quota, rate limiting, chat logs to R2. See [`workers/assistant/README.md`](workers/assistant/README.md) | Cloudflare Worker (manual, see [Deploy](#deploy)) |
| `workers/api/` | The application API (Worker `airlens-api`, D1 and KV), served at `airlens.cloud/api/*`. See [`workers/api/README.md`](workers/api/README.md) | Cloudflare Worker (CI on push to `main`, see [Deploy](#deploy)) |
| `workers/public-api/` | The keyless, read-only public data API and MCP server (Worker `airlens-public-api`), served at `api.airlens.cloud/v1/*`. See [`workers/public-api/README.md`](workers/public-api/README.md) | Cloudflare Worker (CI on push to `main`, see [Deploy](#deploy)) |
| `public/` | Static assets plus a baked data snapshot used as a fallback (see [`docs/DATA-SNAPSHOT.md`](docs/DATA-SNAPSHOT.md)) | Pages |

The app does not run its own data pipeline. It reads the public Hugging Face dataset [`Robeedau/airlens-live`](https://huggingface.co/datasets/Robeedau/airlens-live), which the `airlens-data` collectors publish. The base URL is set in `src/lib/config/dataSources.ts` and can be overridden with `VITE_HF_LIVE_BASE`.

## Develop

```bash
npm ci
npm run dev          # Vite dev server
npm run build        # prefetch fallback data, type-check, build
npm run lint         # ESLint
npm run typecheck    # tsc --noEmit
npm run lint:design  # design-token lint
npm run test:run     # Vitest
```

The assistant Worker has its own package:

```bash
cd workers/assistant
npm ci
npx vitest run
```

Activate the pre-commit secret scan once per clone with `npm run setup-hooks`.

## Deploy

| Workflow | Trigger | What it does |
|---|---|---|
| `deploy.yml` | push to `main`, manual | Builds and uploads to Cloudflare Pages, then verifies the deployment |
| `ci.yml` | push / PR to `main` | Type-check, lint, design lint, tests, build, gitleaks |
| `assistant-generation-smoke.yml` | push / PR touching the assistant | Live generation gates for the assistant |
| `deploy-api.yml` | push to `main` touching `workers/api/**` or the workflow, manual | Type-checks and tests `workers/api`, then runs `wrangler deploy` for `airlens-api` |
| `deploy-public-api.yml` | push to `main` touching `workers/public-api/**` or the workflow, manual | Type-checks and tests `workers/public-api`, then runs `wrangler deploy` for `airlens-public-api` |
| `assistant-model-ab.yml`, `cf-account-probe.yml` | manual | Model A/B evaluation, Cloudflare account checks |

The two API workflows need the repo secrets `CLOUDFLARE_WORKERS_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. This repo is the only deployer of those two Workers; the same-named workflows of the older monorepo must stay disabled, because re-enabling them would deploy twice (see the header comment of each workflow). `workers/assistant/` has no deploy workflow: it is deployed by hand with `wrangler deploy` (see [`workers/assistant/README.md`](workers/assistant/README.md#develop-and-deploy)).

Organization-wide architecture (repos, data flow, free-tier budget) lives in the AirLens organization docs.

## Scholarly evidence

The private ML pipeline produces the versioned scholarly-claim contract. This app checks in its public-safe output at `public/data/evidence/scholarly_claims.v1.json`. Only the former screens showed those records: the papers on the Methods page come from `src/content/literature.ts`. The browser never calls Scite: only stable identifiers, AirLens review decisions, review dates, limitations, and links to AirLens evaluation artifacts cross the public boundary. Keep this static copy byte-identical to the producer artifact when a reviewed evidence PR is accepted.

## Docs

- [`CONTRIBUTING.md`](CONTRIBUTING.md): how to set up, run the checks and open a pull request
- [`SECURITY.md`](SECURITY.md): how to report a vulnerability privately
- [`DESIGN.md`](DESIGN.md): the web design norms
- [`workers/assistant/README.md`](workers/assistant/README.md): the assistant Worker, including how chat turns are stored
- [`docs/DATA-SNAPSHOT.md`](docs/DATA-SNAPSHOT.md): the baked fallback data snapshot
- airlens-data [`README.md`](https://github.com/AirLens-cloud/airlens-data/blob/main/README.md): the collectors and the dataset
- airlens-data [`contracts/README.md`](https://github.com/AirLens-cloud/airlens-data/blob/main/contracts/README.md): the schemas and the DQSS definition
- airlens-data [`contracts/EVIDENCE_CONTRACT.md`](https://github.com/AirLens-cloud/airlens-data/blob/main/contracts/EVIDENCE_CONTRACT.md): the Evidence Contract (every displayed value carries its unit, nature, valid time and source)
- airlens-data [`DATA_SOURCES.md`](https://github.com/AirLens-cloud/airlens-data/blob/main/DATA_SOURCES.md): sources and licenses

## License

AGPL-3.0. See [`LICENSE`](LICENSE), [`NOTICE`](NOTICE) and [`ATTRIBUTION.md`](ATTRIBUTION.md). Upstream data keeps its original license.
