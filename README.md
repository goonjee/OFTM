# Oil Rig Task Master

Safety-critical drilling/workover rig operations web app foundation built with
Next.js App Router, TypeScript, next-intl, Supabase, Stripe, and local-first MVP
modules.

## Safety Rules

- Do not implement unverified petroleum engineering formulas.
- Keep `TODO_SOURCE_REQUIRED` gates intact until exact source references,
  examples, assumptions, and tests are approved.
- Well-control formulas must remain blocked unless verified in
  `docs/FORMULA_REGISTER.md`.
- Safety-critical outputs must show:
  `For engineering review — verify before field use`.

## Setup

This repository uses npm. A `package-lock.json` is included after the first successful real-environment install.

```bash
npm install
```

For repeatable CI/local installs after the lockfile is committed, prefer:

```bash
npm ci
```

Copy environment variables as needed:

```bash
cp .env.example .env.local
```

Supabase and Stripe server variables are documented in
`docs/SUPABASE_ENVIRONMENT.md`.

## Development

```bash
npm run dev
```

Open `http://localhost:3000/en`.

Locale-prefixed routes are required, for example:

- `/en/rig-well-setup`
- `/ar/rig-well-setup`

Arabic and Urdu render RTL.

## Validation Commands

```bash
npm test
npm run test:unit
npm run typecheck
npm run build
npm run lint
npm run test:e2e
```

`npm test` runs the plain Node-compatible unit suite.
`npm run test:unit` additionally runs the Vitest calculation suite.
`npm run test:e2e` runs Playwright smoke tests.

GitHub Actions runs the same validation path in `.github/workflows/ci.yml`.
See `docs/GITHUB_CI_RUNBOOK.md` for first-push and lockfile instructions.

Before running Playwright for the first time in a fresh environment, install
browser binaries:

```bash
npx playwright install
```

## MVP Status

Current MVP status is tracked in `docs/MVP_READINESS.md`.

The current repo is not ready for production MVP. Local dependency-backed
validation now passes, but dependency audit advisories and live Supabase/RLS
checks remain release blockers.
