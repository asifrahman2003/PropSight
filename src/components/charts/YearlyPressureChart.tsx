/**
 * File: src/components/charts/YearlyPressureChart.tsx
 * Author: Asifur Rahman
 * Purpose: Yearly Census rent-to-income and rental vacancy chart for a market.
 */

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useAnimationSettings } from '../../context/animation'
import { fmtPct } from '../../lib/format'
import type { YearlyStat } from '../../types/market'
import { ChartHeader, LegendKey } from './ChartParts'
import { CHART, RESPONSIVE_CHART_INITIAL_DIMENSION } from './chartConfig'

/** Every year from the first to the last, with gaps (e.g. 2020) left empty. */
const withGapYears = (data: YearlyStat[]) => {
  if (!data.length) return []

  const byYear = new Map(data.map((entry) => [entry.year, entry]))
  const first = data[0].year
  const last = data[data.length - 1].year

  return Array.from({ length: last - first + 1 }, (_, index) => {
    const year = first + index
    const entry = byYear.get(year)
    return { year: String(year), rentBurden: entry?.rentBurden ?? null, rentalVacancy: entry?.rentalVacancy ?? null }
  })
}

export const YearlyPressureChart = ({ data }: { data: YearlyStat[] }) => {
  const motion = useAnimationSettings()
  const points = withGapYears(data)
  const hasVacancy = data.some((entry) => entry.rentalVacancy !== null)
  const first = points[0]?.year
  const last = points[points.length - 1]?.year

  return (
    <section className="flex min-w-0 flex-col border border-ps-ink bg-ps-surface">
      <ChartHeader eyebrow={`Market pressure · ${first}–${last}`} title={`Rent-to-income${hasVacancy ? ' vs rental vacancy' : ''} by year`}>
        <LegendKey color={CHART.ink} label="Rent-to-income" />
        {hasVacancy ? <LegendKey color={CHART.accent} label="Rental vacancy" /> : null}
      </ChartHeader>
      <div className="h-60 min-w-0 w-full px-3 pt-6 sm:h-64">
        <ResponsiveContainer width="100%" height="100%" initialDimension={RESPONSIVE_CHART_INITIAL_DIMENSION}>
          <LineChart data={points}>
            <CartesianGrid vertical={false} stroke={CHART.grid} />
            <XAxis dataKey="year" tick={CHART.tick} axisLine={{ stroke: CHART.ink }} tickLine={false} minTickGap={12} />
            <YAxis
              yAxisId="rentBurden"
              tick={CHART.tick}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => `${v}%`}
              domain={['dataMin - 1', 'dataMax + 1']}
              allowDecimals={false}
              width={42}
            />
            {hasVacancy ? (
              <YAxis
                yAxisId="vacancy"
                orientation="right"
                tick={CHART.tick}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `${v}%`}
                domain={[0, 'dataMax + 1']}
                allowDecimals={false}
                width={42}
              />
            ) : null}
            <Tooltip
              contentStyle={CHART.tooltip}
              labelStyle={CHART.tooltipLabel}
              itemStyle={CHART.tooltipItem}
              formatter={(value, name) => (value == null ? ['Not published', name] : [fmtPct(Number(value)), name])}
            />
            <Line
              yAxisId="rentBurden"
              type="monotone"
              dataKey="rentBurden"
              name="Rent-to-income"
              stroke={CHART.ink}
              strokeWidth={2}
              dot={{ r: 2.5, fill: CHART.ink, strokeWidth: 0 }}
              connectNulls={false}
              isAnimationActive={!motion.reducedMotion}
              animationDuration={motion.durations.chartDraw}
              animationEasing={motion.easings.chart}
            />
            {hasVacancy ? (
              <Line
                yAxisId="vacancy"
                type="monotone"
                dataKey="rentalVacancy"
                name="Rental vacancy"
                stroke={CHART.accent}
                strokeWidth={2}
                dot={{ r: 2.5, fill: CHART.accent, strokeWidth: 0 }}
                connectNulls={false}
                isAnimationActive={!motion.reducedMotion}
                animationBegin={120}
                animationDuration={motion.durations.chartDraw}
                animationEasing={motion.easings.chart}
              />
            ) : null}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="border-t border-ps-line px-5 py-4 text-[13px] leading-relaxed text-ps-muted">
        Census ACS 1-year estimates, which have wider margins of error than the 5-year survey. 2020 was not published
        because of the pandemic.{' '}
        {hasVacancy
          ? 'Gaps in vacancy are years the Census did not publish it for this city.'
          : 'The Census does not publish yearly rental vacancy for this city.'}{' '}
        The rental vacancy signal above uses the 5-year estimate, available for every city.
      </p>
    </section>
  )
}
