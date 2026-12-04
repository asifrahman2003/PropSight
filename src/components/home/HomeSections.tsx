/**
 * File: src/components/home/HomeSections.tsx
 * Author: Asifur Rahman
 * Purpose: Home page sections: hero, featured markets, workflow, data coverage, AI analyst and call to action.
 */

import { ArrowRight, BarChart3, Calculator, Map as MapIcon, Search } from 'lucide-react'
import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { METRIC_GROUPS } from '../../data/metrics'
import { fmtMonth } from '../../lib/format'
import type { MarketSummary } from '../../types/market'
import type { HistoryPoint } from '../../types/market'
import { AiTag, AskMark } from '../layout/Navbar'
import { Container } from '../ui/primitives'
import { Reveal } from '../ui/Reveal'
import { HomeMarketCard, MarketCardSkeleton } from './MarketCard'

export function SectionHeader({ eyebrow, title, action }: { eyebrow: string; title: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex max-w-[760px] flex-col gap-3 xl:max-w-[1000px]">
        <span className="ps-eyebrow">{eyebrow}</span>
        <h2 className="text-[32px] font-semibold leading-[1.05] tracking-[-0.03em] md:text-[44px]">{title}</h2>
      </div>
      {action}
    </div>
  )
}

/* Hero ---------------------------------------------------------------- */

// Each of these returns results (checked against the search API).
const EXAMPLES = ['Austin, TX', 'Phoenix', 'Cleveland, OH']

type HeroProps = {
  mortgageRate: number | null
  rateObservedAt: string | null
  rateHistory: HistoryPoint[]
  marketCount: number | null
  metricCount: number
}

export function Hero({ mortgageRate, rateObservedAt, rateHistory, marketCount, metricCount }: HeroProps) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const go = (text: string) => navigate(`/explore?q=${encodeURIComponent(text)}`)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (query.trim()) go(query.trim())
    else navigate('/explore')
  }

  return (
    <section>
      <Container className="flex flex-wrap items-stretch gap-12 pb-16 pt-14 md:pb-[72px] md:pt-20">
        <div className="flex min-w-0 flex-[1_1_600px] flex-col justify-center gap-7">
          <div className="ps-eyebrow flex items-center gap-2.5">
            <span aria-hidden="true" className="h-2 w-2 bg-ps-accent" />
            U.S. real estate analytics
          </div>
          <h1 className="text-[42px] font-semibold leading-[0.98] tracking-[-0.04em] sm:text-[64px] lg:text-[84px] lg:leading-[0.96]">
            Housing market intelligence, measured.
          </h1>
          <p className="max-w-[540px] text-[17px] leading-normal text-ps-ink-2 md:text-[19px]">
            Compare cities, track rent and price trends, and evaluate rental returns in one workspace
            {marketCount != null ? `, ${marketCount} U.S. markets` : ''}, all from public data.
          </p>

          <form onSubmit={submit} role="search" className="flex max-w-[640px] flex-col sm:flex-row">
            <label className="flex h-[56px] items-center gap-3 border border-ps-ink bg-ps-field px-4 sm:h-[60px] sm:flex-1 text-ps-muted focus-within:outline focus-within:outline-2 focus-within:outline-ps-accent">
              <Search size={20} aria-hidden="true" />
              <span className="ps-sr-only">Search markets</span>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="City, state, county, or metro"
                className="min-w-0 flex-1 bg-transparent text-[17px] text-ps-ink outline-none placeholder:text-ps-muted"
              />
            </label>
            <button
              type="submit"
              className="ps-focus flex h-[56px] items-center justify-center gap-2.5 border border-t-0 border-ps-ink bg-ps-accent px-6 text-base font-semibold text-ps-ink ps-sweep-accent sm:h-[60px] sm:border-l-0 sm:border-t"
            >
              Explore markets <ArrowRight size={18} aria-hidden="true" />
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2 text-sm text-ps-muted">
            <span className="ps-mono mr-1 text-xs uppercase tracking-[0.08em]">Try</span>
            {EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => go(example)}
                className="ps-focus min-h-9 border border-ps-line-strong px-3 py-1.5 text-ps-ink-2 hover:border-ps-ink hover:text-ps-ink"
              >
                {example}
              </button>
            ))}
          </div>
        </div>

        <RateReadout
          rate={mortgageRate}
          observedAt={rateObservedAt}
          history={rateHistory}
          marketCount={marketCount}
          metricCount={metricCount}
        />
      </Container>
    </section>
  )
}

function RateReadout({
  rate,
  observedAt,
  history,
  marketCount,
  metricCount,
}: {
  rate: number | null
  observedAt: string | null
  history: HistoryPoint[]
  marketCount: number | null
  metricCount: number
}) {
  const chart = useMemo(() => {
    if (history.length < 2) return null
    const max = 20 // a fixed 0–20% scale reads like an instrument dial
    const points = history
      .map((point, index) => {
        const x = (index / (history.length - 1)) * 400
        const y = 116 - (Math.min(point.value, max) / max) * 112
        return `${x.toFixed(1)},${y.toFixed(1)}`
      })
      .join(' ')
    const high = history.reduce((a, b) => (b.value > a.value ? b : a))
    const low = history.reduce((a, b) => (b.value < a.value ? b : a))
    return { points, high, low, first: history[0].month.slice(0, 4), last: history[history.length - 1].month.slice(0, 4) }
  }, [history])

  return (
    <aside aria-label="30-year mortgage rate" className="flex min-w-0 flex-[1_1_400px] flex-col border border-ps-ink bg-ps-surface">
      <div className="ps-mono flex items-center justify-between border-b border-ps-ink px-5 py-3.5 text-xs uppercase tracking-[0.1em]">
        <span>Readout · 30-yr fixed</span>
        <span className="flex items-center gap-2 text-ps-ink-2">
          <span aria-hidden="true" className="h-2 w-2 rounded-full bg-ps-accent" />
          Weekly
        </span>
      </div>
      <div className="flex flex-col gap-1.5 px-5 pb-2 pt-7">
        <div className="ps-mono text-[72px] font-medium leading-none tracking-[-0.05em] md:text-[96px]">
          {rate != null ? rate.toFixed(2) : '…'}
          <span className="text-[0.5em] text-ps-muted">%</span>
        </div>
        <div className="text-sm text-ps-muted">
          {observedAt ? `Freddie Mac PMMS · survey week of ${fmtMonthDay(observedAt)}` : 'Freddie Mac PMMS'}
        </div>
      </div>
      <div className="flex flex-1 flex-col justify-end px-5 pt-4">
        {chart ? (
          <>
            <svg
              width="100%"
              height="130"
              viewBox="0 0 400 120"
              preserveAspectRatio="none"
              role="img"
              aria-label={`30-year mortgage rate, ${chart.first} to ${chart.last}`}
            >
              <path d="M0 88H400M0 60H400M0 32H400" stroke="#D3D1CB" strokeWidth="1" vectorEffect="non-scaling-stroke" />
              <polyline fill="none" stroke="#141414" strokeWidth="1.75" vectorEffect="non-scaling-stroke" points={chart.points} />
            </svg>
            <div className="ps-mono flex justify-between gap-2 pb-4 pt-1.5 text-[11px] text-ps-muted">
              <span>{chart.first}</span>
              <span>
                High {chart.high.value.toFixed(2)}% · {fmtMonth(chart.high.month)}
              </span>
              <span className="hidden sm:inline">
                Low {chart.low.value.toFixed(2)}% · {fmtMonth(chart.low.month)}
              </span>
              <span>{chart.last}</span>
            </div>
          </>
        ) : (
          <div aria-hidden="true" className="mb-4 h-[130px] animate-pulse bg-ps-track/60" />
        )}
      </div>
      <div className="grid grid-cols-2 border-t border-ps-ink">
        <div className="border-r border-ps-ink px-5 py-4">
          <div className="ps-mono text-[28px] font-medium">{marketCount ?? '…'}</div>
          <div className="text-[13px] text-ps-muted">markets tracked</div>
        </div>
        <div className="px-5 py-4">
          <div className="ps-mono text-[28px] font-medium">{metricCount}</div>
          <div className="text-[13px] text-ps-muted">metrics per market</div>
        </div>
      </div>
    </aside>
  )
}

const fmtMonthDay = (day: string) => {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year, month - 1, date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

/* Featured markets ----------------------------------------------------- */

export function FeaturedMarkets({
  markets,
  loading,
  error,
  totalCount,
  isSaved,
  onToggleSave,
}: {
  markets: MarketSummary[]
  loading: boolean
  error: string | null
  totalCount: number | null
  isSaved: (id: string) => boolean
  onToggleSave: (id: string) => void
}) {
  return (
    <section className="border-t border-ps-ink">
      <Container className="flex flex-col gap-8 pb-20 pt-16">
        <SectionHeader
          eyebrow="03 / Featured markets"
          title="Three markets, read side by side."
          action={
            <Link to="/explore" className="ps-focus flex items-center gap-2 border-b border-ps-ink py-3 font-medium hover:border-ps-accent">
              View all {totalCount ?? ''} markets <ArrowRight size={16} aria-hidden="true" />
            </Link>
          }
        />
        {error ? (
          <p className="border border-ps-line-strong bg-ps-field px-5 py-4 text-ps-ink-2">{error}</p>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
            {loading
              ? [0, 1, 2].map((index) => <MarketCardSkeleton key={index} />)
              : markets.slice(0, 3).map((market, index) => (
                  <Reveal key={market.id} delay={index * 90} className="flex">
                    <HomeMarketCard
                      market={market}
                      index={index + 1}
                      saved={isSaved(market.id)}
                      onToggleSave={onToggleSave}
                    />
                  </Reveal>
                ))}
          </div>
        )}
      </Container>
    </section>
  )
}

/* Workflow -------------------------------------------------------------- */

const STEPS = [
  { n: '01', title: 'Search', body: 'Find any market by city, state, county, or metro.', cta: 'Explore markets', to: '/explore', Icon: Search },
  { n: '02', title: 'Compare', body: 'Line up two to four markets in one metric table.', cta: 'Compare markets', to: '/compare', Icon: BarChart3 },
  { n: '03', title: 'Map', body: 'Switch between yield, rent growth, vacancy and rent-to-income layers.', cta: 'Open the map', to: '/map', Icon: MapIcon },
  { n: '04', title: 'Underwrite', body: 'Estimate cash flow, cap rate, GRM and cash-on-cash return.', cta: 'Open calculator', to: '/calculator', Icon: Calculator },
]

export function Workflow() {
  return (
    <section className="border-t border-ps-ink bg-ps-surface">
      <Container className="flex flex-col gap-10 pb-20 pt-16">
        <SectionHeader eyebrow="04 / Workflow" title="From city search to investment signal in one flow." />
        <ol className="grid grid-cols-1 border-t-2 border-ps-ink sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(({ n, title, body, cta, to, Icon }, index) => (
            <li
              key={n}
              className={[
                'flex flex-col gap-3.5 border-ps-line py-6 sm:px-7',
                index > 0 ? 'border-t sm:border-t-0' : '',
                index % 2 === 1 ? 'sm:border-l' : '',
                index === 2 ? 'sm:border-t lg:border-t-0 lg:border-l' : '',
                index === 3 ? 'sm:border-t lg:border-t-0' : '',
                index % 2 === 0 ? 'sm:pl-0 lg:pl-7' : '',
                index === 0 ? 'lg:pl-0' : '',
              ].join(' ')}
            >
              <div className="flex items-center justify-between">
                <span className="ps-mono text-sm">{n}</span>
                <Icon size={22} strokeWidth={1.75} aria-hidden="true" />
              </div>
              <h3 className="text-[22px] font-semibold">{title}</h3>
              <p className="text-[15px] leading-normal text-ps-ink-2">{body}</p>
              <Link to={to} className="ps-focus mt-auto text-sm font-medium underline underline-offset-4 hover:decoration-ps-accent">
                {cta}
              </Link>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  )
}

/* Metrics index ---------------------------------------------------------- */

export function MetricsIndex() {
  return (
    <section className="border-t border-ps-ink">
      <Container className="flex flex-col gap-9 pb-20 pt-16">
        <SectionHeader
          eyebrow="05 / Data coverage"
          title="Twelve signals in every market profile."
          action={
            <Link to="/methodology" className="ps-focus py-3 font-medium underline underline-offset-4 hover:decoration-ps-accent">
              Read the methodology
            </Link>
          }
        />
        <div className="grid grid-cols-1 border border-ps-ink bg-ps-surface md:grid-cols-3">
          {METRIC_GROUPS.map((group, groupIndex) => (
            <div key={group.title} className={groupIndex > 0 ? 'border-t border-ps-ink md:border-l md:border-t-0' : ''}>
              <div className="ps-mono bg-ps-ink px-5 py-3.5 text-xs uppercase tracking-[0.12em] text-ps-dark-text">
                {group.title}
              </div>
              <ul>
                {group.items.map((item, index) => (
                  <li
                    key={item.code}
                    className={`flex gap-4 px-5 py-4 ${index < group.items.length - 1 ? 'border-b border-ps-line' : ''}`}
                  >
                    <span className="ps-mono w-11 shrink-0 text-[13px] text-ps-muted">{item.code}</span>
                    <span className="flex flex-col gap-0.5">
                      <span className="text-base">{item.label}</span>
                      <span className="ps-mono text-[11px] uppercase tracking-[0.06em] text-ps-muted">{item.source}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Container>
    </section>
  )
}

/* AI analyst ------------------------------------------------------------- */

const SAMPLE_QUESTIONS = [
  'Which 5 cities cash-flow best right now with 25% down?',
  'Where in Florida are renters most cost-burdened?',
  "What's the 3-month forecast for Phoenix, and how accurate has it been?",
]

export function AnalystBand() {
  return (
    <section className="border-t border-ps-ink bg-ps-surface">
      <Container className="flex flex-wrap items-center gap-10 pb-20 pt-16">
        <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-5">
          <SectionHeader eyebrow="06 / AI analyst" title="Ask a question. See every lookup behind the answer." />
          <p className="max-w-[560px] text-[17px] leading-normal text-ps-ink-2">
            Ask PropSight answers from the same data as the rest of the site. Each figure comes from a data lookup you
            can see, with its source and date. No account needed to try it.
          </p>
          <Link
            to="/ask"
            className="ps-focus flex h-[52px] w-fit items-center gap-2.5 border border-ps-ink bg-ps-ink px-6 font-semibold text-white ps-sweep-dark"
          >
            <AskMark /> Ask PropSight <AiTag />
          </Link>
        </div>
        <ul className="flex min-w-0 flex-[1_1_420px] flex-col border border-ps-ink bg-ps-field">
          {SAMPLE_QUESTIONS.map((question, index) => (
            <li key={question} className={index < SAMPLE_QUESTIONS.length - 1 ? 'border-b border-ps-line' : ''}>
              <Link to="/ask" className="ps-focus group flex items-center justify-between gap-4 px-5 py-4 hover:bg-ps-surface">
                <span className="flex gap-4">
                  <span className="ps-mono shrink-0 whitespace-nowrap text-[13px] text-ps-muted">Q-{String(index + 1).padStart(2, '0')}</span>
                  <span className="text-[16px] leading-snug">{question}</span>
                </span>
                <ArrowRight size={16} aria-hidden="true" className="shrink-0 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  )
}

/* CTA band ---------------------------------------------------------------- */

export function CtaBand({ marketCount }: { marketCount: number | null }) {
  return (
    <section className="border-t border-ps-ink pt-16">
      <Container className="pb-24">
        <div className="flex flex-wrap items-center justify-between gap-7 bg-ps-ink p-8 text-ps-dark-text md:p-12">
          <div className="flex flex-col gap-2.5">
            <h2 className="text-[32px] font-semibold tracking-[-0.03em] text-white md:text-[40px]">Ready to find your next market?</h2>
            <p className="text-[17px] text-[#B5B3AD]">
              Browse all {marketCount ?? ''} markets, or jump straight into the map.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/explore" className="ps-focus flex h-[52px] items-center gap-2.5 bg-ps-accent px-6 font-semibold text-ps-ink ps-sweep-accent">
              Browse markets <ArrowRight size={18} aria-hidden="true" />
            </Link>
            <Link to="/map" className="ps-focus flex h-[52px] items-center gap-2.5 border border-ps-dark-text px-6 font-medium hover:bg-white hover:text-ps-ink">
              Open map
            </Link>
          </div>
        </div>
      </Container>
    </section>
  )
}
