# PropSight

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
  - rent vs home value trend chart
  - affordability and vacancy chart
  - rule-based insight badges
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

```bash
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements.txt
npm run dev:api
```

In a second terminal:

```bash
npm run dev:frontend:api
```

Frontend: `http://127.0.0.1:5173/`

Backend: `http://127.0.0.1:5050/health`

During local development, Vite proxies `/api` requests to Flask on port `5050`.
Both `npm run dev` and `npm run dev:frontend:api` therefore use the same API
configuration. If Vite selects a different frontend port, always open the URL
printed by the newest terminal process.

## API Endpoints

- `GET /health`
- `GET /data-sources`
- `POST /auth/register`
- `POST /auth/login`
- `GET /auth/me`
- `POST /auth/logout`
- `GET /markets`
- `GET /markets?q=phoenix`
- `GET /market/<market_id>`
- `POST /compare` with `{ "marketIds": ["phoenix-az", "dallas-tx"] }`
- `GET /insights?marketId=phoenix-az`
- `GET /forecast?marketId=phoenix-az&months=3`
- `GET /saved-markets`
- `POST /saved-markets`
- `DELETE /saved-markets/<market_id>`

Authenticated routes use `Authorization: Bearer <token>`.

## Data And Tests

```bash
npm run seed:api
npm run test:api
npm run ingest:api -- summary
```

The ingestion CLI includes adapters for local Zillow Research CSV files, Census
ACS place profiles, and HUD Fair Market Rent responses.

The active development catalog contains 26 geocoded U.S. city markets backed by
Zillow city histories, Census Gazetteer coordinates, and 2025 Census population
estimates. Markets without ACS enrichment explicitly expose vacancy and
affordability as unavailable instead of substituting synthetic values.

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

For a repeatable refresh of every market already in the catalog, use:

```bash
npm run refresh:zillow
```

This downloads Zillow's official city-level ZHVI and ZORI exports to a temporary
directory, filters them to catalog city/state pairs, replaces the corresponding
staging rows, promotes the new values, and removes the temporary downloads.

Set `CENSUS_API_KEY` before Census ingestion. Set `HUD_API_TOKEN` before HUD
ingestion, or pass the corresponding `--api-key` / `--token` option directly.

Zillow promotion requires both home-value and rent observations for a matching
geocoded catalog market. Census ACS enriches population, vacancy, and an
income-to-rent affordability index. HUD FMR contributes a two-bedroom rent
benchmark matched through a market's sample ZIP codes. Promotion preserves
metrics that are not represented by the incoming source.

## Build

```bash
npm run build
```

## Notes

- Curated demo markets, users, sessions, watchlists, and source observations are stored in SQLite.
- Set `VITE_API_BASE_URL` to point the frontend at a Flask backend. Without it, the API service falls back to mock data.
- Passwords are hashed with Werkzeug and only hashes of bearer session tokens are persisted.
- The next data milestone is promoting ingested public observations into a broader production market catalog.
