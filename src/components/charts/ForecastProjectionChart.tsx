/**
 * File: src/components/charts/ForecastProjectionChart.tsx
 * Author: Asifur Rahman
 * Purpose: Chart of recent actuals and the 3-month forecast.
 */

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useAnimationSettings } from '../../context/animation'
import { fmtUSD } from '../../lib/format'
import type { ForecastPoint, TrendPoint } from '../../types/market'
import { LegendKey } from './ChartParts'
import { CHART, RESPONSIVE_CHART_INITIAL_DIMENSION } from './chartConfig'

type Props = {
  actual: TrendPoint[]
  projection: ForecastPoint[]
}

/** The last four actual months, then the projection drawn dashed from the last actual point. */
export const ForecastProjectionChart = ({ actual, projection }: Props) => {
  const motion = useAnimationSettings()
  const recent = actual.slice(-4)
  const last = recent.at(-1)
  const data = [
    ...recent.map((point) => ({
      month: point.month,
      actualHomeValue: point.homeValue,
      actualRent: point.rent,
      forecastHomeValue: point.month === last?.month ? point.homeValue : undefined,
      forecastRent: point.month === last?.month ? point.rent : undefined,
    })),
    ...projection.map((point) => ({ month: point.month, forecastHomeValue: point.homeValue, forecastRent: point.rent })),
  ]

  const line = (key: string, name: string, color: string, axis: 'home' | 'rent', dashed: boolean) => (
    <Line
      yAxisId={axis}
      type="monotone"
      dataKey={key}
      name={name}
      stroke={color}
      strokeWidth={2}
      strokeDasharray={dashed ? '6 5' : undefined}
      dot={dashed ? { r: 3, fill: color, strokeWidth: 0 } : false}
      connectNulls={false}
      isAnimationActive={!motion.reducedMotion}
      animationDuration={motion.durations.chartDraw}
      animationEasing={motion.easings.chart}
    />
  )

  return (
    <div className="flex min-w-0 flex-col">
      <div className="flex flex-wrap gap-4 px-5 pt-4">
        <LegendKey color={CHART.ink} label="Home value" />
        <LegendKey color={CHART.accent} label="Rent" />
        <LegendKey color={CHART.muted} label="Projected" dashed />
      </div>
      <div className="h-60 min-w-0 w-full px-3 pt-4 sm:h-64">
        <ResponsiveContainer width="100%" height="100%" initialDimension={RESPONSIVE_CHART_INITIAL_DIMENSION}>
          <LineChart data={data}>
            <CartesianGrid vertical={false} stroke={CHART.grid} />
            <XAxis dataKey="month" tick={CHART.tick} axisLine={{ stroke: CHART.ink }} tickLine={false} minTickGap={20} />
            <YAxis
              yAxisId="home"
              domain={['auto', 'auto']}
              tick={CHART.tick}
              axisLine={false}
              tickLine={false}
              tickFormatter={(value: number) => `$${Math.round(value / 1000)}k`}
              width={52}
            />
            <YAxis
              yAxisId="rent"
              orientation="right"
              domain={['auto', 'auto']}
              tick={CHART.tick}
              axisLine={false}
              tickLine={false}
              tickFormatter={(value: number) => `$${Math.round(value).toLocaleString()}`}
              width={58}
            />
            <Tooltip
              contentStyle={CHART.tooltip}
              labelStyle={CHART.tooltipLabel}
              itemStyle={CHART.tooltipItem}
              formatter={(value, name) => [fmtUSD(Number(value)), name]}
            />
            {line('actualHomeValue', 'Home value', CHART.ink, 'home', false)}
            {line('forecastHomeValue', 'Projected home value', CHART.ink, 'home', true)}
            {line('actualRent', 'Rent', CHART.accent, 'rent', false)}
            {line('forecastRent', 'Projected rent', CHART.accent, 'rent', true)}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
