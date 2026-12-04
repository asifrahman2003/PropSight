/**
 * File: src/pages/CompareMarketsPage.tsx
 * Author: Asifur Rahman
 * Purpose: Compare page: up to four markets side by side, with charts and export.
 */

import { Search, X } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ErrorState, LoadingState } from '../components/shared/AsyncState'
import { Button, Panel, PageHeader } from '../components/ui/primitives'
import { StableLabel } from '../components/ui/StableLabel'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { MAX_COMPARE, parseCompareIds } from '../lib/compare'
import { changeColor, fmtChange, fmtPct, fmtUSD } from '../lib/format'
import { marketsApi } from '../services/marketsApi'
import type { MarketSummary } from '../types/market'

// Shown when the URL names no markets, so the page never opens empty.
const DEFAULT_IDS = ['phoenix-az', 'dallas-tx']
const SUGGESTIONS_SHOWN = 7
const ROWS_COLLAPSED = 4

/** One comparison row. `better` says which direction leads; none for neutral figures. */
type Row = {
  label: string
  read: (market: MarketSummary) => number | null
  format: (value: number) => string
  better?: 'high' | 'low'
  signed?: boolean
}

// True unless the source is explicitly marked missing for this city. Rows
// that read a missing source return null, which renders as "No data".
const has = (market: MarketSummary, key: 'vacancyRate' | 'rentBurden' | 'marketSpeed' | 'propertyTax') =>
  market.dataCoverage?.[key] !== false

// Row order matters: the first ROWS_COLLAPSED rows are the "key metrics"
// shown before the user expands the table. Percent values are already in
// percent units (6.2 means 6.2%).
const ROWS: Row[] = [
  { label: 'Typical home value', read: (m) => m.metrics.typicalHomeValue, format: fmtUSD },
  { label: 'Typical rent', read: (m) => m.metrics.typicalRent, format: (v) => `${fmtUSD(v)}/mo` },
  { label: 'Home value growth (YoY)', read: (m) => m.metrics.homeGrowthYoY, format: fmtChange, better: 'high', signed: true },
  { label: 'Rent-to-price ratio', read: (m) => m.metrics.rentToPriceRatio, format: fmtPct, better: 'high' },
  { label: 'Rent growth (YoY)', read: (m) => m.metrics.rentGrowthYoY, format: fmtChange, better: 'high', signed: true },
  { label: 'Rent-to-income', read: (m) => (has(m, 'rentBurden') ? m.metrics.rentBurden : null), format: fmtPct, better: 'low' },
  { label: 'Rental vacancy', read: (m) => (has(m, 'vacancyRate') ? m.metrics.vacancyRate : null), format: fmtPct, better: 'low' },
  { label: 'Property tax rate', read: (m) => (has(m, 'propertyTax') ? m.propertyTaxRate ?? null : null), format: (v) => fmtPct(v, 2), better: 'low' },
  { label: 'Population', read: (m) => m.population, format: (v) => Math.round(v).toLocaleString('en-US') },
  { label: 'Days to pending (metro)', read: (m) => (has(m, 'marketSpeed') ? m.marketSpeed?.daysToPending ?? null : null), format: (v) => `${Math.round(v)} days` },
  { label: 'Listings with a price cut (metro)', read: (m) => (has(m, 'marketSpeed') ? m.marketSpeed?.priceCutShare ?? null : null), format: fmtPct },
  { label: 'Sale-to-list ratio (metro)', read: (m) => (has(m, 'marketSpeed') ? m.marketSpeed?.saleToListRatio ?? null : null), format: fmtPct },
]

// Index of the market with the best value for this row, or -1 when the row
// has no direction, fewer than two markets are shown, or the best is tied.
// Markets with no data are skipped.
const leaderIndex = (row: Row, markets: MarketSummary[]) => {
  if (!row.better || markets.length < 2) return -1
  const values = markets.map(row.read)
  let best = -1
  values.forEach((value, index) => {
    if (value == null) return
    const current = best === -1 ? null : values[best]
    if (current == null || (row.better === 'high' ? value > current : value < current)) best = index
  })
  // No leader when tied.
  return values.filter((value) => value === values[best]).length > 1 ? -1 : best
}

// One row per metric, one column per market. Values are raw numbers rounded
// to 2 decimals (not the formatted display strings) so spreadsheets read them
// as numbers; fields containing quotes, commas or newlines are quoted per RFC 4180.
const toCsv = (markets: MarketSummary[]) => {
  const escape = (text: string) => (/[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text)
  const header = ['Metric', ...markets.map((m) => `${m.city}, ${m.state}`)]
  const lines = ROWS.map((row) => [row.label, ...markets.map((m) => {
    const value = row.read(m)
    return value == null ? '' : String(Math.round(value * 100) / 100)
  })])
  return [header, ...lines].map((line) => line.map(escape).join(',')).join('\n')
}

export const CompareMarketsPage = () => {
  useDocumentTitle('Compare markets')
  const [searchParams, setSearchParams] = useSearchParams()
  // The selection lives in the URL (?markets=a,b) so a comparison can be
  // shared; parseCompareIds de-duplicates and caps it at MAX_COMPARE.
  const linked = parseCompareIds(searchParams.get('markets'))
  const selectedIds = linked.length ? linked : DEFAULT_IDS
  const [allMarkets, setAllMarkets] = useState<MarketSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [find, setFind] = useState('')
  const [showAllRows, setShowAllRows] = useState(false)
  const [copied, setCopied] = useState(false)

  // Load the full market list once. It feeds both the picker suggestions and
  // the selected markets, so changing the selection needs no new request.
  useEffect(() => {
    let cancelled = false

    marketsApi
      .listMarkets()
      .then(({ markets }) => {
        if (cancelled) return
        setAllMarkets(markets)
        setError(null)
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
  }, [reloadKey])

  const byId = useMemo(() => new Map(allMarkets.map((market) => [market.id, market])), [allMarkets])
  // Unknown ids in the URL are dropped silently.
  const selected = selectedIds.map((id) => byId.get(id)).filter((market): market is MarketSummary => Boolean(market))
  const full = selected.length >= MAX_COMPARE

  // A plain filter over a few hundred markets; cheap enough to run each render.
  const findText = find.trim().toLowerCase().replace(/,/g, ' ').replace(/\s+/g, ' ')
  const suggestions = allMarkets
    .filter((market) => !selectedIds.includes(market.id))
    .filter((market) => !findText || `${market.city} ${market.state}`.toLowerCase().includes(findText))
    .slice(0, SUGGESTIONS_SHOWN)

  // replace: true keeps picker clicks out of the browser back history.
  const setSelection = (ids: string[]) => setSearchParams({ markets: ids.join(',') }, { replace: true })
  const add = (id: string) => {
    if (!full) setSelection([...selectedIds, id])
    setFind('')
  }
  const remove = (id: string) => setSelection(selectedIds.filter((item) => item !== id))

  const copyLink = async () => {
    const url = `${window.location.origin}/compare?markets=${selectedIds.join(',')}`
    await navigator.clipboard.writeText(url)
    // Show "Link copied" for 1.5 s, then revert the button label.
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  // Download in the browser via a temporary object URL; nothing goes to the
  // server. The URL is revoked straight after the click to free the blob.
  const exportCsv = () => {
    const blob = new Blob([toCsv(selected)], { type: 'text/csv' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `propsight-compare-${selected.map((market) => market.id).join('-')}.csv`
    link.click()
    URL.revokeObjectURL(link.href)
  }

  const rows = showAllRows ? ROWS : ROWS.slice(0, ROWS_COLLAPSED)

  return (
    <div className="flex flex-col gap-7">
      <PageHeader
        eyebrow="Market comparison"
        title="Compare up to four markets."
        lede="Line up yield, growth, rent-to-income and vacancy to spot stronger rental and investment setups."
        aside={
          <div className="flex gap-2.5">
            <Button onClick={() => void copyLink()} disabled={selected.length === 0}>
              <StableLabel active={copied} idle="Copy link" done="Link copied" />
            </Button>
            <Button variant="dark" onClick={exportCsv} disabled={selected.length === 0}>
              Export CSV
            </Button>
          </div>
        }
      />

      {error ? <ErrorState message={error} onRetry={() => setReloadKey((key) => key + 1)} /> : null}
      {loading ? <LoadingState label="Loading markets" rows={6} /> : null}

      {!loading && !error ? (
        <>
          {/* Picker */}
          <section className="border border-ps-ink bg-ps-surface">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ps-line px-5 py-3.5">
              <span className="ps-mono text-xs tracking-[0.12em]">
                SELECTED <span className="text-ps-ink underline decoration-ps-accent decoration-2 underline-offset-4">{selected.length}</span> / {MAX_COMPARE}
              </span>
              <label className="flex h-10 w-full items-center gap-2.5 border border-ps-line-strong bg-ps-field px-3 text-ps-muted focus-within:border-ps-ink sm:w-[300px]">
                <Search size={16} aria-hidden="true" />
                <span className="ps-sr-only">Find a city</span>
                <input
                  value={find}
                  onChange={(event) => setFind(event.target.value)}
                  placeholder={`Find a city (${allMarkets.length} markets)`}
                  className="min-w-0 flex-1 bg-transparent text-sm text-ps-ink outline-none placeholder:text-ps-muted"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-2 px-5 py-4">
              {selected.map((market) => (
                <button
                  key={market.id}
                  type="button"
                  aria-label={`Remove ${market.city}, ${market.state}`}
                  onClick={() => remove(market.id)}
                  className="ps-focus flex h-10 items-center gap-2 border border-ps-ink bg-ps-ink px-3.5 text-sm font-semibold text-white"
                >
                  {market.city}, {market.state}
                  <X size={14} aria-hidden="true" />
                </button>
              ))}
              {selected.length > 0 ? <span aria-hidden="true" className="mx-1.5 w-px bg-ps-line-strong" /> : null}
              {suggestions.map((market) => (
                <button
                  key={market.id}
                  type="button"
                  disabled={full}
                  onClick={() => add(market.id)}
                  title={full ? `Remove a market to add another (up to ${MAX_COMPARE})` : undefined}
                  className="ps-focus h-10 border border-ps-line-strong bg-ps-field px-3.5 text-sm hover:border-ps-ink disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {market.city}, {market.state}
                </button>
              ))}
              {suggestions.length === 0 && find ? <span className="flex h-10 items-center text-sm text-ps-muted">No city matches “{find}”.</span> : null}
            </div>
          </section>

          {selected.length === 0 ? (
            <div className="border border-dashed border-ps-ink-2 bg-ps-surface p-10 text-center text-ps-ink-2">
              Pick two to four markets above to compare them.
            </div>
          ) : (
            <>
              {/* Spec table */}
              <section className="border border-ps-ink bg-ps-surface">
                <div className="thin-scrollbar overflow-x-auto">
                  <table className="w-full min-w-[760px] border-collapse text-[15px]">
                    <thead>
                      <tr className="bg-ps-ink text-left text-ps-dark-text">
                        <th scope="col" className="ps-mono w-[260px] px-5 py-4 text-[11px] font-medium tracking-[0.1em]">
                          METRIC
                        </th>
                        {selected.map((market, index) => (
                          <th key={market.id} scope="col" className="border-l border-ps-dark-line px-5 py-4">
                            <Link to={`/market/${market.id}`} className="ps-focus text-[17px] font-semibold text-white hover:underline">
                              {market.city}, {market.state}
                            </Link>
                            <div className="ps-mono mt-0.5 text-[11px] font-normal text-ps-dark-muted">MKT-{String(index + 1).padStart(2, '0')}</div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => {
                        // The leading cell gets a tint and a LEADS tag.
                        const leader = leaderIndex(row, selected)
                        return (
                          <tr key={row.label} className="border-b border-ps-line">
                            <th scope="row" className="px-5 py-4 text-left font-medium">
                              {row.label}
                            </th>
                            {selected.map((market, index) => {
                              const value = row.read(market)
                              return (
                                <td
                                  key={market.id}
                                  className={`ps-mono border-l border-ps-line px-5 py-4 ${index === leader ? 'bg-ps-field' : ''} ${
                                    value != null && row.signed ? changeColor(value) : ''
                                  }`}
                                >
                                  <span className="flex items-center justify-between gap-3">
                                    {value == null ? <span className="text-ps-muted">No data</span> : row.format(value)}
                                    {index === leader ? (
                                      <span className="bg-ps-accent px-1.5 py-0.5 text-[10px] tracking-[0.08em] text-ps-ink">LEADS</span>
                                    ) : null}
                                  </span>
                                </td>
                              )
                            })}
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="ps-mono flex items-center justify-between px-5 py-3 text-xs text-ps-muted">
                  <span>
                    {rows.length} of {ROWS.length} metrics shown
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAllRows((value) => !value)}
                    className="ps-focus ps-sans h-10 border border-ps-ink px-3.5 text-sm font-medium text-ps-ink ps-sweep"
                  >
                    {showAllRows ? `Show ${ROWS_COLLAPSED} key metrics` : `Show all ${ROWS.length} metrics`}
                  </button>
                </div>
              </section>

              {/* Charts */}
              <div className="flex flex-wrap gap-6">
                <Panel label="Home value growth · YoY" className="flex-[1_1_500px]">
                  <DivergingBars markets={selected} />
                </Panel>
                <Panel label="Rent-to-price ratio" className="flex-[1_1_500px]">
                  <YieldBars markets={selected} />
                </Panel>
              </div>
              <p className="text-sm text-ps-muted">
                A <span className="bg-ps-accent px-1 text-ps-ink">LEADS</span> tag marks the best value in rows where higher or
                lower is clearly better; the leading bar in each chart is orange. Metro figures are each city’s metro.
              </p>
            </>
          )}
        </>
      ) : null}
    </div>
  )
}

function BarRow({ name, children, value, valueClass = '' }: { name: string; children: ReactNode; value: string; valueClass?: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,110px)_minmax(0,1fr)_64px] items-center gap-3 sm:grid-cols-[140px_minmax(0,1fr)_64px]">
      <span className="truncate text-sm">{name}</span>
      {children}
      <span className={`ps-mono text-right text-sm ${valueClass}`}>{value}</span>
    </div>
  )
}

// Growth can be negative, so bars grow left or right from a centre zero line.
// Width is a percent of the half-track (50% equals the scale maximum).
function DivergingBars({ markets }: { markets: MarketSummary[] }) {
  const values = markets.map((market) => market.metrics.homeGrowthYoY)
  // Symmetric scale, rounded up to a whole 4%.
  const scale = Math.max(4, Math.ceil(Math.max(...values.map(Math.abs)) / 4) * 4)
  const top = Math.max(...values)

  return (
    <div className="flex flex-col gap-[18px] px-5 py-6">
      {markets.map((market) => {
        const value = market.metrics.homeGrowthYoY
        const width = (Math.abs(value) / scale) * 50
        return (
          <BarRow key={market.id} name={market.city} value={`${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toFixed(1)}%`} valueClass={changeColor(value)}>
            <div className="relative h-[18px] bg-[#E4E2DD]">
              <div aria-hidden="true" className="absolute -bottom-1 -top-1 left-1/2 w-px bg-ps-ink" />
              <div
                className={`absolute h-[18px] ${value < 0 ? 'bg-ps-neg' : value === top ? 'bg-ps-accent' : 'bg-ps-ink'}`}
                style={value < 0 ? { right: '50%', width: `${width}%` } : { left: '50%', width: `${width}%` }}
              />
            </div>
          </BarRow>
        )
      })}
      <div className="ps-mono grid grid-cols-[minmax(0,110px)_minmax(0,1fr)_64px] gap-3 text-[11px] text-ps-muted sm:grid-cols-[140px_minmax(0,1fr)_64px]">
        <span />
        <span className="flex justify-between">
          <span>−{scale}%</span>
          <span>0</span>
          <span>+{scale}%</span>
        </span>
        <span />
      </div>
    </div>
  )
}

function YieldBars({ markets }: { markets: MarketSummary[] }) {
  const values = markets.map((market) => market.metrics.rentToPriceRatio)
  // Axis runs from 0 to at least 10%, rounded up to the next 5% if a market exceeds it.
  const scale = Math.max(10, Math.ceil(Math.max(...values) / 5) * 5)
  const top = Math.max(...values)

  return (
    <div className="flex flex-col gap-[18px] px-5 py-6">
      {markets.map((market) => {
        const value = market.metrics.rentToPriceRatio
        return (
          <BarRow key={market.id} name={market.city} value={fmtPct(value)}>
            <div className="h-[18px] bg-[#E4E2DD]">
              <div className={`h-[18px] ${value === top ? 'bg-ps-accent' : 'bg-ps-ink'}`} style={{ width: `${(value / scale) * 100}%` }} />
            </div>
          </BarRow>
        )
      })}
      <div className="ps-mono grid grid-cols-[minmax(0,110px)_minmax(0,1fr)_64px] gap-3 text-[11px] text-ps-muted sm:grid-cols-[140px_minmax(0,1fr)_64px]">
        <span />
        <span className="flex justify-between">
          <span>0%</span>
          <span>{scale / 2}%</span>
          <span>{scale}%</span>
        </span>
        <span />
      </div>
    </div>
  )
}
