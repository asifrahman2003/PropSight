import { useEffect, useMemo, useState } from 'react'
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useAnimationSettings } from '../../context/animation'
import { marketsApi } from '../../services/marketsApi'
import type { HistoryPoint, MarketHistory, MortgageRateHistory } from '../../types/market'
import { currency, percent } from '../../utils/formatters'
import { RESPONSIVE_CHART_INITIAL_DIMENSION } from './chartConfig'

const TICK = { fontSize: 11, fill: '#52525b' }

const tooltipStyle = {
  background: '#09090b',
  border: '1px solid rgba(255,255,255,0.1)',
  borderRadius: 0,
  fontSize: 12,
  color: '#e4e4e7',
  padding: '8px 12px',
}

const RANGES = [
  { label: '1Y', months: 12 },
  { label: '5Y', months: 60 },
  { label: '10Y', months: 120 },
  { label: 'All', months: Infinity },
] as const

type RangeLabel = (typeof RANGES)[number]['label']

/** "2008-09" -> "Sep 2008" */
const monthLabel = (month: string) =>
  new Date(`${month}-01T00:00:00`).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })

const monthIndex = (month: string) => {
  const [year, number] = month.split('-').map(Number)
  return year * 12 + number - 1
}

const withinRange = (points: HistoryPoint[], months: number, lastMonth: string) =>
  points.filter((point) => monthIndex(lastMonth) - monthIndex(point.month) < months)

/** Year ticks on January months, at most ~10 of them; short ranges let Recharts pick months. */
const yearTicks = (points: HistoryPoint[]) => {
  if (points.length <= 24) return undefined

  const januaries = points.filter((point) => point.month.endsWith('-01')).map((point) => point.month)
  const step = Math.ceil(januaries.length / 10)
  return januaries.filter((_, index) => index % step === 0)
}

const tickLabel = (ticks: string[] | undefined) => (month: string) =>
  ticks ? month.slice(0, 4) : monthLabel(month)

const RangeButtons = ({
  value,
  onChange,
}: {
  value: RangeLabel
  onChange: (range: RangeLabel) => void
}) => (
  <div className="flex gap-1" role="group" aria-label="Time range">
    {RANGES.map(({ label }) => (
      <button
        key={label}
        type="button"
        onClick={() => onChange(label)}
        aria-pressed={value === label}
        className={[
          'rounded-sm border px-2 py-1 font-mono text-[11px] transition',
          value === label
            ? 'border-white bg-white text-black'
            : 'border-white/15 text-zinc-400 hover:border-white/30 hover:text-white',
        ].join(' ')}
      >
        {label}
      </button>
    ))}
  </div>
)

/** "first → last (+x%)" for one series over the visible range. */
const describeChange = (points: HistoryPoint[], format: (value: number) => string) => {
  if (points.length < 2) return null

  const first = points[0]
  const last = points[points.length - 1]
  const change = (last.value / first.value - 1) * 100

  return `${format(first.value)} (${monthLabel(first.month)}) → ${format(last.value)} (${monthLabel(
    last.month,
  )}), ${change >= 0 ? '+' : ''}${change.toFixed(0)}%`
}

export const MarketHistoryChart = ({ marketId }: { marketId: string }) => {
  const motion = useAnimationSettings()
  const [history, setHistory] = useState<MarketHistory | null>(null)
  const [error, setError] = useState(false)
  const [range, setRange] = useState<RangeLabel>('All')

  useEffect(() => {
    let cancelled = false

    marketsApi
      .getMarketHistory(marketId)
      .then((result) => {
        if (!cancelled) setHistory(result)
      })
      .catch(() => {
        if (!cancelled) setError(true)
      })

    return () => {
      cancelled = true
    }
  }, [marketId])

  const view = useMemo(() => {
    if (!history || history.homeValue.length === 0) return null

    const months = RANGES.find((option) => option.label === range)?.months ?? Infinity
    const lastMonth = history.homeValue[history.homeValue.length - 1].month
    const homeValue = withinRange(history.homeValue, months, lastMonth)
    const rent = withinRange(history.rent, months, lastMonth)
    const rentByMonth = new Map(rent.map((point) => [point.month, point.value]))

    return {
      homeValue,
      rent,
      ticks: yearTicks(homeValue),
      data: homeValue.map((point) => ({
        month: point.month,
        homeValue: point.value,
        rent: rentByMonth.get(point.month) ?? null,
      })),
    }
  }, [history, range])

  return (
    <article className="min-w-0 border border-white/10 bg-black p-4 md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">
            Price &amp; Rent History
          </p>
          <p className="mt-1 font-heading text-base font-semibold text-white">
            Typical Home Value vs Typical Rent
          </p>
        </div>
        {view ? <RangeButtons value={range} onChange={setRange} /> : null}
      </div>

      <div className="mt-4 h-60 min-w-0 w-full sm:mt-5 sm:h-72">
        {error ? (
          <p className="flex h-full items-center justify-center text-sm text-zinc-500">
            History could not be loaded.
          </p>
        ) : !view ? (
          <p className="flex h-full items-center justify-center text-sm text-zinc-600">
            Loading history...
          </p>
        ) : (
          <ResponsiveContainer width="100%" height="100%" initialDimension={RESPONSIVE_CHART_INITIAL_DIMENSION}>
            <LineChart data={view.data}>
              <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.06)" />
              <XAxis
                dataKey="month"
                tick={TICK}
                axisLine={false}
                tickLine={false}
                ticks={view.ticks}
                minTickGap={view.ticks ? 4 : 28}
                tickFormatter={tickLabel(view.ticks)}
              />
              {/* Axes fit the data rather than starting at $0, so real moves are visible. */}
              <YAxis
                yAxisId="home"
                domain={['auto', 'auto']}
                tick={TICK}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: number) => `$${Math.round(v / 1000)}k`}
                width={48}
              />
              <YAxis
                yAxisId="rent"
                orientation="right"
                domain={['auto', 'auto']}
                tick={TICK}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: number) => `$${Math.round(v).toLocaleString()}`}
                width={56}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                labelStyle={{ color: '#71717a', marginBottom: 4 }}
                labelFormatter={(month) => monthLabel(String(month))}
                formatter={(value, name) =>
                  value == null ? ['Not available', name] : [currency(Number(value)), name]
                }
              />
              <Legend wrapperStyle={{ fontSize: 11, color: '#71717a' }} />
              <Line
                yAxisId="home"
                type="monotone"
                dataKey="homeValue"
                name="Home Value"
                stroke="#e4e4e7"
                strokeWidth={2}
                dot={false}
                isAnimationActive={!motion.reducedMotion}
                animationDuration={motion.durations.chartDraw}
                animationEasing={motion.easings.chart}
              />
              <Line
                yAxisId="rent"
                type="monotone"
                dataKey="rent"
                name="Typical Rent"
                stroke="#f59e0b"
                strokeWidth={2}
                dot={false}
                // Zillow occasionally skips a month (e.g. Miami, Jul 2021); bridge it.
                connectNulls
                isAnimationActive={!motion.reducedMotion}
                animationBegin={120}
                animationDuration={motion.durations.chartDraw}
                animationEasing={motion.easings.chart}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {view ? (
        <div className="mt-3 space-y-1 text-xs leading-relaxed text-zinc-500">
          {describeChange(view.homeValue, currency) ? (
            <p>
              <span className="text-zinc-300">Home value:</span> {describeChange(view.homeValue, currency)}
            </p>
          ) : null}
          {describeChange(view.rent, currency) ? (
            <p>
              <span className="text-amber-300/90">Rent:</span> {describeChange(view.rent, currency)}
            </p>
          ) : null}
          <p className="text-zinc-600">
            Zillow Home Value Index and Observed Rent Index, monthly. Rent data starts in{' '}
            {history?.rent[0] ? monthLabel(history.rent[0].month) : 'a later year'} for this city.
          </p>
        </div>
      ) : null}
    </article>
  )
}

export const MortgageRateHistoryChart = () => {
  const motion = useAnimationSettings()
  const [history, setHistory] = useState<MortgageRateHistory | null>(null)
  const [range, setRange] = useState<RangeLabel>('All')

  useEffect(() => {
    let cancelled = false

    marketsApi
      .getMortgageRateHistory()
      .then((result) => {
        if (!cancelled) setHistory(result)
      })
      // Optional context: without it the Deal Finder still works.
      .catch(() => undefined)

    return () => {
      cancelled = true
    }
  }, [])

  const points = useMemo(() => {
    const all = history?.mortgageRate30 ?? []

    if (!all.length) return []

    const months = RANGES.find((option) => option.label === range)?.months ?? Infinity
    return withinRange(all, months, all[all.length - 1].month)
  }, [history, range])

  if (!points.length) return null

  const ticks = yearTicks(points)
  const latest = points[points.length - 1]
  const peak = points.reduce((best, point) => (point.value > best.value ? point : best))
  const low = points.reduce((best, point) => (point.value < best.value ? point : best))

  return (
    <article className="min-w-0 border border-white/10 bg-black p-4 md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">
            Financing Context
          </p>
          <p className="mt-1 font-heading text-base font-semibold text-white">
            30-Year Mortgage Rate, {points[0].month.slice(0, 4)}-{latest.month.slice(0, 4)}
          </p>
        </div>
        <RangeButtons value={range} onChange={setRange} />
      </div>
      <div className="mt-4 h-44 min-w-0 w-full">
        <ResponsiveContainer width="100%" height="100%" initialDimension={RESPONSIVE_CHART_INITIAL_DIMENSION}>
          <LineChart data={points}>
            <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.06)" />
            <XAxis
              dataKey="month"
              tick={TICK}
              axisLine={false}
              tickLine={false}
              ticks={ticks}
              minTickGap={ticks ? 4 : 28}
              tickFormatter={tickLabel(ticks)}
            />
            <YAxis
              domain={['auto', 'auto']}
              tick={TICK}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v: number) => `${v}%`}
              width={40}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              labelStyle={{ color: '#71717a', marginBottom: 4 }}
              labelFormatter={(month) => monthLabel(String(month))}
              formatter={(value) => [percent(Number(value), 2), '30-year rate']}
            />
            <Line
              type="monotone"
              dataKey="value"
              stroke="#818cf8"
              strokeWidth={2}
              dot={false}
              isAnimationActive={!motion.reducedMotion}
              animationDuration={motion.durations.chartDraw}
              animationEasing={motion.easings.chart}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-zinc-500">
        Latest {percent(latest.value, 2)} ({monthLabel(latest.month)} average so far). In this range: high{' '}
        {percent(peak.value, 2)} ({monthLabel(peak.month)}), low {percent(low.value, 2)} (
        {monthLabel(low.month)}). Freddie Mac PMMS via FRED, monthly average of weekly rates.
      </p>
    </article>
  )
}
