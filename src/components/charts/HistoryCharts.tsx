/**
 * File: src/components/charts/HistoryCharts.tsx
 * Author: Asifur Rahman
 * Purpose: Long-term charts: a market's home value and rent, and the 30-year mortgage rate.
 */

import { useEffect, useMemo, useState } from 'react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useAnimationSettings } from '../../context/animation'
import { fmtMonth, fmtPct, fmtUSD } from '../../lib/format'
import { marketsApi } from '../../services/marketsApi'
import type { HistoryPoint, MarketHistory, MortgageRateHistory } from '../../types/market'
import { ChartHeader, LegendKey, RangeSwitch } from './ChartParts'
import { CHART, RESPONSIVE_CHART_INITIAL_DIMENSION } from './chartConfig'

const RANGES = { '1Y': 12, '5Y': 60, '10Y': 120, All: Infinity } as const
type RangeLabel = keyof typeof RANGES
const RANGE_LABELS = Object.keys(RANGES) as RangeLabel[]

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
  ticks ? month.slice(0, 4) : fmtMonth(month)

/** "first → last (+x%)" for one series over the visible range. */
const describeChange = (points: HistoryPoint[]) => {
  if (points.length < 2) return null

  const first = points[0]
  const last = points[points.length - 1]
  const change = (last.value / first.value - 1) * 100

  return `${fmtUSD(first.value)} (${fmtMonth(first.month)}) → ${fmtUSD(last.value)} (${fmtMonth(last.month)}), ${
    change >= 0 ? '+' : '−'
  }${Math.abs(change).toFixed(0)}%`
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

    const lastMonth = history.homeValue[history.homeValue.length - 1].month
    const homeValue = withinRange(history.homeValue, RANGES[range], lastMonth)
    const rent = withinRange(history.rent, RANGES[range], lastMonth)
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
    <section className="flex min-w-0 flex-col border border-ps-ink bg-ps-surface">
      <ChartHeader eyebrow="Trend" title="Rent vs home value">
        <LegendKey color={CHART.ink} label="Home value" />
        <LegendKey color={CHART.accent} label="Rent" />
        {view ? <RangeSwitch options={RANGE_LABELS} value={range} onChange={setRange} /> : null}
      </ChartHeader>

      <div className="h-64 min-w-0 w-full px-3 pt-6 sm:h-[300px]">
        {error ? (
          <p className="flex h-full items-center justify-center text-sm text-ps-muted">History could not be loaded.</p>
        ) : !view ? (
          <div aria-label="Loading history" className="h-full animate-pulse bg-ps-track/50" />
        ) : (
          <ResponsiveContainer width="100%" height="100%" initialDimension={RESPONSIVE_CHART_INITIAL_DIMENSION}>
            <LineChart data={view.data}>
              <CartesianGrid vertical={false} stroke={CHART.grid} />
              <XAxis
                dataKey="month"
                tick={CHART.tick}
                axisLine={{ stroke: CHART.ink }}
                tickLine={false}
                ticks={view.ticks}
                minTickGap={view.ticks ? 4 : 28}
                tickFormatter={tickLabel(view.ticks)}
              />
              {/* Axes fit the data rather than starting at $0, so real moves are visible. */}
              <YAxis
                yAxisId="home"
                domain={['auto', 'auto']}
                tick={CHART.tick}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: number) => `$${Math.round(v / 1000)}k`}
                width={52}
              />
              <YAxis
                yAxisId="rent"
                orientation="right"
                domain={['auto', 'auto']}
                tick={CHART.tick}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: number) => `$${Math.round(v).toLocaleString()}`}
                width={58}
              />
              <Tooltip
                contentStyle={CHART.tooltip}
                labelStyle={CHART.tooltipLabel}
                itemStyle={CHART.tooltipItem}
                labelFormatter={(month) => fmtMonth(String(month))}
                formatter={(value, name) => (value == null ? ['Not available', name] : [fmtUSD(Number(value)), name])}
              />
              <Line
                yAxisId="home"
                type="monotone"
                dataKey="homeValue"
                name="Home value"
                stroke={CHART.ink}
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
                name="Rent"
                stroke={CHART.accent}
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
        <div className="flex flex-col gap-1 border-t border-ps-line px-5 py-4 text-sm text-ps-ink-2">
          {describeChange(view.homeValue) ? (
            <p>
              <span className="font-semibold text-ps-ink">Home value:</span>{' '}
              <span className="ps-mono">{describeChange(view.homeValue)}</span>
            </p>
          ) : null}
          {describeChange(view.rent) ? (
            <p>
              <span className="font-semibold text-ps-ink">Rent:</span> <span className="ps-mono">{describeChange(view.rent)}</span>
            </p>
          ) : null}
          <p className="text-[13px] text-ps-muted">
            Zillow Home Value Index and Observed Rent Index, monthly.
            {history?.rent[0] ? ` Rent data starts in ${fmtMonth(history.rent[0].month)} for this city.` : ''}
          </p>
        </div>
      ) : null}
    </section>
  )
}

/** The 30-year rate since 1971 with latest/high/low stats; `embedded` drops the outer panel. */
export const MortgageRateHistoryChart = ({ embedded = false }: { embedded?: boolean }) => {
  const motion = useAnimationSettings()
  const [history, setHistory] = useState<MortgageRateHistory | null>(null)
  const [range, setRange] = useState<RangeLabel>('10Y')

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
    return all.length ? withinRange(all, RANGES[range], all[all.length - 1].month) : []
  }, [history, range])

  if (!points.length) {
    return <div aria-label="Loading mortgage rate history" className="h-[340px] animate-pulse bg-ps-track/50" />
  }

  const ticks = yearTicks(points)
  const latest = points[points.length - 1]
  const peak = points.reduce((best, point) => (point.value > best.value ? point : best))
  const low = points.reduce((best, point) => (point.value < best.value ? point : best))

  const body = (
    <div className="flex flex-col lg:flex-row">
      <dl className="grid grid-cols-3 border-b border-ps-line lg:w-[260px] lg:grid-cols-1 lg:border-b-0 lg:border-r">
        {[
          { label: 'Latest', value: fmtPct(latest.value, 2), note: `${fmtMonth(latest.month)} average so far` },
          { label: 'Range high', value: fmtPct(peak.value, 2), note: fmtMonth(peak.month) },
          { label: 'Range low', value: fmtPct(low.value, 2), note: fmtMonth(low.month) },
        ].map((item, index) => (
          <div key={item.label} className={`px-5 py-4 ${index > 0 ? 'border-l border-ps-line lg:border-l-0 lg:border-t' : ''}`}>
            <dt className="ps-mono text-[11px] uppercase tracking-[0.1em] text-ps-muted">{item.label}</dt>
            <dd className="ps-mono mt-1.5 text-[24px] md:text-[30px]">{item.value}</dd>
            <dd className="text-xs text-ps-muted">{item.note}</dd>
          </div>
        ))}
      </dl>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4">
          <span className="flex flex-wrap gap-4">
            <LegendKey color={CHART.ink} label="30-year fixed" />
            <LegendKey color={CHART.accent} label="Today" dashed />
          </span>
          <RangeSwitch options={RANGE_LABELS} value={range} onChange={setRange} />
        </div>
        <div className="h-56 min-w-0 w-full px-3 pt-4">
          <ResponsiveContainer width="100%" height="100%" initialDimension={RESPONSIVE_CHART_INITIAL_DIMENSION}>
            <LineChart data={points}>
              <CartesianGrid vertical={false} stroke={CHART.grid} />
              <XAxis
                dataKey="month"
                tick={CHART.tick}
                axisLine={{ stroke: CHART.ink }}
                tickLine={false}
                ticks={ticks}
                minTickGap={ticks ? 4 : 28}
                tickFormatter={tickLabel(ticks)}
              />
              <YAxis
                domain={['auto', 'auto']}
                tick={CHART.tick}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: number) => `${v}%`}
                width={40}
              />
              <Tooltip
                contentStyle={CHART.tooltip}
                labelStyle={CHART.tooltipLabel}
                itemStyle={CHART.tooltipItem}
                labelFormatter={(month) => fmtMonth(String(month))}
                formatter={(value) => [fmtPct(Number(value), 2), '30-year rate']}
              />
              <ReferenceLine y={latest.value} stroke={CHART.accent} strokeDasharray="5 4" />
              <Line
                type="monotone"
                dataKey="value"
                stroke={CHART.ink}
                strokeWidth={2}
                dot={false}
                isAnimationActive={!motion.reducedMotion}
                animationDuration={motion.durations.chartDraw}
                animationEasing={motion.easings.chart}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <p className="px-5 pb-4 pt-2 text-[13px] text-ps-muted">
          Freddie Mac Primary Mortgage Market Survey, monthly average of weekly rates.
        </p>
      </div>
    </div>
  )

  if (embedded) return body

  return (
    <section className="flex min-w-0 flex-col border border-ps-ink bg-ps-surface">
      <ChartHeader
        eyebrow="Financing context"
        title={`30-year mortgage rate, ${points[0].month.slice(0, 4)}–${latest.month.slice(0, 4)}`}
      />
      {body}
    </section>
  )
}
