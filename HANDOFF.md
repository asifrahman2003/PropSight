# PropSight redesign — handoff for Claude Code

**Visual reference (all pages, desktop + mobile):** https://claude.ai/code/artifact/79fceaa8-68cc-4537-8433-6fd8612af8fc

The live site (prop-sight-amber.vercel.app) is **Vite + React + Tailwind + React Router**, with lucide-style icons. These files are written for that stack. The repo was private when this was written, so check the paths and data hooks against the real code.

---

## 1. Prompt to paste into Claude Code

> Restyle PropSight to the new "instrument panel" design in `propsight-redesign/`, which I've copied into the repo root.
> Read `propsight-redesign/HANDOFF.md` first. It has the design rules, a file map and page-by-page specs.
>
> 1. Install `lucide-react` and `react-router-dom` if they aren't already dependencies. Add the Geist font link (section 2) to `index.html`.
> 2. Copy `propsight-redesign/src/*` into `src/`, keeping the folder structure. Import `styles/propsight-theme.css` once, after the Tailwind CSS.
> 3. Replace the current navbar and footer with `components/layout/Navbar.tsx` and `Footer.tsx` in the root layout. Wire `onOpenSearch` to the existing search and `onAsk` to the existing Ask PropSight feature.
> 4. Rebuild the Home page from `pages/Home.example.tsx`, using the app's real data hooks in place of the `declare function` stubs.
> 5. Rebuild Explore using `components/explore/MarketTable.tsx` + `CompareTray.tsx`.
> 6. Rebuild Calculator using `components/ui/primitives.tsx` (`FieldSection`, `Field`) and `components/calculator/CalculatorResults.tsx`. Keep the existing math. Initialise the rate from live PMMS data **before** first render so results don't jump.
> 7. Restyle Compare, Map, Deals, the market dashboard, Saved, Sign in and the text pages, following section 5. Use only the primitives and tokens; no new colours.
> 8. Remove the old dark theme (`bg-black`, `zinc-*`, `white/10`, the grid-shell background).
> 9. Run the build and lint, fix type errors, and check every route at 390px, 768px and 1440px wide.
>
> The repo may use plain `.jsx`. If so, convert the `.tsx` files by removing the types. Keep all existing routes, data fetching and business logic. Change the presentation only.

---

## 2. Fonts

Add to `index.html` `<head>`:

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500;600&display=swap" rel="stylesheet">
```

Also update `<title>` to something descriptive, e.g. `PropSight — U.S. Housing Market Intelligence`. Give each route its own title too.

---

## 3. Design rules (keep these consistent)

| Token | Value | Use |
|---|---|---|
| `--ps-bg` | `#ECEBE7` | Page background |
| `--ps-surface` | `#F6F5F2` | Cards, panels, navbar |
| `--ps-field` | `#FFFFFF` | Inputs, highlighted rows |
| `--ps-ink` | `#141414` | Text, 1px structural borders, dark bands |
| `--ps-ink-2` | `#3D3C39` | Body copy |
| `--ps-muted` | `#55534E` | Labels, captions |
| `--ps-line` | `#D3D1CB` | Hairlines inside panels |
| `--ps-accent` | `#FF5A1F` | **The only accent**: primary CTA, active nav underline, live dots, gauges, the leading value |
| `--ps-pos` / `--ps-neg` | `#1E6E43` / `#A8321D` | Positive / negative change on light backgrounds |

- **Type:** Geist for UI and headlines (600 weight, tight tracking `-0.03em` to `-0.045em`). **Geist Mono for every number**, data label and eyebrow (`.ps-mono`, `.ps-eyebrow`).
- **Shape:** square corners everywhere (no rounding). Use 1px `--ps-ink` borders for structure and `--ps-line` inside panels. No shadows, except the floating compare tray.
- **Panel pattern:** a bordered box with a mono uppercase header strip (`Panel` primitive). Data cells sit in grids with hairline dividers, and **grids are always full** — no empty cells.
- **Orange CTA buttons use ink text** (`#141414` on `#FF5A1F`), never white.
- **Changes:** arrow + value, e.g. `▲ 3.9%` / `▼ 0.8%`, coloured pos/neg.
- **Touch targets ≥ 44px.** Focus ring: `.ps-focus` (2px orange outline).
- **Loading:** use skeletons that are the same size as the final content (`MarketCardSkeleton`). Never replace a section with a spinner.

---

## 4. File map

```
src/
  styles/propsight-theme.css        tokens + .ps-sans / .ps-mono / .ps-eyebrow / .ps-focus / .ps-sr-only
  lib/format.ts                     fmtUSD, fmtPct, fmtChange, changeColor, breakEvenRent
  components/
    ui/primitives.tsx               Container, PageHeader, Panel, StatTile, Gauge, LiveDot,
                                    Button, ButtonLink, Chip, Segmented, Field, FieldSection, Prose
    layout/Navbar.tsx               ticker strip + bar + full-screen mobile menu (⌘K, Esc, scroll lock)
    layout/Footer.tsx               dark footer, 3 link columns, oversized wordmark
    home/MarketCard.tsx             equal-height market card + skeleton
    home/HomeSections.tsx           Hero (+ rate readout sparkline), FeaturedMarkets, Workflow,
                                    MetricsIndex, CtaBand, SectionHeader
    explore/MarketTable.tsx         sortable-ready table with compare checkboxes (max 4)
    explore/CompareTray.tsx         sticky bottom compare bar
    calculator/CalculatorResults.tsx  cash-flow headline, outflow bar, 6 KPI tiles, actions
  pages/Home.example.tsx            how Home is composed
```

The Navbar routes match the live site. **Saved** points at `/dashboard`; change it if that route is wrong.

---

## 5. Page-by-page specs (see the canvas artboard for each)

Every page has the same frame: `Navbar` → `<main>` inside `Container` with `py-14` → `Footer`. Each page starts with a `PageHeader` (eyebrow, h1 at 56px desktop / 38px mobile, lede).

### Home — artboard "Home — desktop" / "Mobile — Home"
Hero on the left (eyebrow, h1, lede, search with an orange submit button, "Try" chips). The **rate readout panel** sits on the right: big mono rate, PMMS caption, sparkline, and a 2-cell footer showing market count and metric count. Below come Featured markets (3 equal cards), Workflow (4 numbered steps), Metrics index (3 groups × 4, codes M-01…M-12), and a dark CTA band.

### Explore — artboard "Explore — desktop"
`PageHeader` with the big mono market count on the right. The toolbar panel has a search row, a `Segmented` Table | Cards | Map switch, and filter buttons plus sort below. Then `MarketTable`. The `CompareTray` appears once 1 or more markets are ticked, and enables Compare at 2 or more.

### Calculator — artboard "Calculator — desktop" / "Mobile — Calculator"
On the left, a form with four `FieldSection`s: 01 Property (price, down %), 02 Financing (rate with a "Today's 30-yr average · PMMS" helper, term), 03 Income (rent, vacancy), 04 Expenses (tax, insurance, maintenance; `cols={3}`). On the right is `CalculatorResults`.
**Mobile:** the results card stays pinned at the top (cash flow + Cap/CoC/GRM). The inputs are split into tabs (Property / Loan / Income / Costs), with a bottom bar holding "Next" and "Save scenario".

### Compare — artboard "Compare — desktop"
- **Picker panel:** a header with "SELECTED n / 4" and a city search. Selected markets are dark `Chip`s with ×, followed by suggestion chips.
- **Spec table:** dark header row with market names and codes, metric rows, and the leading value in each row gets a white cell plus an orange `LEADS` tag. "Show all 12 metrics" expands the table.
- **Two chart panels:** home growth as a diverging horizontal bar around 0, and rent-to-price as horizontal bars on a 0–10% scale. The highest bar is orange and the rest are ink. These replace the current vertical bar charts.

### Map — artboard "Map — desktop"
One bordered shell. On the left, the map with a toolbar (a `Segmented` layer switch for Rent-to-price / Rent growth / Rental vacancy / Rent burden, and square +/− zoom buttons).
- **Map style:** use a light, minimal basemap (e.g. CARTO Positron or a light Mapbox style with labels muted).
- **Markers:** square instead of round, on a 3-step scale: `#DAD8D2` (low), `#141414` (mid), `#FF5A1F` (high).
- **Selected marker:** shows a dark callout with the value and an "Open dashboard →" link.
- **Legend:** a white box at the bottom-left.

The right sidebar has an "Active layer" explainer and a ranked list (rank, name, coordinates, value). The selected row gets a white background and an orange inset bar.

### Deals — artboard "Deals — desktop"
- **01 Assumptions panel:** a 3×2 grid of `Field`s (max price, down %, rate defaulting to today's average, min CoC, state, rank-by). Below it, a hint on the left and an orange "Find deals →" button on the right.
- **02 Financing context:** stats on the left (latest, range high, range low) and the PMMS chart on the right, with a dashed orange "today" line and a `Segmented` 1Y/5Y/10Y/All switch.
- **03 Results:** a dark header strip and a table with these columns: Rank, Market, Home price, Rent, Cash flow/mo, Cap rate, CoC. Before the finder is run, show skeleton rows with a centred prompt card.

### Market dashboard — artboard "Market dashboard — desktop"
- **Top:** breadcrumb, a 72px market name with the metro beneath it, and actions on the right (Save, Add to compare, and an orange "Underwrite a home here →").
- **KPI strip:** 4 cells. The rent-to-price cell is inverted (dark, with an orange value and a gauge).
- **Trend panel:** rent vs home value with a legend and a range switch.
- **"All 12 signals":** a 4×3 grid of mono values with M-codes.
- **Two next-step panels:** Underwrite (dark), which opens the calculator pre-filled, and Compare.

### Saved — artboard "Saved — desktop"
`Segmented` tabs (Markets n / Scenarios n). If the user is signed out, show a dashed banner with a Sign in button.
- **Saved markets panel:** one row per market (name/metro, 4 mono stats, Open, ×). A "Compare both/all →" button sits in the header.
- **Scenarios:** cards with a code, rate, purchase summary, cash flow, and Cap/CoC/GRM, plus a dashed "New scenario" tile.

### Sign in — artboard "Sign in — desktop"
Split screen. On the left: logo, "← Back to site", then a centred 420px form (email, password with a forgot link, a dark Sign in button, a divider, and "Create a free account" as an outline button). On the right: a dark readout panel with the live rate, market and metric counts, and the source line. On mobile, hide the right panel.

### Data sources / Methodology / Privacy / Terms — artboard "Text page template"
All four use one template:
- **Header:** eyebrow `RESOURCES · DOC-0n` (or `LEGAL · …`), h1, lede, and a "Last updated" mono line.
- **Left:** an "On this page" table of contents with numbered links. The active item is orange.
- **Right:** `Prose`, max width 68ch. Formulas go in a `Panel` with mono text and a worked example. Notes go in a bordered box.

---

## 6. Fixes from the review that this redesign covers
- Featured cards are equal height (`min-h` on the title block + grid).
- No spinner-only sections — skeletons are the same size as the content.
- Every calculator grid is full, and break-even rent is added.
- The rate is labelled as today's PMMS average. Initialise it before render so values don't jump.
- Low-contrast helper text is gone; all text meets 4.5:1.
- Each page gets a descriptive `<title>`.
