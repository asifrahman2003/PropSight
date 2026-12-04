# PropSight

[![CI](https://github.com/asifrahman2003/PropSight/actions/workflows/ci.yml/badge.svg)](https://github.com/asifrahman2003/PropSight/actions/workflows/ci.yml)

PropSight is a React-based PropTech analytics platform for exploring U.S. housing markets, comparing rental and price trends, and evaluating investment scenarios.

## Tech Stack

- React 19 + Vite + TypeScript
- Tailwind CSS (Vite plugin setup)
- React Router
- Recharts
- Framer Motion
- Leaflet
- Flask backend
- SQLite persistence

## Current MVP Frontend Scope

- Market search by city, metro, county, or ZIP
- Landing page with product positioning and quick search
- Explore markets page with reusable market cards
- Market details dashboard with:
  - core stat cards
  - home value and rent history since 2000 (rent since 2015), with 1Y/5Y/10Y/All ranges
  - rent burden and rental vacancy (Census ACS snapshot)
  - rule-based insight badges
- Deal Finder: ranks all 342 cities by cash-on-cash return, cash flow, or cap
  rate for a typical home at today's mortgage rate, using each city's real
  rental vacancy and property tax rate; filters by price, state, and minimum
  return, and opens any result in the calculator
- Ask PropSight: an AI analyst (Claude Haiku 5.5) that answers questions by
  calling PropSight's own data tools, cites the source of every figure, and
  links each city it names; visitors can try it without an account
- Compare markets page (2 to 4 markets side-by-side)
- Leaflet map with pan/zoom, market markers, coordinates, and GeoJSON-style features
- Investment calculator page:
  - monthly cash flow
  - cap rate
  - gross rent multiplier
  - cash-on-cash return
- Account registration, login, logout, and persistent bearer sessions
- Saved markets dashboard with guest localStorage and authenticated SQLite sync
- Three-month market forecast baseline
- Typed frontend API service contract for market, forecast, auth, and watchlist routes
- Loading and error states on API-backed pages

## Project Structure

```txt
backend/
  app.py
  database.py
  forecasting.py
  ingest_data.py
  ingestion/
  requirements.txt
  tests/
src/
  components/
    charts/
    layout/
    market/
    shared/
  context/
  data/
  pages/
  services/
  types/
  utils/
```

## Run Locally

```bash
npm install
npm run dev
```

## Run With Flask API

One-time setup:

```bash
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements.txt
```

Start the API and the frontend together (Ctrl+C stops both):

```bash
npm run dev:all
```

Or run them separately: `npm run dev:api` in one terminal and `npm run dev` in
another.

Frontend: `http://127.0.0.1:5173/`

Backend: `http://127.0.0.1:5050/health`

During local development, Vite proxies `/api` requests to Flask on port `5050`. If Vite selects a different frontend port, always open the URL
printed by the newest terminal process.

### Backend environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `PROPSIGHT_PORT` | `5050` | Port Flask listens on |
| `PROPSIGHT_DEBUG` | off | Set to `1` for the Werkzeug debugger and auto-reload. `npm run dev:api` sets it; never enable it on a public server. |
| `PROPSIGHT_ALLOWED_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated origins allowed to call the API from a browser |
| `PROPSIGHT_TRUST_PROXY` | off | Set to `1` behind a hosting proxy so rate limits use the visitor's IP |
| `PROPSIGHT_DB_PATH` | `backend/propsight.db` | SQLite database file |
| `PROPSIGHT_SIGNUPS_PER_HOUR` | `10` | Sign-ups allowed per IP address per hour |
| `ANTHROPIC_API_KEY` | unset | Enables the AI analyst; without it `/agent/chat` returns 503 |
| `PROPSIGHT_AGENT_DAILY_LIMIT` | `20` | AI analyst questions per signed-in user per day (UTC) |
| `PROPSIGHT_AGENT_GLOBAL_DAILY_LIMIT` | `200` | AI analyst questions per day for all users combined |
| `PROPSIGHT_AGENT_GUEST_DAILY_LIMIT` | `3` | Questions per visitor per day without an account (by hashed IP; `0` requires sign-in) |
| `PROPSIGHT_AGENT_GUEST_POOL_DAILY_LIMIT` | `30` | Questions per day for all guests combined |
| `PROPSIGHT_AGENT_MODEL` | `claude-haiku-5-5` | Model the analyst uses |
| `PROPSIGHT_AGENT_EFFORT` | `medium` | Reasoning effort (`low`, `medium`, `high`) |

Sign-in is rate limited: 5 failed attempts per email or 20 per IP address in 15
minutes, and 10 sign-ups per IP address per hour. Limits are kept in memory, so
they apply per process and reset when the server restarts.

## API Endpoints

- `GET /health`
- `GET /data-sources`
- `GET /indicators` (latest 30-year mortgage rate)
- `GET /overview` (home-page headline figures: medians, yield distribution, forecast track record)
- `GET /indicators/history` (monthly 30-year mortgage rate since 1971)
- `GET /forecast/accuracy` (latest backtest of the forecast against history)
- `GET /agent/status` (whether the AI analyst is available, questions left today)
- `POST /agent/chat` (signed in; `{"messages": [{"role": "user", "content": "..."}]}`,
  streams server-sent events: `text`, `tool`, `tool_done`, `error`, `done`)
- `GET /deals` (Deal Finder; optional `maxPrice`, `downPaymentPercent`,
  `mortgageRate`, `minCashOnCash`, `state`, `sort` = `cashOnCash` | `cashFlow` |
  `capRate`, `limit`, `insurancePercent`, `maintenancePercent`)
- `POST /auth/register`
- `POST /auth/login`
- `GET /auth/me`
- `POST /auth/logout`
- `GET /markets`
- `GET /markets?q=phoenix`
- `GET /market/<market_id>`
- `GET /market/<market_id>/history` (full monthly Zillow home value and rent series)
- `POST /compare` with `{ "marketIds": ["phoenix-az", "dallas-tx"] }`
- `GET /insights?marketId=phoenix-az`
- `GET /forecast?marketId=phoenix-az&months=3`
- `GET /saved-markets`
- `POST /saved-markets`
- `DELETE /saved-markets/<market_id>`

Authenticated routes use `Authorization: Bearer <token>`.

## AI Analyst

`/ask` is a chat with an AI analyst built on the Claude API. The agent loop is
written out in [backend/analyst.py](backend/analyst.py): Claude decides which
tools to call, the server runs them, and the answer streams to the browser
over server-sent events, with each tool call shown as it happens.

- **Tools** ([backend/analyst_tools.py](backend/analyst_tools.py)) wrap existing
  app functions: search and rank markets, market detail, compare, Deal Finder,
  an investment scenario, forecast with backtested accuracy, the mortgage rate,
  and data freshness. Each returns compact JSON with a source and date for
  every figure, and validates its own input.
- **Grounding:** the system prompt requires every number to come from a tool
  result and to be cited; tool results are treated as data, not instructions.
- **Cost control:** Claude Haiku 5.5 with prompt caching (about $0.002 per
  question), daily question caps (3 per guest by hashed IP, 20 per account,
  a shared guest allowance, and an all-user cap), and a budget of 12 lookups
  per answer, after which the analyst must answer with the data it has. Each
  answer's cost is recorded in `agent_usage`.
- **Saved examples:** `npm run record:examples` asks the suggested questions
  once and saves the real answers to `src/data/analystExamples.json`, so the
  suggestion cards answer instantly without using anyone's questions.
- **Tests** use a scripted fake client, so they run offline at no cost.

Set `ANTHROPIC_API_KEY` to enable it; see the environment variables above.

## Data And Tests

```bash
npm run seed:api
npm run test:api
npm run ingest:api -- summary
```

`npm run seed:api` only adds seed markets that are missing, so it is safe to run
on a database with real data and saved markets. `npm run seed:api -- --reset`
deletes every market first, which also deletes all users' saved markets.

The ingestion CLI includes adapters for local Zillow Research CSV files, Census
ACS place profiles, and HUD Fair Market Rent responses.

The catalog contains every U.S. city with 100,000+ residents that Zillow
tracks (342 markets). Each one has Zillow home values and rents, Census
coordinates and population, and Census ACS rental vacancy and rent burden.
Markets without ACS data explicitly expose rental vacancy and rent burden as
unavailable instead of substituting synthetic values.

To stage Zillow Research home-value and rent exports, then promote matching
city/state regions into the dashboard catalog:

```bash
npm run ingest:api -- zillow --csv /path/to/zhvi.csv --metric zhvi --regions Phoenix:AZ,Tucson:AZ,Dallas:TX,Atlanta:GA --replace
npm run ingest:api -- zillow --csv /path/to/zori.csv --metric zori --regions Phoenix:AZ,Tucson:AZ,Dallas:TX,Atlanta:GA --replace
npm run ingest:api -- census-place --state-fips 04 --place-fips 55000 --year 2024
npm run ingest:api -- hud-fmr --zip 85003 --year 2026
npm run ingest:api -- summary
npm run ingest:api -- promote
```

To add dashboard-ready markets from downloaded Zillow and Census files:

```bash
npm run ingest:api -- catalog \
  --zhvi /path/to/city-zhvi.csv \
  --zori /path/to/city-zori.csv \
  --gazetteer /path/to/place-gazetteer.txt \
  --population /path/to/sub-est2025.csv \
  --limit 25
```

### Adding cities

```bash
npm run catalog:expand                              # every city with 100,000+ people
npm run catalog:expand -- --min-population 50000    # lower the cutoff
npm run catalog:expand -- --dry-run                 # list what would be added
```

A city qualifies when Zillow has current home values and rents for it and the
Census has its coordinates and population estimate. Census and Zillow spell
some cities differently ("Nashville-Davidson metropolitan government" vs
"Nashville", "St. Paul" vs "Saint Paul"); `backend/ingestion/names.py` matches
them. Existing markets are left unchanged, and a full refresh runs afterwards
so new cities get every metric.

### Forecast accuracy

`npm run backtest` replays every market's Zillow history since 2019: each
month, the 3-month forecast is made from only the data available then and
compared with what Zillow later reported, alongside a naive "no change"
forecast. The refresh runs it automatically. Results are served at
`GET /forecast/accuracy`, shown on the Methodology page, and each market's own
3-month error appears next to its forecast. Markets whose rent index moved 15%+
in a year, or whose forecast error is 3x the typical market's, get a data note.

The forecast carries the average of the last three monthly changes forward:
at full strength for home values and half strength for rents. Half strength
was chosen on 2019-2023 data and checked on 2024-2026 data the choice never
saw (rent 3-month error 1.25% vs 1.52% at full strength).

### Refreshing data

To refresh every market already in the catalog, run:

```bash
npm run refresh:data              # download, check, and apply
npm run refresh:data -- --dry-run # download and check only; change nothing
```

| Source | Provides | Updated | Key |
| --- | --- | --- | --- |
| Zillow Research ZHVI / ZORI | Home values, rents, growth, 12-month trends (by city) | Monthly | None |
| Zillow Research metro data | Days to pending, share of listings with price cuts, sale-to-list ratio (each city shows its metro's) | Monthly | None |
| U.S. Census Population Estimates | City population (July 1) | Yearly | None |
| U.S. Census ACS 5-year | Rental vacancy rate (every city), fallback rent burden and property tax | Yearly | `CENSUS_API_KEY` |
| U.S. Census ACS 1-year | Current rent burden and property tax, plus yearly history since 2015 (cities of 65,000+) | Yearly | `CENSUS_API_KEY` |
| Freddie Mac PMMS (publisher's CSV; FRED copy as fallback) | 30-year fixed mortgage rate (calculator default, `GET /indicators`) | Weekly | None |

Get a free Census key at <https://api.census.gov/data/key_signup.html> and
export it as `CENSUS_API_KEY`. Without it the ACS step is skipped (the run
still succeeds) and rental vacancy and rent burden show as "Not available".

The refresh keeps only the rows for catalog cities and runs quality checks
before writing anything. If any check fails, the database is left unchanged
and the command exits with status 1. Each run is recorded and shown on the
Data Sources page.

Rent burden and property tax use the newest 1-year survey (2025), which is
more current than the 5-year survey's 2020-2024 average. Rental vacancy stays
on the 5-year survey for every city: the 1-year survey publishes vacancy detail
for only about a third of these cities, and mixing vintages would make cities
incomparable. Each market page charts its yearly 1-year history; 2020 is
missing because the Census did not publish it.

How the Census-derived metrics are calculated:

- **Rental vacancy rate** = vacant units for rent / (renter-occupied units +
  vacant units for rent + rented-but-unoccupied units).
- **Rent burden** = median gross rent as a percentage of household income for
  renter households (Census table B25071). Above 30% is considered
  rent-burdened; Census tops the measure out at 50%.

| Check | Blocks the refresh when |
| --- | --- |
| Coverage | Fewer than 90% of catalog cities are in the new file |
| Truncation | The new file has under 80% of the rows currently staged |
| Value range | A city's latest home value, rent, population, income, or rental vacancy is outside plausible bounds |
| Monthly jump | A city's latest value moved more than 20% in one month |
| Freshness | Never blocks; data older than 4 months is reported as a warning |

Set `CENSUS_API_KEY` before Census ingestion. Set `HUD_API_TOKEN` before HUD
ingestion, or pass the corresponding `--api-key` / `--token` option directly.

Zillow promotion requires both home-value and rent observations for a matching
geocoded catalog market. Census ACS supplies rental vacancy and rent
burden; Census Population Estimates supply population. HUD FMR contributes a two-bedroom rent
benchmark matched through a market's sample ZIP codes. Promotion preserves
metrics that are not represented by the incoming source.

## Deploy

PropSight runs for free on three services: the React frontend on
[Vercel](https://vercel.com) (`vercel.json`), the Flask API on
[Render](https://render.com) (`render.yaml`), and data in
[Neon](https://neon.com) Postgres. Locally it still uses SQLite unless
`DATABASE_URL` is set.

1. **Create the database.** In Neon, create a project in the AWS US West 2
   (Oregon) region, close to Render's default region. Copy its connection
   string (`postgresql://...?sslmode=require`).
2. **Load the data** from your machine (takes under a minute):

   ```bash
   export DATABASE_URL='postgresql://...'   # the Neon connection string
   npm run seed:api
   npm run catalog:expand                   # needs CENSUS_API_KEY
   ```

3. **Deploy the API.** In Render choose **New > Blueprint**, connect this
   GitHub repository, and enter:

   | Variable | Value |
   | --- | --- |
   | `DATABASE_URL` | the Neon connection string |
   | `PROPSIGHT_ALLOWED_ORIGINS` | the Vercel URL, e.g. `https://propsight.vercel.app` |

4. **Point the frontend at it.** In the Vercel project, add the environment
   variable `VITE_API_BASE_URL` = the Render API URL (e.g.
   `https://propsight-api.onrender.com`) and redeploy. Until this is set, the
   Vercel site shows the built-in offline demo data.
5. **Check it:** open `<API URL>/health`, then the Vercel site, including a
   deep link such as `/market/miami-fl` (served by the `vercel.json` rewrite).
6. **Turn on the weekly refresh.** In GitHub, open **Settings > Secrets and
   variables > Actions** and add the repository secrets `DATABASE_URL` (the
   Neon string) and `CENSUS_API_KEY`. The `Refresh market data` workflow then
   runs every Friday (or on demand from the Actions tab), and each run's
   sources, row counts, and any warnings appear in its job summary. Until the
   secret exists the workflow skips with a notice. A failed quality check
   leaves the live data unchanged and fails the run, which GitHub emails you
   about. GitHub pauses scheduled workflows after 60 days without repository
   activity; re-enable it from the Actions tab if that happens.

Free-plan behavior: the API sleeps after 15 minutes without traffic, and the
first request afterwards takes about a minute. Never commit `DATABASE_URL`.

Backend tests run on SQLite by default; set `DATABASE_URL` to run them on
Postgres (CI does both). Each test gets its own throwaway schema.

## Build

```bash
npm run build
```

## Notes

- Curated demo markets, users, sessions, watchlists, and source observations are stored in SQLite.
- Set `VITE_API_BASE_URL` to point the frontend at a Flask backend. Without it, the API service falls back to mock data.
- Passwords are hashed with Werkzeug and only hashes of bearer session tokens are persisted.
- The next data milestone is promoting ingested public observations into a broader production market catalog.
