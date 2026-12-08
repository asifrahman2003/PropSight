/**
 * File: src/components/charts/AnswerChart.tsx
 * Author: Asifur Rahman
 * Purpose: The line chart the AI analyst draws inside an answer (from its chart_history tool).
 */

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useAnimationSettings } from '../../context/animation'
import { fmtMonth, fmtPct, fmtUSD } from '../../lib/format'
import type { AnalystChart } from '../../services/agentApi'
import { LegendKey } from './ChartParts'
import { CHART, RESPONSIVE_CHART_INITIAL_DIMENSION } from './chartConfig'

// Up to four lines: ink and accent, then the same two dashed, so every line
// stays distinct in the site's two-colour palette.
const LINE_STYLES = [
  { color: CHART.ink, dashed: false },
  { color: CHART.accent, dashed: false },
  { color: CHART.ink, dashed: true },
  { color: CHART.accent, dashed: true },
]

/** Axis label: "$412k" / "$1,850" for dollars, "6.2%" for percentages. */
const axisValue = (unit: AnalystChart['unit'], value: number) => {
  if (unit === 'percent') return `${value.toFixed(1)}%`
  return value >= 10_000 ? `$${Math.round(value / 1000)}k` : `$${Math.round(value).toLocaleString('en-US')}`
}

const exactValue = (unit: AnalystChart['unit'], value: number) => (unit === 'percent' ? fmtPct(value, 2) : fmtUSD(value))

/**
 * Every point here came from PropSight's database through the analyst's
 * chart_history tool; the model chose what to chart, never the values.
 */
export function AnswerChart({ chart }: { chart: AnalystChart }) {
  const motion = useAnimationSettings()
  const first = chart.points[0]?.month
  const last = chart.points.at(-1)?.month

  return (
    <figure className="m-0 border border-ps-ink bg-ps-surface">
      <figcaption className="flex flex-wrap items-center justify-between gap-3 border-b border-ps-ink px-5 py-3">
        <span className="text-[17px] font-semibold">{chart.title}</span>
        <span className="flex flex-wrap gap-4">
          {chart.series.map((series, index) => (
            <LegendKey key={series.key} label={series.name} {...LINE_STYLES[index % LINE_STYLES.length]} />
          ))}
        </span>
      </figcaption>
      <div className="h-64 min-w-0 px-3 pt-4 sm:h-72">
        <ResponsiveContainer width="100%" height="100%" initialDimension={RESPONSIVE_CHART_INITIAL_DIMENSION}>
          <LineChart data={chart.points} margin={{ left: 0, right: 12, top: 4 }}>
            <CartesianGrid vertical={false} stroke={CHART.grid} />
            <XAxis
              dataKey="month"
              tick={CHART.tick}
              axisLine={{ stroke: CHART.ink }}
              tickLine={false}
              minTickGap={36}
              tickFormatter={(month: string) => month.slice(0, 4)}
            />
            <YAxis
              domain={['auto', 'auto']}
              tick={CHART.tick}
              axisLine={false}
              tickLine={false}
              width={chart.unit === 'percent' ? 48 : 56}
              tickFormatter={(value: number) => axisValue(chart.unit, value)}
            />
            <Tooltip
              contentStyle={CHART.tooltip}
              labelStyle={CHART.tooltipLabel}
              itemStyle={CHART.tooltipItem}
              labelFormatter={(month) => fmtMonth(String(month))}
              formatter={(value, name) => [exactValue(chart.unit, Number(value)), name]}
            />
            {chart.series.map((series, index) => {
              const style = LINE_STYLES[index % LINE_STYLES.length]
              return (
                <Line
                  key={series.key}
                  type="monotone"
                  dataKey={series.key}
                  name={series.name}
                  stroke={style.color}
                  strokeWidth={2}
                  strokeDasharray={style.dashed ? '6 4' : undefined}
                  dot={false}
                  // A city missing a month leaves a gap rather than a made-up line.
                  connectNulls={false}
                  isAnimationActive={!motion.reducedMotion}
                  animationDuration={motion.durations.chartDraw}
                  animationEasing={motion.easings.chart}
                />
              )
            })}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="border-t border-ps-line px-5 py-3 text-[13px] text-ps-muted">
        {chart.source}
        {first && last ? `, ${fmtMonth(first)} to ${fmtMonth(last)}` : ''}. Values from PropSight’s database, not the AI.
      </p>
    </figure>
  )
}
