import { useEffect, useState } from 'react'
import { Database, FileDown, Landmark, LineChart, MapPinned } from 'lucide-react'
import { ErrorState, LoadingState } from '../components/shared/AsyncState'
import { SectionHeading } from '../components/shared/SectionHeading'
import {
  dataSourcesApi,
  type DataSourceStatus,
} from '../services/dataSourcesApi'
import { compactNumber } from '../utils/formatters'

const baseSourceCards = [
  {
    title: 'Current Catalog',
    status: 'Active',
    icon: Database,
    body: 'The active catalog combines public housing histories with official place geography and population estimates.',
    details: ['Zillow city histories', 'Census place geography', '2025 population estimates'],
  },
  {
    title: 'Zillow Research',
    status: 'Ingestion ready',
    icon: FileDown,
    body: 'The backend can parse Zillow-style wide CSV exports into a source_observations staging table for home value and rent trend work.',
    details: ['ZHVI-style home value history', 'ZORI-style rent history', 'Monthly market observations'],
  },
  {
    title: 'Census ACS',
    status: 'Ingestion ready',
    icon: Landmark,
    body: 'The Census adapter stages place-level population, income, housing occupancy, and affordability enrichment for catalog promotion.',
    details: ['Population', 'Median household income', 'Owner/renter occupancy'],
  },
  {
    title: 'HUD FMR',
    status: 'Ingestion ready',
    icon: MapPinned,
    body: 'HUD Fair Market Rent stages ZIP-level bedroom benchmarks for catalog markets where observed-rent coverage is thin.',
    details: ['ZIP-level rent benchmark', 'Annual FMR snapshots', 'Token-based API access'],
  },
]

const pipelineSteps = [
  'Download or fetch source data from public housing/economic datasets.',
  'Load raw observations into SQLite staging tables without overwriting curated market records.',
  'Normalize regions, dates, source labels, and metric names.',
  'Transform source observations into dashboard-ready market trends.',
  'Expose transformed records through the same Flask API contract the React app already consumes.',
]

export const DataSourcesPage = () => {
  const [status, setStatus] = useState<DataSourceStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false

    const loadStatus = async () => {
      setLoading(true)
      setError(null)

      try {
        const nextStatus = await dataSourcesApi.getStatus()

        if (!cancelled) setStatus(nextStatus)
      } catch (requestError) {
        if (!cancelled) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Unable to load ingestion status.',
          )
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void loadStatus()

    return () => {
      cancelled = true
    }
  }, [reloadKey])

  const sourceCards = baseSourceCards.map((card) => {
    if (card.title === 'Current Catalog' && status) {
      return {
        ...card,
        status: `${status.catalog.markets} active markets`,
        body: `${compactNumber(status.catalog.sourceObservations)} staged public observations are available alongside the current dashboard catalog.`,
      }
    }

    const sourceName = card.title.startsWith('Zillow')
      ? 'zillow'
      : card.title.startsWith('Census')
        ? 'census'
        : card.title.startsWith('HUD')
          ? 'hud'
          : null
    const summaries = status?.sources.filter((source) =>
      sourceName ? source.source.startsWith(sourceName) : false,
    )

    if (!summaries?.length) return card

    const observationCount = summaries.reduce(
      (total, source) => total + source.observations,
      0,
    )

    return {
      ...card,
      status: `${compactNumber(observationCount)} staged`,
    }
  })

  return (
    <div className="space-y-8">
      <SectionHeading
        eyebrow="Data Sources"
        title="How PropSight moves from demo data to real market intelligence"
        description="The product currently ships with curated seed markets, plus a backend ingestion foundation for public housing and economic datasets."
      />

      {loading ? <LoadingState label="Loading data pipeline status..." /> : null}

      {error ? (
        <ErrorState
          message={error}
          onRetry={() => setReloadKey((currentKey) => currentKey + 1)}
        />
      ) : null}

      {!loading && !error && status ? (
        <section className="grid border-t border-l border-white/10 sm:grid-cols-2">
          <div className="border-r border-b border-white/10 bg-black p-5 sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">
              Active Catalog
            </p>
            <p className="mt-3 font-mono text-3xl font-semibold text-white">
              {compactNumber(status.catalog.markets)}
            </p>
            <p className="mt-2 text-sm text-zinc-500">dashboard-ready markets</p>
          </div>
          <div className="border-r border-b border-white/10 bg-black p-5 sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">
              Staging Layer
            </p>
            <p className="mt-3 font-mono text-3xl font-semibold text-white">
              {compactNumber(status.catalog.sourceObservations)}
            </p>
            <p className="mt-2 text-sm text-zinc-500">public source observations</p>
          </div>
        </section>
      ) : null}

      <section className="grid border-t border-l border-white/10 md:grid-cols-2">
        {sourceCards.map(({ title, status, icon: Icon, body, details }) => (
          <article key={title} className="border-r border-b border-white/10 bg-black p-5 sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <Icon className="h-5 w-5 text-zinc-500" />
              <span className="rounded-full border border-white/10 px-2.5 py-1 text-xs font-medium text-zinc-400">
                {status}
              </span>
            </div>
            <h2 className="mt-5 font-heading text-2xl font-semibold text-white">
              {title}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-zinc-500">{body}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              {details.map((detail) => (
                <span
                  key={detail}
                  className="rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-1 text-xs text-zinc-400"
                >
                  {detail}
                </span>
              ))}
            </div>
          </article>
        ))}
      </section>

      <section className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
        <article className="border border-white/10 bg-black p-5 sm:p-6">
          <LineChart className="h-5 w-5 text-zinc-500" />
          <h2 className="mt-5 font-heading text-2xl font-semibold text-white">
            Current API Contract
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-zinc-500">
            The frontend is already built around a backend contract, so replacing
            seed markets with real observations does not require rewriting the UI.
          </p>
          <div className="mt-5 grid gap-2 font-mono text-xs text-zinc-400">
            {['/markets?q=&limit=', '/market/:id', '/compare', '/insights', '/forecast', '/saved-markets'].map(
              (endpoint) => (
                <span key={endpoint} className="border border-white/10 px-3 py-2">
                  {endpoint}
                </span>
              ),
            )}
          </div>
        </article>

        <article className="border border-white/10 bg-black p-5 sm:p-6">
          <h2 className="font-heading text-2xl font-semibold text-white">
            Ingestion Pipeline
          </h2>
          <div className="mt-5 divide-y divide-white/10 border border-white/10">
            {pipelineSteps.map((step, index) => (
              <div key={step} className="grid grid-cols-[auto_1fr] gap-4 p-4">
                <span className="font-mono text-xs text-zinc-600">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <p className="text-sm leading-relaxed text-zinc-400">{step}</p>
              </div>
            ))}
          </div>
        </article>
      </section>

      <section className="border border-white/10 bg-black p-5 sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">
          Transparency Note
        </p>
        <p className="mt-3 max-w-4xl text-sm leading-relaxed text-zinc-500">
          PropSight should always show source labels and methodology notes near
          market metrics. Real estate data is delayed, revised, geographically
          inconsistent, and sometimes sparse, so the interface treats signals as
          directional intelligence rather than financial advice.
        </p>
      </section>
    </div>
  )
}
