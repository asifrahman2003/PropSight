# PropSight

[![CI](https://github.com/asifrahman2003/PropSight/actions/workflows/ci.yml/badge.svg)](https://github.com/asifrahman2003/PropSight/actions/workflows/ci.yml)
[![Refresh market data](https://github.com/asifrahman2003/PropSight/actions/workflows/refresh-data.yml/badge.svg)](https://github.com/asifrahman2003/PropSight/actions/workflows/refresh-data.yml)

**Housing market intelligence for 342 U.S. cities, with an AI analyst that shows its work.**
Compare cities, track price and rent history, find markets that cash-flow at today's
mortgage rate, and ask questions answered only from the underlying data.

**Live:** https://prop-sight-amber.vercel.app · **Status:** v0.9 public beta

![PropSight home page](docs/screenshots/home.png)

## Highlights

- **Real public data, refreshed weekly.** Zillow home values and rents (city
  histories back to 2000), Zillow metro market speed, U.S. Census ACS and population
  estimates, and the Freddie Mac 30-year mortgage rate (back to 1971): about 246,000
  observations. A scheduled GitHub Actions job downloads and quality-checks them, and
  writes nothing unless every check passes, so a bad file never reaches the site.
- **An AI analyst with visible grounding.** Claude Haiku 5.5 answers through ten
  data tools; every figure is cited with its source and date, and each lookup is shown
  as it runs, and charts are drawn from the database inside the answer. An eval suite
  of 24 questions graded against the database scores **24/24** (see
  [AI analyst evals](#ai-analyst-evals)).
- **A forecast that is measured, not just shown.** Every 3-month forecast is
  backtested against what actually happened and compared with a naive "no change"
  guess; the results are published on the site.
- **Deal Finder.** Ranks every city by cash flow, cap rate or cash-on-cash return at
  today's rate, using each city's own vacancy and property tax rate.

| Market pulse | Ask PropSight |
|---|---|
| ![Market pulse](docs/screenshots/market-pulse.png) | ![AI analyst](docs/screenshots/ask.png) |
| **Market dashboard** | **Market map** |
| ![Market dashboard](docs/screenshots/market.png) | ![Market map](docs/screenshots/map.png) |

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS 4, React Router, Recharts
  (charts), Leaflet with OpenStreetMap tiles (map), react-markdown
- **Backend:** Python 3.14, Flask, gunicorn; Postgres (Neon) in production, SQLite
  locally, through one database layer
- **AI:** Claude Haiku 5.5 via the Anthropic API: a hand-written streaming tool-use
  loop, prompt caching, per-visitor and global usage caps
- **Data pipeline:** GitHub Actions (weekly), quality checks, forecast backtest
- **Hosting:** Vercel (site, with cookieless Web Analytics), Render (API), Neon (database)
- **Testing:** 113 backend tests on SQLite and Postgres in CI, TypeScript, ESLint,
  and the AI analyst evals

## Architecture

```mermaid
flowchart LR
  Browser["Browser<br/>React single-page app<br/>(Vercel)"]
  API["Flask API<br/>(Render)"]
  DB[("Postgres<br/>(Neon)")]
  Claude["Claude Haiku 5.5<br/>(Anthropic API)"]
  Job["Weekly refresh<br/>(GitHub Actions)"]
  Sources["Zillow · U.S. Census<br/>Freddie Mac"]

  Browser -- "JSON over HTTPS<br/>answers streamed (SSE)" --> API
  API -- "SQL" --> DB
  API -- "tool-use loop" --> Claude
  Job -- "download" --> Sources
  Job -- "checked writes" --> DB
```

PropSight has three running parts that share one database:

1. **The site** is a static React app on Vercel. It never talks to the database or
   to Claude directly; everything goes through the API.
2. **The API** is a Flask app on Render. It serves market data, runs the Deal
   Finder, forecasts and calculator math, handles accounts, and hosts the AI
   analyst.
3. **The data refresh** is a weekly GitHub Actions job that downloads the public
   data, checks it and writes it to the database. The API only reads market data;
   it never downloads anything itself.

### Backend layers

| Layer | Files | Job |
| --- | --- | --- |
| Routes | `app.py` | Thin HTTP handlers: validate input, call a domain function, return JSON. Also CORS, gzip, rate limits and usage caps. |
| Domain logic | `forecasting.py`, `deal_finder.py`, `backtest.py`, `quality.py`, `analyst.py`, `analyst_tools.py` | The forecast, deal ranking, accuracy backtest, data checks and the AI analyst. Plain functions, tested without HTTP. |
| Data access | `database.py` | Every SQL query and the schema, in one place. |
| Database driver | `db_backend.py` | One interface over SQLite (local and tests) and Postgres (production), so the same code and tests run on both. |
| Ingestion | `ingestion/`, `refresh_data.py` | One parser per source (Zillow, Census, Freddie Mac); the refresh job that runs them. |

### How a data refresh works

1. **Download** each source file, with retries. If Freddie Mac's own file fails,
   the mortgage rate falls back to the FRED copy.
2. **Parse and stage.** Each parser turns its file into raw observations, kept
   only for cities in the catalog.
3. **Check.** `quality.py` checks coverage, truncated files, plausible ranges
   and one-month jumps (see [Data And Tests](#data-and-tests)). If any check
   fails, the run stops here and the database is left exactly as it was.
4. **Promote.** The staged observations are saved to `source_observations`, then
   copied into the tables the site reads (`markets`, `market_trends`,
   `market_yearly_stats`), each figure with its source and date in
   `market_metric_sources`.
5. **Backtest** the forecast against the new data, and record the run in
   `pipeline_runs`, which the Data sources page shows.

### How an AI answer works

1. The browser sends the question to `POST /agent/chat`. The API checks the
   visitor's daily allowance (by account, or by a hashed IP for guests).
2. `analyst.py` sends the question to Claude with ten tool definitions.
3. When Claude asks for a tool, the server runs it against the database. The
   tools call the same functions the rest of the API uses, so the analyst sees
   exactly the data the site shows.
4. Each lookup and then the answer stream back to the browser as server-sent
   events, so visitors watch the lookups happen.
5. The cost of each answer is recorded in `agent_usage`.

### Frontend structure

- **Pages** (`src/pages/`) are loaded on demand, one bundle per route, so the
  first visit downloads only the page it needs. After a new deploy, a page whose
  old bundle is gone reloads once instead of showing an error.
- **Services** (`src/services/`) hold every API call, typed, one file per area
  (markets, deals, auth, the analyst). Components never call `fetch` directly.
  Without an API URL set, the market services fall back to bundled sample data,
  so the site still runs on its own.
- **Context** (`src/context/`) holds the shared state: the signed-in user, saved
  markets (on the account, or in the browser for guests) and motion settings.
- **Components** are grouped by feature (`home/`, `explore/`, `charts/`, `map/`,
  and so on), with shared building blocks in `components/ui/`.

## Design Decisions

- **Every figure carries its source and date.** The database stores provenance
  next to each value, so the site, the API and the AI analyst can always say
  where a number came from and how current it is.
- **Raw data is kept separate from what the site serves.** Downloads land in
  staging and pass the checks before anything visitors see changes, so a broken
  upstream file can't reach the site.
- **One code path for two databases.** SQLite keeps local setup and tests to zero
  configuration; Postgres runs production. CI runs the full test suite on both.
- **The AI uses the app's own functions, and is graded by code.** The analyst
  can't reach data the site doesn't have, and the evals check its numbers against
  the database rather than asking another model whether they look right.
- **A simple forecast, measured honestly.** A recent-trend method, compared on
  held-out data with a "no change" guess, and the results are shown on the site
  rather than claimed.
- **Built for free-tier hosting.** The API can sleep when idle, so the site
  shows a "waking up" notice. Market lists return summaries by default,
  responses are gzipped, and the home page overview is cached.
- **Privacy by default.** Passwords and session tokens are stored only as
  hashes, guest quotas use a hashed IP that rotates daily, and secrets live only
  in the hosting dashboards and GitHub Secrets.

### Visual design

- **A small design system.** Colors, type and spacing are tokens in
  `src/styles/propsight-theme.css`, exposed to Tailwind. Pages are built from
  shared primitives (panels, stat tiles, buttons, segmented controls) in
  `src/components/ui/`, so they stay consistent.
- **An editorial, data-first look.** Warm paper background, black rules, numbers
  set in a monospace face so columns line up, and one orange accent saved for
  what matters (strong yields, the active item, the main action).
- **Motion with restraint.** Short reveals, button fills and chart draws, all
  turned off for visitors who ask their system for reduced motion.
- **Accessible.** Visible focus rings, labelled controls and landmarks, and
  layouts that hold from phone width up to wide desktops.

## Features

- **Home:** a market pulse of national medians, the rent-to-price distribution, and the
  forecast's track record
- **Explore:** search by city, state, county or metro ("Austin, TX" works); filter by
  state, price and yield; table or card view; pick markets to compare
- **Market dashboard:** 12 signals, each with its source and date; home value and rent
  history since 2000; a 3-month forecast with its backtested accuracy; yearly
  rent-to-income and vacancy from the Census; data notes for unusual figures
- **Compare:** up to four markets side by side, leaders tagged, shareable link, CSV export
- **Deal Finder** and **investment calculator** (cash flow, cap rate, cash-on-cash, GRM,
  break-even rent), with scenarios you can save
- **Map:** every market on a map, by rent-to-price, rent growth, vacancy or rent-to-income
- **Ask PropSight:** the AI analyst; try it without an account (3 questions a day)
- **Accounts:** saved markets synced to your account

## Project Structure

```txt
backend/
  app.py              API routes, CORS, gzip, rate limits, usage caps
  database.py         schema and every SQL query
  db_backend.py       one interface over SQLite and Postgres
  forecasting.py      3-month forecast
  backtest.py         forecast accuracy on held-out months
  deal_finder.py      cash flow, cap rate and cash-on-cash ranking
  quality.py          checks a refresh must pass before writing
  refresh_data.py     weekly refresh: download, check, promote
  analyst.py          AI analyst loop (Claude tool use, streamed)
  analyst_tools.py    the ten data tools the analyst can call, including charts
  evals.py            AI analyst evals graded against the database
  ingestion/          one parser per data source
  tests/              113 tests (SQLite locally, SQLite and Postgres in CI)
src/
  pages/              one file per route, loaded on demand
  components/
    ui/               design-system primitives and the document page template
    layout/           navbar, footer, scroll progress, back to top
    home/ explore/ market/ map/ calculator/ charts/ shared/
  context/            signed-in user, saved markets, motion settings
  services/           typed API calls, one file per area
  lib/ utils/         formatting, investment math, map layers, scenarios
  hooks/              shared React hooks
  styles/             design tokens (colors, type, spacing)
  data/               metric definitions, site text, saved analyst examples
  types/              shared TypeScript types
docs/screenshots/     README images
.github/workflows/    CI and the weekly data refresh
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
- `POST /agent/chat` (guests or signed in; `{"messages": [{"role": "user", "content": "..."}]}`,
  streams server-sent events: `text`, `tool`, `tool_done`, `error`, `done`)
- `GET /deals` (Deal Finder; optional `maxPrice`, `downPaymentPercent`,
  `mortgageRate`, `minCashOnCash`, `state`, `sort` = `cashOnCash` | `cashFlow` |
  `capRate`, `limit`, `insurancePercent`, `maintenancePercent`)
- `POST /auth/register`
- `POST /auth/login`
- `GET /auth/me`
- `POST /auth/logout`
- `GET /markets` (summaries; `?view=full` for every field)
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
  data freshness, and charts. Each returns compact JSON with a source and date
  for every figure, and validates its own input.
- **Charts:** `chart_history` draws home values, rents, rent-to-price or the
  mortgage rate over time for up to four cities, inside the answer. The model
  only chooses what to chart; the server reads every point from the database
  and sends the full series straight to the browser, while the model gets a
  short summary (start, latest, change, high, low). So a plotted value can't be
  invented, and a ten-year chart costs the model a few hundred tokens, not thousands.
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

### AI analyst evals

`npm run eval:analyst` ([backend/evals.py](backend/evals.py)) asks the live analyst 24
questions and grades each answer with code, not another model. Expected values are read
from the database at run time, so the suite stays valid after each weekly refresh.

| Checks | What it catches |
|---|---|
| The right figure appears, within rounding | Wrong or invented numbers |
| The source is named (Zillow, Census, Freddie Mac) | Uncited figures |
| At least one successful data lookup | Answers from memory |
| Every month cited appears in the lookup data | Wrong dates on right figures |
| Follow-up: "Where did that number come from?" | Lost provenance across turns |
| Trick questions decline; any dollar figure must come from a lookup | Hallucinated cities, off-topic requests |
| Charts show the asked-for measure, cities and years, and every point equals the database | Wrong or misleading charts |

Latest run: **24/24 passed** (facts 10/10, charts 3/3, rankings 2/2, screens 2/2,
forecast, comparison, calculation and follow-up 1/1 each, trick questions 3/3) for about
$0.03 in API cost. Results are saved to `backend/eval_results/latest.json` and shown on the
site's Methodology page.

The date check came from reading an early run: one answer dated October's Zillow
prices with the mortgage rate's December week, because the Deal Finder tool didn't
report its data month. The tool now returns each source's date, and the check keeps it
from coming back.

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
coordinates and population, and Census ACS rental vacancy and rent-to-income.
Markets without ACS data explicitly expose rental vacancy and rent-to-income as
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
| U.S. Census ACS 5-year | Rental vacancy rate (every city), fallback rent-to-income and property tax | Yearly | `CENSUS_API_KEY` |
| U.S. Census ACS 1-year | Current rent-to-income and property tax, plus yearly history since 2015 (cities of 65,000+) | Yearly | `CENSUS_API_KEY` |
| Freddie Mac PMMS (publisher's CSV; FRED copy as fallback) | 30-year fixed mortgage rate (calculator default, `GET /indicators`) | Weekly | None |

Get a free Census key at <https://api.census.gov/data/key_signup.html> and
export it as `CENSUS_API_KEY`. Without it the ACS step is skipped (the run
still succeeds) and rental vacancy and rent-to-income show as "Not available".

The refresh keeps only the rows for catalog cities and runs quality checks
before writing anything. If any check fails, the database is left unchanged
and the command exits with status 1. Each run is recorded and shown on the
Data Sources page.

Rent-to-income and property tax use the newest 1-year survey (2025), which is
more current than the 5-year survey's 2020-2024 average. Rental vacancy stays
on the 5-year survey for every city: the 1-year survey publishes vacancy detail
for only about a third of these cities, and mixing vintages would make cities
incomparable. Each market page charts its yearly 1-year history; 2020 is
missing because the Census did not publish it.

How the Census-derived metrics are calculated:

- **Rental vacancy rate** = vacant units for rent / (renter-occupied units +
  vacant units for rent + rented-but-unoccupied units).
- **Rent-to-income** = median gross rent as a percentage of household income for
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
geocoded catalog market. Census ACS supplies rental vacancy and
rent-to-income; Census Population Estimates supply population. HUD FMR contributes a two-bedroom rent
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

- Markets, users, sessions, saved markets and staged source data live in Postgres in
  production and SQLite locally.
- Set `VITE_API_BASE_URL` to point the frontend at the API. Without it, the site falls
  back to a small offline sample.
- Passwords are hashed with Werkzeug, and only hashes of session tokens are stored.
- JSON responses are gzip-compressed; the market list sends summaries (about 67 KB for
  all 342 cities).

Designed and built by [Asifur Rahman](https://iamasiff.com).
