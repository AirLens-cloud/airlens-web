# Contributing to airlens-web

Thank you for helping. This repository holds the [airlens.cloud](https://airlens.cloud) web app, its Pages Functions and its Cloudflare Workers. The data the app shows is collected in [`airlens-data`](https://github.com/AirLens-cloud/airlens-data), so if a collector or a dataset file is wrong, open the issue there.

## Where to start

- Issues labeled [`good first issue`](https://github.com/AirLens-cloud/airlens-web/labels/good%20first%20issue) are small and self-contained. Each one names the files involved.
- Issues labeled [`help wanted`](https://github.com/AirLens-cloud/airlens-web/labels/help%20wanted) are larger. Comment on the issue before you start so that two people don't work on the same thing.
- For anything else larger than a small fix, open an issue first and describe the change.

## Set up

Use Node 22, the version CI uses.

```bash
npm ci
npm run setup-hooks   # once per clone: pre-commit secret scan (needs gitleaks installed)
npm run dev           # Vite dev server
```

You need no keys or accounts: the air-quality layers read public data from Hugging Face. The Weather page and the assistant call deployed Workers that only answer the production site, so they may show as unavailable on `localhost`.

## Run the checks before you open a pull request

These are the same checks CI runs ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)).

At the repository root:

```bash
npm run typecheck
npm run lint
npm run lint:design   # compares your commits against origin/main, so commit first
npm run test:run
npm run build
```

If you changed `workers/api` or `workers/public-api`, run these inside that folder too. Each Worker has its own lockfile.

```bash
npm ci
npm run type-check
npm test
```

## Pull requests

- Keep one topic per pull request.
- Say what changed and how you checked it. For a visible UI change, add screenshots in light and dark mode and at phone width.
- UI code uses the design tokens in `src/styles/tokens.css`: spacing comes from `--sp-*` and font sizes from `--fs-*`. `npm run lint:design` enforces this. The full design norms are in [`DESIGN.md`](DESIGN.md) (written in Korean).
- A value shown to users follows the [Evidence Contract](https://github.com/AirLens-cloud/airlens-data/blob/main/contracts/EVIDENCE_CONTRACT.md). It states its unit, its nature (observed, model forecast or inferred), its valid time and its source.
- Never commit secrets or a real `.env` file. [`.env.example`](.env.example) lists the optional variables, and the pre-commit hook and CI both run gitleaks.
- Merging to `main` deploys the site, so the maintainer merges after CI passes and the change has been reviewed.

## Reporting a security problem

Don't open a public issue. Follow [SECURITY.md](SECURITY.md).

## License

The code is licensed under [AGPL-3.0](LICENSE). Upstream data keeps its original license. See [`ATTRIBUTION.md`](ATTRIBUTION.md).
