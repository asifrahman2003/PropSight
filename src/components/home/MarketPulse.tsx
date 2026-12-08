/**
 * File: src/components/home/MarketPulse.tsx
 * Author: Asifur Rahman
 * Purpose: Home page Market pulse: national medians, the rent-to-price distribution and the forecast track record.
 */

import { ArrowRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useAnimationSettings } from '../../context/animation'
import { changeColor, fmtChange, fmtDay, fmtMonth, fmtPct, fmtUSD } from '../../lib/format'
import { marketsApi } from '../../services/marketsApi'
import type { MarketOverview } from '../../types/market'
import { CHART, RESPONSIVE_CHART_INITIAL_DIMENSION } from '../charts/chartConfig'
import { Container } from '../ui/primitives'
import { SectionHeader } from './HomeSections'

/** Rent-to-price bins at or above this share are highlighted. */
const STRONG_YIELD = 7

/**
 * "Market pulse": national headline figures across every tracked city, the
 * spread of rental yields, and the forecast's measured track record.
 */
export function MarketPulse() {
  const motion = useAnimationSettings()
  const [overview, setOverview] = useState<MarketOverview | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    marketsApi
      .getOverview()
      .then((result) => {
        if (!cancelled) setOverview(result)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  // The rest of the home page works without it.
  if (failed) return null

  const kpis = overview
    ? [
        {
          label: 'Median home value',
          value: fmtUSD(overview.medians.homeValue),
          change: overview.medians.homeGrowthYoY,
          note: 'year over year',
        },
        {
          label: 'Median rent',
          value: `${fmtUSD(overview.medians.rent)}/mo`,
          change: overview.medians.rentGrowthYoY,
          note: 'year over year',
        },
        { label: 'Median rent-to-price', value: fmtPct(overview.medians.rentToPrice), note: 'annual rent ÷ home value' },
        {
          label: 'Cities that cash-flow',
          value: `${overview.cashFlowPositive} of ${overview.markets}`,
          note: `${overview.dealAssumptions.downPaymentPercent}% down at ${fmtPct(overview.dealAssumptions.mortgageRatePercent, 2)}`,
          accent: true,
        },
      ]
    : []

  const accuracy = overview?.forecastAccuracy
  const accuracyRows = accuracy
    ? (['homeValue', 'rent'] as const).map((metric) => ({
        label: metric === 'homeValue' ? 'Home value' : 'Rent',
        model: accuracy.metrics[metric].mape,
        naive: accuracy.metrics[metric].naiveMape,
      }))
    : []
  const accuracyScale = Math.max(1, ...accuracyRows.flatMap((row) => [row.model ?? 0, row.naive ?? 0])) * 1.15

  return (
    <section className="border-t border-ps-ink">
      <Container className="flex flex-col gap-8 pb-20 pt-16">
        <SectionHeader
          eyebrow="02 / Market pulse"
          title="The U.S. rental market, measured."
          action={
            <span className="ps-mono text-xs uppercase tracking-[0.1em] text-ps-muted">
              {overview?.dataMonth ? `Data through ${fmtMonth(overview.dataMonth)}` : 'Loading…'}
              {overview?.lastRefresh ? ` · refreshed ${fmtDay(overview.lastRefresh)}` : ''}
            </span>
          }
        />

        {/* KPI strip */}
        <dl className="grid grid-cols-1 border border-ps-ink bg-ps-surface sm:grid-cols-2 lg:grid-cols-4">
          {(overview ? kpis : Array.from({ length: 4 }, () => null)).map((kpi, index) => (
            <div
              key={kpi?.label ?? index}
              className={[
                'flex min-h-[132px] flex-col gap-1.5 px-6 py-5',
                index > 0 ? 'border-t border-ps-ink sm:border-t-0' : '',
                index % 2 === 1 ? 'sm:border-l' : '',
                index >= 2 ? 'sm:border-t lg:border-t-0' : '',
                index === 2 ? 'lg:border-l' : '',
                kpi?.accent ? 'bg-ps-ink text-white' : '',
              ].join(' ')}
            >
              {kpi ? (
                <>
                  <dt className={`ps-mono text-[11px] uppercase tracking-[0.1em] ${kpi.accent ? 'text-[#B5B3AD]' : 'text-ps-muted'}`}>{kpi.label}</dt>
                  <dd className={`ps-mono text-[30px] tracking-[-0.03em] md:text-[34px] ${kpi.accent ? 'text-ps-accent' : ''}`}>{kpi.value}</dd>
                  <dd className={`text-[13px] ${kpi.accent ? 'text-[#B5B3AD]' : 'text-ps-muted'}`}>
                    {kpi.change != null ? (
                      <span className={`ps-mono mr-1.5 ${changeColor(kpi.change)}`}>{fmtChange(kpi.change)}</span>
                    ) : null}
                    {kpi.note}
                  </dd>
                </>
              ) : (
                <div aria-hidden="true" className="flex flex-col gap-3">
                  <div className="h-3 w-28 animate-pulse bg-ps-track" />
                  <div className="h-8 w-36 animate-pulse bg-ps-track" />
                </div>
              )}
            </div>
          ))}
        </dl>

        <div className="flex flex-wrap gap-6">
          {/* Yield distribution */}
          <section className="flex min-w-0 flex-[1_1_560px] flex-col border border-ps-ink bg-ps-surface">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ps-ink px-5 py-3">
              <div className="flex flex-col gap-0.5">
                <span className="ps-mono text-xs uppercase tracking-[0.12em] text-ps-muted">Distribution</span>
                <span className="text-[18px] font-semibold">Rent-to-price across {overview?.markets ?? '…'} cities</span>
              </div>
              <span className="flex items-center gap-2 text-[13px]">
                <span aria-hidden="true" className="h-3 w-3 bg-ps-accent" /> {STRONG_YIELD}%+ (strong yield)
              </span>
            </div>
            <div className="h-64 min-w-0 px-3 pt-5">
              {overview ? (
                <ResponsiveContainer width="100%" height="100%" initialDimension={RESPONSIVE_CHART_INITIAL_DIMENSION}>
                  <BarChart data={overview.rentToPriceDistribution} margin={{ left: 0, right: 8 }}>
                    <CartesianGrid vertical={false} stroke={CHART.grid} />
                    <XAxis dataKey="label" tick={CHART.tick} axisLine={{ stroke: CHART.ink }} tickLine={false} interval={0} angle={0} />
                    <YAxis tick={CHART.tick} axisLine={false} tickLine={false} allowDecimals={false} width={32} />
                    <Tooltip
                      cursor={{ fill: 'rgba(20,20,20,0.05)' }}
                      contentStyle={CHART.tooltip}
                      labelStyle={CHART.tooltipLabel}
                      itemStyle={CHART.tooltipItem}
                      formatter={(value) => [`${value} cities`, 'Rent-to-price']}
                    />
                    <Bar dataKey="count" isAnimationActive={!motion.reducedMotion} animationDuration={motion.durations.chartDraw}>
                      {overview.rentToPriceDistribution.map((bin) => {
                        const low = Number.parseFloat(bin.label.replace(/[<%+]/g, ''))
                        const strong = !bin.label.startsWith('<') && low >= STRONG_YIELD
                        return <Cell key={bin.label} fill={strong ? CHART.accent : CHART.ink} />
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div aria-hidden="true" className="h-full animate-pulse bg-ps-track/50" />
              )}
            </div>
            <p className="border-t border-ps-line px-5 py-3.5 text-[13px] text-ps-muted">
              Number of cities in each band. Most U.S. cities sit between 4% and 6%;
              the orange bars are the markets where rent is strongest relative to price.{' '}
              <Link to="/map" className="ps-focus font-medium text-ps-ink underline underline-offset-4">
                See them on the map
              </Link>
            </p>
          </section>

          {/* Forecast track record */}
          <section className="flex min-w-0 flex-[1_1_360px] flex-col border border-ps-ink bg-ps-surface">
            <div className="flex flex-col gap-0.5 border-b border-ps-ink px-5 py-3">
              <span className="ps-mono text-xs uppercase tracking-[0.12em] text-ps-muted">Model track record</span>
              <span className="text-[18px] font-semibold">3-month forecast error</span>
            </div>
            <div className="flex flex-1 flex-col gap-5 px-5 py-5">
              {accuracyRows.length ? (
                accuracyRows.map((row) => (
                  <div key={row.label} className="flex flex-col gap-2">
                    <span className="text-sm font-semibold">{row.label}</span>
                    {[
                      { name: 'PropSight', value: row.model, color: 'bg-ps-accent' },
                      { name: '“No change”', value: row.naive, color: 'bg-ps-ink' },
                    ].map((bar) => (
                      <div key={bar.name} className="grid grid-cols-[92px_minmax(0,1fr)_56px] items-center gap-2.5">
                        <span className="ps-mono text-[11px] uppercase tracking-[0.06em] text-ps-muted">{bar.name}</span>
                        <div className="h-3 bg-ps-track">
                          <div className={`h-3 ${bar.color}`} style={{ width: `${((bar.value ?? 0) / accuracyScale) * 100}%` }} />
                        </div>
                        <span className="ps-mono text-right text-sm">{bar.value != null ? fmtPct(bar.value, 2) : 'n/a'}</span>
                      </div>
                    ))}
                  </div>
                ))
              ) : (
                <div aria-hidden="true" className="h-40 animate-pulse bg-ps-track/50" />
              )}
            </div>
            <p className="border-t border-ps-line px-5 py-3.5 text-[13px] text-ps-muted">
              Average miss on held-out data{accuracy?.since ? ` since ${fmtMonth(accuracy.since)}` : ''}, against simply assuming
              no change. Lower is better.{' '}
              <Link to="/methodology#accuracy" className="ps-focus inline-flex items-center gap-1 font-medium text-ps-ink underline underline-offset-4">
                Methodology <ArrowRight size={12} aria-hidden="true" />
              </Link>
            </p>
          </section>
        </div>
      </Container>
    </section>
  )
}
