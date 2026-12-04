/**
 * File: src/pages/ExploreMarketsPage.tsx
 * Author: Asifur Rahman
 * Purpose: Explore page: search, filter, sort and pick markets to compare.
 */

import { Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CompareTray } from '../components/explore/CompareTray'
import { MarketTable } from '../components/explore/MarketTable'
import { HomeMarketCard } from '../components/home/MarketCard'
import { ErrorState, LoadingState } from '../components/shared/AsyncState'
import { PageHeader, Segmented } from '../components/ui/primitives'
import { useWatchlist } from '../context/watchlist'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { MAX_COMPARE } from '../lib/compare'
import { marketsApi } from '../services/marketsApi'
import type { MarketSummary } from '../types/market'

// Rows revealed per "Load more" click. All matches are already in memory,
// so this only limits how many are rendered.
const PAGE_SIZE = 25

type View = 'table' | 'cards' | 'map'
type SortKey = 'rentToPrice' | 'homeValue' | 'rent' | 'homeGrowth' | 'population'

// Each sort reads one number from a market. Most sort high to low; home value
// and rent sort low to high, so the cheapest markets come first.
const SORTS: { value: SortKey; label: string; read: (m: MarketSummary) => number; ascending?: boolean }[] = [
  { value: 'rentToPrice', label: 'Rent-to-price ↓', read: (m) => m.metrics.rentToPriceRatio },
  { value: 'homeGrowth', label: 'Home growth ↓', read: (m) => m.metrics.homeGrowthYoY },
  { value: 'homeValue', label: 'Home value ↑', read: (m) => m.metrics.typicalHomeValue, ascending: true },
  { value: 'rent', label: 'Typical rent ↑', read: (m) => m.metrics.typicalRent, ascending: true },
  { value: 'population', label: 'Population ↓', read: (m) => m.population },
]

const PRICE_CAPS = [200_000, 300_000, 400_000, 500_000, 750_000, 1_000_000]
// Minimum rent-to-price ratios, in percent (annual rent / home value).
const YIELD_FLOORS = [4, 5, 6, 7, 8]

const selectClass =
  'ps-focus h-10 w-full border border-ps-line-strong bg-ps-field pl-2.5 pr-9 text-sm text-ps-ink hover:border-ps-ink sm:h-9 sm:w-auto'

export const ExploreMarketsPage = () => {
  useDocumentTitle('Explore markets')
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  // The committed search lives in the URL (?q=) so results can be shared and
  // survive a refresh; draft is what the user is still typing.
  const query = searchParams.get('q') ?? ''
  const [draft, setDraft] = useState(query)
  const [markets, setMarkets] = useState<MarketSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [view, setView] = useState<View>('table')
  const [state, setState] = useState('')
  const [maxPrice, setMaxPrice] = useState(0)
  const [minYield, setMinYield] = useState(0)
  // A text search defaults to population order so the best-known place with
  // that name comes first; browsing defaults to the best rent-to-price.
  const [sort, setSort] = useState<SortKey>(query ? 'population' : 'rentToPrice')
  const [selected, setSelected] = useState<string[]>([])
  const { isSaved, toggleSavedMarket } = useWatchlist()

  // Search as the user types, a moment after they pause.
  useEffect(() => {
    if (draft === query) return
    const timer = setTimeout(() => {
      setSearchParams(draft.trim() ? { q: draft.trim() } : {}, { replace: true })
    }, 250)
    return () => clearTimeout(timer)
  }, [draft, query, setSearchParams])

  // Fetch every match for the query (no limit); filters and sorting then run
  // locally. Previous results stay on screen until the new ones arrive, and
  // the cancelled flag drops responses for an outdated query.
  useEffect(() => {
    let cancelled = false

    marketsApi
      .listMarkets(query)
      .then(({ markets: next }) => {
        if (cancelled) return
        setMarkets(next)
        setError(null)
        setVisibleCount(PAGE_SIZE)
      })
      .catch((requestError: unknown) => {
        if (!cancelled) setError(requestError instanceof Error ? requestError.message : 'Unable to load markets.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [query, reloadKey])

  // The state dropdown only lists states present in the current results.
  const states = useMemo(() => [...new Set(markets.map((market) => market.state))].sort(), [markets])

  // Client-side filters. A value of 0 or '' means "any" and skips that filter.
  const filtered = useMemo(() => {
    const rule = SORTS.find((option) => option.value === sort) ?? SORTS[0]
    return markets
      .filter((market) => !state || market.state === state)
      .filter((market) => !maxPrice || market.metrics.typicalHomeValue <= maxPrice)
      .filter((market) => !minYield || market.metrics.rentToPriceRatio >= minYield)
      .sort((a, b) => (rule.ascending ? rule.read(a) - rule.read(b) : rule.read(b) - rule.read(a)))
  }, [markets, state, maxPrice, minYield, sort])

  const visible = filtered.slice(0, visibleCount)
  const filtersOn = Boolean(state || maxPrice || minYield)
  // Names for the compare tray. Ids no longer in the results (after a new
  // search) are skipped rather than shown blank.
  const selectedMarkets = selected
    .map((id) => markets.find((market) => market.id === id))
    .filter((market): market is MarketSummary => Boolean(market))
    .map((market) => ({ id: market.id, name: `${market.city}, ${market.state}` }))

  // Adding is ignored once MAX_COMPARE markets are selected.
  const toggleSelect = (id: string) =>
    setSelected((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : current.length < MAX_COMPARE ? [...current, id] : current,
    )

  return (
    <div className="flex flex-col gap-7">
      <PageHeader
        eyebrow="Market search"
        title="Explore U.S. markets"
        aside={
          <div className="flex items-baseline gap-2">
            <span className="ps-mono text-[40px] font-medium tracking-[-0.03em]">{loading ? '…' : filtered.length}</span>
            <span className="text-[15px] text-ps-muted">{query || filtersOn ? 'matching markets' : 'markets indexed'}</span>
          </div>
        }
      />

      {/* Toolbar */}
      <div className="flex flex-col border border-ps-ink bg-ps-surface">
        <div className="flex flex-wrap border-b border-ps-line">
          <label className="flex h-14 min-w-0 flex-[1_1_360px] items-center gap-3 border-ps-line bg-ps-field px-[18px] text-ps-muted focus-within:outline focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-ps-accent sm:border-r">
            <Search size={18} aria-hidden="true" />
            <span className="ps-sr-only">Search markets</span>
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Search city, state, county, or metro"
              className="min-w-0 flex-1 bg-transparent text-base text-ps-ink outline-none placeholder:text-ps-muted"
            />
          </label>
          <div className="thin-scrollbar flex h-14 w-full items-stretch overflow-x-auto border-t border-ps-line p-2 sm:w-auto sm:border-t-0">
            <Segmented<View>
              label="View"
              value={view}
              // Map is a separate page, so choosing it navigates instead of switching view.
              onChange={(next) => (next === 'map' ? navigate('/map') : setView(next))}
              options={[
                { value: 'table', label: 'Table' },
                { value: 'cards', label: 'Cards' },
                { value: 'map', label: 'Map' },
              ]}
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 px-[18px] py-3">
          <span className="ps-mono mr-1.5 w-full text-xs tracking-[0.1em] text-ps-muted sm:w-auto">FILTER</span>
          <label className="flex w-full items-center gap-2 text-sm sm:w-auto">
            <span className="ps-sr-only">State</span>
            <select value={state} onChange={(event) => setState(event.target.value)} className={selectClass}>
              <option value="">State: All</option>
              {states.map((code) => (
                <option key={code} value={code}>
                  State: {code}
                </option>
              ))}
            </select>
          </label>
          <label className="flex w-full items-center gap-2 text-sm sm:w-auto">
            <span className="ps-sr-only">Max home value</span>
            <select value={maxPrice} onChange={(event) => setMaxPrice(Number(event.target.value))} className={selectClass}>
              <option value={0}>Max home value: Any</option>
              {PRICE_CAPS.map((cap) => (
                <option key={cap} value={cap}>
                  Max home value: ${cap >= 1_000_000 ? `${cap / 1_000_000}M` : `${cap / 1000}k`}
                </option>
              ))}
            </select>
          </label>
          <label className="flex w-full items-center gap-2 text-sm sm:w-auto">
            <span className="ps-sr-only">Minimum rent-to-price</span>
            <select value={minYield} onChange={(event) => setMinYield(Number(event.target.value))} className={selectClass}>
              <option value={0}>Min rent-to-price: Any</option>
              {YIELD_FLOORS.map((floor) => (
                <option key={floor} value={floor}>
                  Min rent-to-price: {floor}%
                </option>
              ))}
            </select>
          </label>
          {filtersOn ? (
            <button
              type="button"
              onClick={() => {
                setState('')
                setMaxPrice(0)
                setMinYield(0)
              }}
              className="ps-focus h-9 px-2 text-sm underline underline-offset-4"
            >
              Clear filters
            </button>
          ) : null}
          <span className="hidden flex-1 sm:block" />
          <label className="flex w-full items-center gap-2 text-sm sm:w-auto">
            <span className="ps-sr-only">Sort</span>
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as SortKey)}
              className="ps-focus h-10 w-full border border-ps-ink bg-transparent pl-2.5 pr-9 text-sm font-medium sm:h-9 sm:w-auto"
            >
              {SORTS.map((option) => (
                <option key={option.value} value={option.value}>
                  Sort: {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {error ? <ErrorState message={error} onRetry={() => setReloadKey((key) => key + 1)} /> : null}

      {loading ? <LoadingState label="Loading markets" rows={8} /> : null}

      {!loading && !error && filtered.length === 0 ? (
        <div className="border border-dashed border-ps-ink-2 bg-ps-surface p-10 text-center text-ps-ink-2">
          No markets match. Try a nearby city, a state name, or fewer filters.
        </div>
      ) : null}

      {/* Results: table or card grid, both paged by visibleCount. */}
      {!loading && !error && filtered.length > 0 ? (
        view === 'table' ? (
          <MarketTable
            markets={visible}
            total={filtered.length}
            selectedIds={selected}
            onToggleSelect={toggleSelect}
            onLoadMore={() => setVisibleCount((count) => count + PAGE_SIZE)}
          />
        ) : (
          <div className="flex flex-col gap-6">
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
              {visible.map((market) => (
                <HomeMarketCard
                  key={market.id}
                  market={market}
                  saved={isSaved(market.id)}
                  onToggleSave={toggleSavedMarket}
                />
              ))}
            </div>
            <div className="ps-mono flex items-center justify-between text-xs text-ps-muted">
              <span>
                Showing {visible.length} of {filtered.length}
              </span>
              {visible.length < filtered.length ? (
                <button
                  type="button"
                  onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                  className="ps-focus ps-sans h-10 border border-ps-ink px-4 text-sm font-medium text-ps-ink ps-sweep"
                >
                  Load more markets
                </button>
              ) : null}
            </div>
          </div>
        )
      ) : null}

      {/* Compare tray: lists the checked markets and links to the compare page. */}
      <CompareTray
        selected={selectedMarkets}
        onRemove={(id) => setSelected((current) => current.filter((item) => item !== id))}
        onClear={() => setSelected([])}
      />
    </div>
  )
}
