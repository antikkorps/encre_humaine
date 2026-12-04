# L'Encre Humaine

## Project

Website of L'Encre Humaine (Eléonore Morée, HR consulting and coaching): showcase
pages, contact and diagnostics forms, double opt-in newsletter, and "Le
Laboratoire" (free resources behind a form, paid digital files via Stripe).
French only. The content is edited by a non-technical person in Directus.

Spec-driven: the specs in `docs/` are the source of truth. Read the relevant one
before coding and keep it in sync with the code. Stack and ADRs: @README.md and
`docs/00-global.md`.

## Commands

```
pnpm install
pnpm dev                 # Nuxt dev server (apps/web)
pnpm lint                # Biome check
pnpm lint:fix            # Biome check --write
pnpm typecheck           # all packages (nuxi typecheck for apps/web)
pnpm test                # Vitest, all packages
pnpm --filter @encre/web vitest run test/<file>.spec.ts   # one test file
pnpm test:e2e            # Playwright
pnpm build               # Nuxt/Nitro build (also run by CI)
pnpm db:generate         # drizzle-kit generate (new migration from the schema)
make db-migrate          # apply Drizzle migrations to the local Postgres
make cms-bootstrap       # create/update Directus collections, fields, roles (additive)
pnpm --filter @encre/directus reconcile   # re-sync meta of EXISTING fields
make cms-snapshot && make cms-types       # refresh snapshots/schema.yaml + schema.gen.ts
make help                # every local and prod target
```

## Before pushing

```
pnpm lint && pnpm typecheck && pnpm test
```

Read the verdict of each of the three steps separately; never judge the run
from the last lines of the combined output.

## Workflow

- Plan first, then TDD: write the failing test and show the RED output before
  implementing; re-run and show the GREEN output after.
- One function, one responsibility. Functions under 30 lines, files under ~200
  lines; split by responsibility, never arbitrarily.
- DRY with judgement: factor out on the third repetition; no abstraction with a
  single caller. Flag DRY violations.
- Use current best practices for the versions already installed. No deprecated
  APIs. Never add a dependency without saying so and why.
- Comments in English, explaining why, not what.
- At the end of each feature, delegate a code review to a subagent that
  receives only the diff and the spec.
- Before every push: run the "Before pushing" command from the repo's
  CLAUDE.md; do not push if it fails; never use `--no-verify`; paste the test
  output in the summary.

## Code structure

- `apps/web/` — Nuxt 4 + Nitro. `pages/`, `components/`, `composables/`,
  `utils/` (pure, shared by client and server), `server/api/` (endpoints),
  `server/utils/` (auto-imported by Nitro), `server/tasks/` (scheduled purges),
  `test/` (Vitest specs), `e2e/` (Playwright).
- `packages/db/` — Drizzle schema of the Postgres schema `app`, migrations in
  `migrations/` (generated, committed, never edited after being applied).
- `packages/shared/` — valibot schemas used by both forms and endpoints, error
  codes, env schema, diagnostics scoring.
- `packages/directus/` — Directus schema as code (`src/schema.ts`), bootstrap,
  reconcile, targeted content scripts. `src/schema.gen.ts` and
  `snapshots/schema.yaml` are generated: never edit them by hand.
- `infra/` — docker-compose, Caddyfile, Postgres init, backups, `env/.env`.
- `docs/` — specs. `docs/RUNBOOK-DEPLOIEMENT.md` for deployment.

## Project-specific rules

- Language: code comments, commit messages, PR texts and all user-facing copy
  are written in French. This overrides "Comments in English" above; the rest of
  that rule (explain why, not what) still applies.
- Forge is Forgejo, not GitHub: open pull requests with `tea`, never `gh`. One
  branch and one PR per feature.
- No `products` table in Drizzle: Stripe owns prices, Directus owns editorial
  content and files, linked by `stripe_product_id`.
- No customer accounts, no public auth, no separate backend service (everything
  runs in Nitro), no i18n.
- Stripe webhook must stay idempotent (unique constraint + `ON CONFLICT`), with
  its Vitest test.
- VAT: franchise en base. No Stripe Tax; the switch is the `VAT_ENABLED` flag.
- Newsletter: home-made double opt-in (hashed token, consent registry, 30-day
  purge). A ticked box never subscribes anyone directly.
- Tokens (newsletter, reports, downloads) are stored as SHA-256 hashes only.
- Never persist an IP address on leads, diagnostics or downloads.
- Third-party secrets and the Directus token stay server-side. Read secrets from
  the environment; never copy one into a command, a file or an output.
- Directus may only read the `app` tables explicitly granted in a migration;
  `packages/db/src/schema/directus-grants.test.ts` lists every grant.
- Files: the Directus Public role reads `image/*` only. A PDF or ZIP must never
  get a public URL; serve it through a Nitro endpoint.
- Name things by function, not by provider (`booking_url`, not `calendly_url`).
- Anything the editor may want to change (copy, icons, toggles) goes into
  Directus, not into code. Sections hide themselves when their content is empty.
- Directus bootstrap is additive: it never changes an existing field. Use
  `reconcile` for meta changes and a dedicated script for anything else.
- Content scripts (`seed:*`, `lab:setup`) preview by default and write only with
  `-- --apply`; they never overwrite a field the editor has filled. Never run
  the full demo seed against production.
- Production order when the CMS changes: migrations, `bootstrap`, `reconcile`,
  targeted script (preview first), then deploy the web app.
- A page set to `noindex` must also be added to `sitemap.exclude` in
  `apps/web/nuxt.config.ts`.
- An icon used on the site must be listed in `clientBundle.icons`
  (`apps/web/nuxt.config.ts`) and in `packages/directus/src/icons.ts`.
- Local dev traps: `rm -rf apps/web/.nuxt/cache/nitro` after adding a content
  field (stale 500); a polluted `node_modules` is fixed by a clean reinstall.
- Definition of done: spec acceptance criteria met, Biome and typecheck clean,
  Vitest green, Lighthouse mobile ≥ 95, WCAG 2.2 AA.
