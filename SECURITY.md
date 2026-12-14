# Security policy

## Reporting a vulnerability

Please report security problems privately through GitHub: open the repository's **Security** tab and choose **Report a vulnerability**, or go straight to [the advisory form](https://github.com/AirLens-cloud/airlens-web/security/advisories/new). Don't open a public issue or pull request for a vulnerability.

Include what you found, how to reproduce it, and what an attacker could do with it. The maintainer aims to acknowledge a report within 14 days and will keep you updated in the advisory thread.

## Scope

In scope:

- the web app and Pages Functions served at `airlens.cloud`
- the Workers in this repository (`workers/api`, `workers/public-api`, `workers/assistant`)
- secrets or personal data exposed through this repository or its CI

Report problems in the data collectors or the published dataset to [`airlens-data`](https://github.com/AirLens-cloud/airlens-data) the same way, through its Security tab.

## Supported versions

Only the current `main` branch, which is what `airlens.cloud` runs, receives fixes.
