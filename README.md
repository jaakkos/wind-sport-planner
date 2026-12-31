# Fjell Lift

**Fjell** (Scandinavian for **mountain / fell**, the terrain you ride in the north) + **lift** (what a kite does with good wind). Kite ski & surf planning with Nordic mountain energy — same app logic works anywhere.

*(Do your own trademark search before a major launch — we only checked for obvious collisions.)*

Next.js app for kite skiing and kite surfing: **magic-link email auth** (Auth.js), **PostgreSQL + PostGIS** (via Docker locally), **pluggable weather** (**Met.no / Yr** in Europe with **terrain elevation** → **Open-Meteo** fallback), **practice areas** you draw on a **MapLibre** map, **session experiences** you log (date, time, area, how it felt), **forecast timeline ranking** with a small boost when past “good” sessions match similar wind, and heuristic **session scoring**.

**Forecast routing:** For coordinates in a broad **European box** (about 43–83°N, 25°W–35°E), ranking uses [api.met.no](https://api.met.no/) Locationforecast with **ground elevation** from Open-Meteo’s elevation API so Met.no can correct for height above sea level. Outside that region, **Open-Meteo** is used first (including hourly **visibility**). Set `MET_NO_USER_AGENT` in production if you replace the default identifier — see [Met.no Terms of Service](https://api.met.no/doc/TermsOfService).

## Prerequisites

- Node.js **26+** (LTS line; repo pins **26.15** in **`mise.toml`** (used by CI) and the production `Dockerfile`; run `mise install` in the repo)
- Docker Desktop (for local Postgres + Mailpit)

## Local setup

1. Copy environment file:

   ```bash
   cp .env.example .env
   ```

2. Set `AUTH_SECRET` (e.g. `openssl rand -base64 32`) and `DATABASE_URL` as in `.env.example`.

3. Start database and Mailpit:

   ```bash
   docker compose up -d
   ```

4. Apply migrations:

   ```bash
   npm run db:migrate
   ```

   For iterative schema work use `npm run db:dev` instead.

5. Install and run:

   ```bash
   npm install
   npm run dev
   ```

6. Open [http://localhost:3000](http://localhost:3000), sign in with email, then open **Mailpit** at [http://localhost:8025](http://localhost:8025) and click the magic link.

7. Go to `/map`, use **Draw area** to add spots, then under **Session experiences** log when you were at a spot. Rankings use Open-Meteo archive wind at the area centre for each logged time.

## Map basemaps

The map defaults to a **hybrid** raster stack: **OpenStreetMap** (detail to zoom 19) plus **OpenTopoMap** (contours, hill shading, vegetation tint; max zoom 17). Use the sidebar to switch to plain OSM, topo-only, **Esri World Imagery** to read tree cover and clearings visually, or an official national map: **Norway** (Kartverket topo with Svalbard from the Norwegian Polar Institute, hiking map, sea chart) and **Switzerland** (swisstopo topo and winter map). **Finland** (Maanmittauslaitos topo and light map) appears when the server has `MML_API_KEY`; its tiles go through `/api/map/tiles/finland` so the key stays on the server, and are cut at the border, because the service paints everything outside Finland white. The other national maps need no key. National maps show OpenTopoMap outside their country, and are listed in `src/lib/map/nationalBasemaps.ts`. The browser remembers the choice. **Click empty map** to query **elevation** (Open-Meteo) in a small panel.

Optional: set `NEXT_PUBLIC_MAPTILER_API_KEY` for **MapTiler Outdoor** (vector outdoor style). There is no numeric “forest density” grid in the app yet; topo shading and satellite imagery are the practical cues.

On `/map`, use **Draw area** to sketch kite spots; **Finish & save** stores them as practice areas. Per-area **optimal wind** and **wind sectors** are set in **Edit area** (draw direction on the map or type degrees). **Session experiences** (sidebar) record date/time, area, and how suitable conditions felt; the ranker can boost an area when the forecast wind bucket matches past sessions you rated **suitable** or **ideal** (needs at least two matching experiences for that area).

The **Forecast time** slider (hourly, up to five days ahead from a fixed “anchor” hour) refetches ranks from Open-Meteo; each area shows a **wind arrow** (shaft + head toward downwind) and a **text label** (speed, gust, direction from) at its centroid. Use **Now** to re-anchor the slider to the current hour.

**Edit areas:** click a coloured polygon or use **Edit** in the forecast list. You can change sports, label preset, wind sectors (match sidebar optimal bearing or clear), **redraw boundary**, or delete the area.

## Route planning (Norway)

The **Route** tab plans a ski ascent between map points, to a ranked area (**Route here** in the forecast list) or along a GPX track. It came from [slakk](https://github.com/jaakkos/slakk). The browser loads elevations from Kartverket and steepness and avalanche runout from NVE, and an A\* search written in Rust runs as WebAssembly in a web worker. The search needs no server or API key. Saved routes are stored in the account when signed in, and in the browser otherwise. They are private; the owner can make one in the account public, which lists it for everyone, without an account and without the owner’s name. Routes are unverified drafts: they ignore snow, weather and avalanche conditions.

The engine source is in [`crates/slakk-core`](crates/slakk-core). Its WebAssembly build is committed in `src/lib/routePlanner/wasm`, so running or deploying the app needs no Rust. After changing the crate, run `npm run build:route-wasm` and commit the output.

Slakk share links open here too: replace `https://jaakkos.github.io/slakk/` with `https://fjelllift.com/map` and keep the part from `#`.

## Weather providers

- **`met_no`**: Locationforecast/2.0 across the European box (~43–83°N, 25°W–35°E). Uses `altitudeM` (Open-Meteo elevation) when available so terrain affects the response.
- **`open_meteo`**: Global historical (archive API) and forecast (forecast API). The fallback when Met.no is out of region or returns nothing.

## Deploy

Production runs on k3s via **Flux** ([`jaakkos/tyomies-deploy`](https://github.com/jaakkos/tyomies-deploy) `apps/fjelllift/`). See [`docs/deploy.md`](./docs/deploy.md).

Summary:

- Green CI on `main` publishes `ghcr.io/jaakkos/wind-sport-planner:<sha>`; nothing deploys automatically.
- To ship, run **Actions → Deploy production** (optionally with a SHA). It retags that image as `:production`; Flux picks it up and rolls the app within a few minutes.
- Rollback: run Deploy production with the previous SHA.
- PostGIS is a CloudNativePG cluster; migrations run at container start (`scripts/migrate-db.mjs`).
- Public URL: **https://fjelllift.com**

PostGIS and **citext** are created by the initial Prisma migration (`createExtension`).

## API summary

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/map/bundle` | GeoJSON practice areas for active sport |
| GET/POST | `/api/practice-areas` | List / create area (`name` optional, ≤120 chars; shown on map) |
| PATCH | `/api/practice-areas/[id]` | Update `name`, `geojson`, `sports`, `labelPreset`, `windSectors`, `optimalWindFromDeg`, etc. |
| DELETE | `/api/practice-areas/[id]` | Remove area |
| GET | `/api/experiences?sport=` | List session experiences (optional sport filter) |
| POST | `/api/experiences` | Log experience: `practiceAreaId`, `sport`, `occurredAt`, `sessionSuitability` — fills archive wind at area centroid |
| DELETE | `/api/experiences/[id]` | Remove an experience |
| GET/POST | `/api/routes` | List / add saved routes of the signed-in user |
| PUT/PATCH/DELETE | `/api/routes/[id]` | Replace a saved route / set `isPublic` / delete it |
| GET | `/api/public-routes`, `/api/public-routes/[publicId]` | List other people’s public routes / read one. No sign-in needed |
| GET | `/api/forecast/rank` | Rank areas for `sport` + `at`; optional `optimalWindHalfWidthDeg` (5–90) scales direction match vs each area’s saved optimal / sectors. Forecast source in `breakdown.providerId`: `met_no` (Europe box, terrain via `altitudeM`) or `open_meteo`. `wind.visibilityM` when present (Open-Meteo) — not used in score |
| GET | `/api/elevation?lat=&lng=` | Point elevation (m AMSL) via Open-Meteo |

## Testing

The repo includes **three layers** so you can refactor dependencies and ship with confidence:

| Layer | Tool | What it covers |
|--------|------|----------------|
| **Unit** | [Vitest](https://vitest.dev/) | Pure logic: heuristics, weather router and providers (with `fetch` mocked). |
| **Functional** | Vitest + `vi.mock` | Next **Route Handlers** with mocked `auth` and Prisma — no running DB required for these files. |
| **End-to-end** | [Playwright](https://playwright.dev/) | Real browser against `next dev`: home page, login UI, `/map` redirect when logged out (needs `DATABASE_URL` + migrated DB for the map gate). |

### Commands

```bash
# Fast feedback (default for day-to-day / CI unit+functional)
npm run test

# Watch mode while coding
npm run test:watch

# Coverage report (HTML in ./coverage)
npm run test:coverage

# E2E — first time install browsers:
npm run playwright:install

# E2E — ensure Postgres is up and migrations applied; .env loaded via playwright.config (dotenv)
npm run test:e2e

# Everything (Vitest + Playwright)
npm run test:all
```

Config: [`vitest.config.mts`](vitest.config.mts), [`playwright.config.ts`](playwright.config.ts), specs under [`tests/`](tests/) and [`e2e/`](e2e/).

### CI & deploy

Workflow [`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on **push** / **pull_request** to `main` or `master`, and **workflow_dispatch**:

1. **PostGIS** service container  
2. `npm run db:migrate`  
3. **ESLint** → **Vitest with coverage** → **production `npm run build`**  
4. **Playwright** (Chromium + system deps) against `next dev`  

Artifacts: **coverage** (HTML under `coverage/`), and **playwright-report** on E2E failure.

**Deploy:** after green CI on `main`, run the **Deploy production** workflow ([`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)). Details: [`docs/deploy.md`](./docs/deploy.md).

## Licence

Application code is licensed under the [MIT License](LICENSE) (see `LICENSE`). Respect [Met.no / Yr](https://api.met.no/doc/TermsOfService) and [Open-Meteo](https://open-meteo.com/) terms for weather data use.
