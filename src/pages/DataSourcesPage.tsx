/**
 * File: src/pages/DataSourcesPage.tsx
 * Author: Asifur Rahman
 * Purpose: Data sources page: where the data comes from, its coverage and freshness.
 */

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ErrorState, LoadingState } from '../components/shared/AsyncState'
import { DocPage, Note } from '../components/ui/DocPage'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { fmtDay, fmtMonth } from '../lib/format'
import { dataSourcesApi, type DataSourceStatus, type PipelineRun, type SourceSummary } from '../services/dataSourcesApi'

// The market data's month (Zillow city values), not the weekly mortgage rate,
// which is always more recent.
const latestDataMonth = (run: PipelineRun) =>
  (run.summary.sources ?? [])
    .filter((source) => source.source === 'zillow')
    .map((source) => source.latestMonth)
    .filter((month): month is string => Boolean(month))
    .sort()
    .at(-1)

const METRIC_NAMES: Record<string, string> = {
  zhvi: 'Home values (ZHVI)',
  zori: 'Rents (ZORI)',
  days_to_pending: 'Days to pending (metro)',
  price_cut_share: 'Price-cut share (metro)',
  sale_to_list: 'Sale-to-list ratio (metro)',
  population: 'Population estimates',
  acs: 'ACS 5-year (vacancy, rent-to-income, tax)',
  acs1: 'ACS 1-year, yearly since 2015',
  mortgageRate30: '30-year fixed rate (weekly)',
}

const dateRange = (summary: SourceSummary) => {
  const from = summary.firstDate?.slice(0, 7)
  const to = summary.lastDate?.slice(0, 7)
  if (!from || !to) return 'n/a'
  return from === to ? fmtMonth(to) : `${fmtMonth(from)} – ${fmtMonth(to)}`
}

function SourceTable({ rows }: { rows: SourceSummary[] }) {
  if (!rows.length) return null

  return (
    <div className="thin-scrollbar mb-4 max-w-full overflow-x-auto border border-ps-ink">
      <table className="w-full min-w-[520px] border-collapse text-left text-sm">
        <thead className="ps-mono bg-ps-ink text-[11px] uppercase tracking-[0.08em] text-ps-dark-text">
          <tr>
            <th className="px-3 py-2.5 font-medium">Series</th>
            <th className="px-3 py-2.5 text-right font-medium">Rows</th>
            <th className="px-3 py-2.5 text-right font-medium">Places</th>
            <th className="px-3 py-2.5 font-medium">Covers</th>
          </tr>
        </thead>
        <tbody className="ps-mono">
          {rows.map((row) => (
            <tr key={`${row.source}-${row.metric}`} className="border-b border-ps-line last:border-b-0">
              <td className="ps-sans px-3 py-2.5 text-ps-ink">{METRIC_NAMES[row.metric] ?? row.metric}</td>
              <td className="px-3 py-2.5 text-right">{row.observations.toLocaleString('en-US')}</td>
              <td className="px-3 py-2.5 text-right">{row.regions.toLocaleString('en-US')}</td>
              <td className="px-3 py-2.5">{dateRange(row)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export const DataSourcesPage = () => {
  useDocumentTitle('Data sources')
  const [status, setStatus] = useState<DataSourceStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false

    dataSourcesApi
      .getStatus()
      .then((next) => {
        if (cancelled) return
        setStatus(next)
        setError(null)
      })
      .catch((requestError: unknown) => {
        if (!cancelled) setError(requestError instanceof Error ? requestError.message : 'Unable to load pipeline status.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [reloadKey])

  const lastRun = status?.lastSuccessfulRun ?? null
  const dataMonth = lastRun ? latestDataMonth(lastRun) : undefined
  const rowsFor = (prefix: string) => status?.sources.filter((source) => source.source.startsWith(prefix)) ?? []

  const statusSection = loading ? (
    <LoadingState label="Loading pipeline status" rows={3} />
  ) : error ? (
    <ErrorState message={error} onRetry={() => setReloadKey((key) => key + 1)} />
  ) : status ? (
    <>
      <dl className="mb-5 grid max-w-none grid-cols-1 border border-ps-ink bg-ps-surface sm:grid-cols-3">
        {[
          { label: 'Markets', value: status.catalog.markets.toLocaleString('en-US'), note: 'U.S. cities of 100,000+' },
          { label: 'Staged observations', value: status.catalog.sourceObservations.toLocaleString('en-US'), note: 'Public source rows' },
          {
            label: 'Last refresh',
            value: lastRun?.finishedAt ? fmtDay(lastRun.finishedAt) : 'None yet',
            note: dataMonth ? `Data through ${fmtMonth(dataMonth)}` : 'No refresh recorded yet',
          },
        ].map((item, index) => (
          <div key={item.label} className={`px-5 py-4 ${index > 0 ? 'border-t border-ps-line sm:border-l sm:border-t-0' : ''}`}>
            <dt className="ps-mono text-[11px] uppercase tracking-[0.1em] text-ps-muted">{item.label}</dt>
            <dd className="ps-mono mt-1 text-[26px] text-ps-ink">{item.value}</dd>
            <dd className="text-xs text-ps-muted">{item.note}</dd>
          </div>
        ))}
      </dl>
      {status.lastRun?.status === 'failed' ? (
        <Note>
          The latest refresh ({fmtDay(status.lastRun.startedAt)}) failed a check, so nothing was changed: the data shown is from the
          last successful run.
        </Note>
      ) : null}
      <p>Public datasets are downloaded, quality-checked and staged before they reach the dashboard. The tables below are live.</p>
    </>
  ) : null

  return (
    <DocPage
      eyebrow="Resources · DOC-01"
      title="Data sources"
      lede="Where PropSight’s numbers come from, how fresh they are, and how they’re checked."
      updated={lastRun?.finishedAt ? `Data refreshed ${fmtDay(lastRun.finishedAt)} · weekly on Fridays` : undefined}
      sections={[
        { id: 'status', title: 'Pipeline status', content: statusSection },
        {
          id: 'zillow',
          title: 'Zillow Research',
          content: (
            <>
              <p>
                City home values (Zillow Home Value Index) and rents (Zillow Observed Rent Index), monthly, plus metro market speed:
                days to pending, the share of listings with a price cut, and the sale-to-list ratio. Each city shows its metro’s market
                speed.
              </p>
              <SourceTable rows={rowsFor('zillow')} />
              <p>
                Check a figure at the source:{' '}
                <a href="https://www.zillow.com/research/data/" target="_blank" rel="noreferrer">
                  Zillow Research data
                </a>{' '}
                (ZHVI and ZORI, “City” geography; market speed under “Metro &amp; U.S.”).
              </p>
            </>
          ),
        },
        {
          id: 'census',
          title: 'U.S. Census',
          content: (
            <>
              <p>
                The American Community Survey supplies rental vacancy, rent-to-income (table B25071) and the effective property tax rate
                for every city; the 1-year survey adds yearly history since 2015 for cities of 65,000+. City population comes from
                the Census Population Estimates program.
              </p>
              <SourceTable rows={rowsFor('census')} />
              <p>
                Check a figure at the source:{' '}
                <a href="https://data.census.gov/" target="_blank" rel="noreferrer">
                  data.census.gov
                </a>{' '}
                (tables B25071 rent-to-income, B25004 and B25003 vacancy, B25103 and B25077 property tax) and{' '}
                <a href="https://www.census.gov/programs-surveys/popest.html" target="_blank" rel="noreferrer">
                  Census population estimates
                </a>
                .
              </p>
            </>
          ),
        },
        {
          id: 'mortgage',
          title: 'Freddie Mac mortgage rates',
          content: (
            <>
              <p>
                The weekly Freddie Mac Primary Mortgage Market Survey 30-year fixed average, from Freddie Mac’s own file, with the St.
                Louis Fed’s copy (FRED) as a fallback. The calculator and Deal Finder start from this rate.
              </p>
              <SourceTable rows={rowsFor('fred')} />
              <p>
                Check a figure at the source:{' '}
                <a href="https://www.freddiemac.com/pmms" target="_blank" rel="noreferrer">
                  Freddie Mac PMMS
                </a>{' '}
                or{' '}
                <a href="https://fred.stlouisfed.org/series/MORTGAGE30US" target="_blank" rel="noreferrer">
                  FRED MORTGAGE30US
                </a>
                .
              </p>
            </>
          ),
        },
        {
          id: 'refresh',
          title: 'How data is refreshed',
          content: (
            <ol className="mb-4 list-decimal space-y-2 pl-5">
              <li>Every Friday a scheduled job downloads each source (GitHub Actions).</li>
              <li>Rows are normalized: place names matched to the catalog, dates and metric names aligned.</li>
              <li>Quality checks run: coverage, truncated files, value ranges and implausible monthly jumps.</li>
              <li>If every check passes, the staged data is swapped in at once; if any fails, the live data is left unchanged.</li>
              <li>Market figures, provenance and the forecast backtest are rebuilt from the new data.</li>
            </ol>
          ),
        },
        {
          id: 'api',
          title: 'API',
          content: (
            <>
              <p>The site reads everything through a small JSON API (Flask), which the AI analyst’s tools also use.</p>
              <ul className="ps-mono text-[14px]">
                {['/markets?q=', '/market/:id', '/market/:id/history', '/compare', '/forecast', '/deals', '/indicators', '/data-sources', '/agent/chat'].map(
                  (endpoint) => (
                    <li key={endpoint}>{endpoint}</li>
                  ),
                )}
              </ul>
              <p>
                Source code:{' '}
                <a href="https://github.com/asifrahman2003/PropSight" target="_blank" rel="noreferrer">
                  GitHub ↗
                </a>
              </p>
            </>
          ),
        },
        {
          id: 'transparency',
          title: 'Transparency',
          content: (
            <Note>
              Real estate data is delayed, revised and sometimes sparse. PropSight shows each figure’s source and date next to it, and
              treats signals as directional rather than as financial advice. See the <Link to="/methodology">methodology</Link> for
              formulas.
            </Note>
          ),
        },
      ]}
    />
  )
}
