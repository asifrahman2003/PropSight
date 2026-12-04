import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useAnimationSettings } from '../../context/animation'
import type { ForecastPoint, TrendPoint } from '../../types/market'
import { currency } from '../../utils/formatters'
import { RESPONSIVE_CHART_INITIAL_DIMENSION } from './chartConfig'

type ForecastProjectionChartProps = {
  actual: TrendPoint[]
  projection: ForecastPoint[]
  method: string
}

type ForecastChartPoint = {
  month: string
  actualHomeValue?: number
  forecastHomeValue?: number
  actualRent?: number
  forecastRent?: number
}

const TICK = { fontSize: 11, fill: '#52525b' }

const tooltipStyle = {
  background: '#09090b',
  border: '1px solid rgba(255,255,255,0.1)',
  borderRadius: 0,
  fontSize: 12,
  color: '#e4e4e7',
  padding: '8px 12px',
}

export const ForecastProjectionChart = ({
  actual,
  projection,
  method,
}: ForecastProjectionChartProps) => {
  const motion = useAnimationSettings()
  const recentActual = actual.slice(-4)
  const lastActual = recentActual.at(-1)
  const chartData: ForecastChartPoint[] = [
    ...recentActual.map((point) => ({
      month: point.month,
      actualHomeValue: point.homeValue,
      actualRent: point.rent,
      forecastHomeValue:
        point.month === lastActual?.month ? point.homeValue : undefined,
      forecastRent: point.month === lastActual?.month ? point.rent : undefined,
    })),
    ...projection.map((point) => ({
      month: point.month,
      forecastHomeValue: point.homeValue,
      forecastRent: point.rent,
    })),
  ]

  return (
    <article className="min-w-0 border border-white/10 bg-black p-4 md:p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">
            Forecast
          </p>
          <p className="mt-1 font-heading text-base font-semibold text-white">
            3-Month Price &amp; Rent Projection
          </p>
        </div>
        <p className="max-w-sm text-xs leading-relaxed text-zinc-600">
          Baseline method: {method}
        </p>
      </div>

      <div className="mt-4 h-60 min-w-0 w-full sm:mt-5 sm:h-72">
        <ResponsiveContainer
          width="100%"
          height="100%"
          initialDimension={RESPONSIVE_CHART_INITIAL_DIMENSION}
        >
          <LineChart data={chartData}>
            <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.06)" />
            <XAxis
              dataKey="month"
              tick={TICK}
              axisLine={false}
              tickLine={false}
              minTickGap={20}
            />
            <YAxis
              yAxisId="home"
              tick={TICK}
              axisLine={false}
              tickLine={false}
              tickFormatter={(value) => `$${Math.round(value / 1000)}k`}
              width={44}
            />
            <YAxis
              yAxisId="rent"
              orientation="right"
              tick={TICK}
              axisLine={false}
              tickLine={false}
              tickFormatter={(value) => `$${value}`}
              width={52}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              labelStyle={{ color: '#71717a', marginBottom: 4 }}
              formatter={(value, name) => [currency(Number(value)), name]}
            />
            <Line
              yAxisId="home"
              type="monotone"
              dataKey="actualHomeValue"
              name="Actual Home Value"
              stroke="#e4e4e7"
              strokeWidth={2}
              dot={false}
              connectNulls={false}
              isAnimationActive={!motion.reducedMotion}
              animationDuration={motion.durations.chartDraw}
              animationEasing={motion.easings.chart}
            />
            <Line
              yAxisId="home"
              type="monotone"
              dataKey="forecastHomeValue"
              name="Forecast Home Value"
              stroke="#f59e0b"
              strokeDasharray="6 6"
              strokeWidth={2}
              dot={{ r: 3, fill: '#f59e0b', strokeWidth: 0 }}
              connectNulls={false}
              isAnimationActive={!motion.reducedMotion}
              animationBegin={120}
              animationDuration={motion.durations.chartDraw}
              animationEasing={motion.easings.chart}
            />
            <Line
              yAxisId="rent"
              type="monotone"
              dataKey="actualRent"
              name="Actual Rent"
              stroke="#71717a"
              strokeWidth={2}
              dot={false}
              connectNulls={false}
              isAnimationActive={!motion.reducedMotion}
              animationDuration={motion.durations.chartDraw}
              animationEasing={motion.easings.chart}
            />
            <Line
              yAxisId="rent"
              type="monotone"
              dataKey="forecastRent"
              name="Forecast Rent"
              stroke="#22c55e"
              strokeDasharray="6 6"
              strokeWidth={2}
              dot={{ r: 3, fill: '#22c55e', strokeWidth: 0 }}
              connectNulls={false}
              isAnimationActive={!motion.reducedMotion}
              animationBegin={120}
              animationDuration={motion.durations.chartDraw}
              animationEasing={motion.easings.chart}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </article>
  )
}
