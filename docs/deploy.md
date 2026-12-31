# Production deploy — GHCR + Flux on k3s

Production runs on the **tyomies k3s cluster** (apps node pool), reconciled by **Flux** from [`jaakkos/tyomies-deploy`](https://github.com/jaakkos/tyomies-deploy) (`apps/fjelllift/`). The database is a CloudNativePG **PostGIS** cluster (`fjelllift-pg`) in the same namespace. Public site: **https://fjelllift.com** (Traefik `IngressRoute`).

Coolify was retired on 2026-11-14. Infra/ops details (nodes, DNS, 1Password, backups) live in **vamelivo-infra** (`docs/runbooks/flux-apps.md`, ADR `019-flux-apps-coolify-exit`). This file is the app-side contract.

## Image contract

| | |
|--|--|
| Image | `ghcr.io/jaakkos/wind-sport-planner` |
| Immutable tag | full git SHA, pushed by CI **Publish GHCR image** on every green push to `main` |
| `main` | moving tag for the `main` tip (convenience only, never deployed) |
| `production` | moving tag that production follows; moved **only** by the **Deploy production** workflow |
| Dockerfile | repo root; Alpine, Next.js `output: "standalone"`. Has a shell and BusyBox `wget`, but no `curl` or `npm`. `scripts/trace-migrate-runtime.mjs` picks the packages that `scripts/migrate-db.mjs` needs |
| Entrypoint | `node scripts/migrate-db.mjs` then `node server.js` |
| Health | `GET /` (readiness and liveness probes), port `3000` |

## Deploy flow

1. Merge to **`main`**. CI must be green; **Publish GHCR image** pushes `:<sha>` and `:main`. Nothing deploys yet.
2. Run **Actions → Deploy production → Run workflow**. Leave **sha** empty for the current `main`, or give a commit SHA (full or short) that has a published image.
3. The workflow retags that image as `:production` (`docker buildx imagetools create`, no rebuild).
4. Flux image automation (`ImagePolicy/fjelllift`, scanning every minute) sees the new digest and commits `wind-sport-planner:production@sha256:…` into `tyomies-deploy/apps/fjelllift/deployment.yaml`. Flux then rolls the Deployment. Expect a few minutes end to end.

No hand edit of `tyomies-deploy` is needed. Pushes to `main` never move `:production`.

From the CLI: `gh workflow run deploy.yml -f sha=<sha>`.

## Migrations / rollback

- Migrations run **forward** at container start (`scripts/migrate-db.mjs`).
- **From Prisma 7 to 8:** the first start on a Prisma 7 database checks that its tables match the last Prisma 7 schema and records that in a new `prisma` schema. No app table changes. If they do not match, the script stops, the container does not start and the log lists the differences. `_prisma_migrations` stays, so an older SHA can still boot.
- Prefer **expand/contract** migrations so an older SHA can still boot after a newer migrate.
- Rollback = run **Deploy production** with the previous SHA. Never migrate down.
- Freeze deploys: suspend `ImageUpdateAutomation/fjelllift` in `flux-system`.

## Runtime env

Non-secret values are in `apps/fjelllift/configmap.yaml`; secrets are SOPS-encrypted in `apps/fjelllift/secrets/` (both in `tyomies-deploy`).

| Variable | Purpose |
|----------|---------|
| `DATABASE_URL` | Prisma / Postgres (`postgresql://…` to `fjelllift-pg`) — secret |
| `AUTH_SECRET` | Auth.js — secret |
| `AUTH_TRUST_HOST` | `true` |
| `AUTH_URL` | `https://fjelllift.com` (no trailing slash) |
| `EMAIL_SERVER_HOST` | `platform-smtp.platform-smtp.svc.cluster.local` (platform SMTP in-cluster) |
| `EMAIL_SERVER_PORT` | `587` |
| `EMAIL_SERVER_USER` | `noreply@fjelllift.com` |
| `EMAIL_SERVER_PASSWORD` | SMTP password — secret |
| `EMAIL_FROM` | `Fjell Lift <noreply@fjelllift.com>` |
| `MML_API_KEY` | Finnish maps (Maanmittauslaitos), optional; without it the picker leaves them out — secret |

Do **not** set `RESEND_API_KEY` in production: Auth.js uses Resend whenever that key is present. Production mail is platform SMTP.

Optional: `NEXT_PUBLIC_MAPTILER_API_KEY`, legal `NEXT_PUBLIC_*` vars (see `.env.example`).

## Local vs production

| | Local | Production |
|--|--------|------------|
| DB | `docker compose` PostGIS | CNPG PostGIS `fjelllift-pg` |
| Email | Mailpit (`EMAIL_SERVER_*`) | Platform SMTP (`EMAIL_SERVER_*` / `EMAIL_FROM`) |
| URL | `AUTH_URL=http://localhost:3000` | `AUTH_URL=https://fjelllift.com` |
| App | `npm run dev` | GHCR `:production` image via Flux |
