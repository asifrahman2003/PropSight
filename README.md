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
- Saved markets dashboard (localStorage watchlist)
- Typed frontend API service contract for `/markets`, `/market/:id`, `/compare`, and `/insights`
- Loading and error states on API-backed pages

## Project Structure

```txt
backend/
  app.py
  requirements.txt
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

Backend: `http://127.0.0.1:5000/health`

## API Endpoints

- `GET /health`
- `GET /markets`
- `GET /markets?q=phoenix`
- `GET /market/<market_id>`
- `POST /compare` with `{ "marketIds": ["phoenix-az", "dallas-tx"] }`
- `GET /insights?marketId=phoenix-az`

## Build

```bash
npm run build
```

## Notes

- Data is currently in-memory and intentionally structured for later database integration.
- Set `VITE_API_BASE_URL` to point the frontend at a Flask backend. Without it, the API service falls back to mock data.
- Flask is ready for data ingestion, analytics, and optional ML forecasting in later iterations.
