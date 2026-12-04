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
import type { TrendPoint } from '../../types/market'
import { currency, percent } from '../../utils/formatters'
import { RESPONSIVE_CHART_INITIAL_DIMENSION } from './chartConfig'

type MarketTrendChartProps = {
  data: TrendPoint[]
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

export const MarketTrendChart = ({ data }: MarketTrendChartProps) => {
  const motion = useAnimationSettings()

  return (
    <article className="min-w-0 border border-white/10 bg-black p-4 md:p-5">
      <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">
        12-Month Trend
      </p>
      <p className="mt-1 font-heading text-base font-semibold text-white">
        Home Value vs Typical Rent
      </p>
      <div className="mt-4 h-60 min-w-0 w-full sm:mt-5 sm:h-72">
        <ResponsiveContainer
          width="100%"
          height="100%"
          initialDimension={RESPONSIVE_CHART_INITIAL_DIMENSION}
        >
          <LineChart data={data}>
            <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.06)" />
            <XAxis
              dataKey="month"
              tick={TICK}
              axisLine={false}
              tickLine={false}
              minTickGap={24}
            />
            <YAxis
              yAxisId="home"
              tick={TICK}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => `$${Math.round(v / 1000)}k`}
              width={44}
            />
            <YAxis
              yAxisId="rent"
              orientation="right"
              tick={TICK}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => `$${v}`}
              width={52}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              labelStyle={{ color: '#71717a', marginBottom: 4 }}
              formatter={(value, name) => [currency(Number(value)), name]}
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
              activeDot={{ r: 4, fill: '#e4e4e7', strokeWidth: 0 }}
            />
            <Line
              yAxisId="rent"
              type="monotone"
              dataKey="rent"
              name="Typical Rent"
              stroke="#f59e0b"
              strokeWidth={2}
              dot={false}
              isAnimationActive={!motion.reducedMotion}
              animationBegin={120}
              animationDuration={motion.durations.chartDraw}
              animationEasing={motion.easings.chart}
              activeDot={{ r: 4, fill: '#f59e0b', strokeWidth: 0 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </article>
  )
}

type PressureChartProps = {
  data: TrendPoint[]
}

export const MarketPressureChart = ({ data }: PressureChartProps) => {
  const motion = useAnimationSettings()

  return (
    <article className="min-w-0 border border-white/10 bg-black p-4 md:p-5">
      <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">
        Market Pressure
      </p>
      <p className="mt-1 font-heading text-base font-semibold text-white">
        Affordability Index vs Vacancy Rate
      </p>
      <div className="mt-4 h-60 min-w-0 w-full sm:mt-5 sm:h-72">
        <ResponsiveContainer
          width="100%"
          height="100%"
          initialDimension={RESPONSIVE_CHART_INITIAL_DIMENSION}
        >
          <LineChart data={data}>
            <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.06)" />
            <XAxis
              dataKey="month"
              tick={TICK}
              axisLine={false}
              tickLine={false}
              minTickGap={24}
            />
            <YAxis
              yAxisId="affordability"
              tick={TICK}
              axisLine={false}
              tickLine={false}
              width={36}
            />
            <YAxis
              yAxisId="vacancy"
              orientation="right"
              tick={TICK}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => `${v}%`}
              width={42}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              labelStyle={{ color: '#71717a', marginBottom: 4 }}
              formatter={(value, name) =>
                name === 'Vacancy Rate'
                  ? [percent(Number(value)), name]
                  : [Number(value).toFixed(1), name]
              }
            />
            <Legend wrapperStyle={{ fontSize: 11, color: '#71717a' }} />
            <Line
              yAxisId="affordability"
              type="monotone"
              dataKey="affordability"
              name="Affordability Index"
              stroke="#e4e4e7"
              strokeWidth={2}
              dot={false}
              isAnimationActive={!motion.reducedMotion}
              animationDuration={motion.durations.chartDraw}
              animationEasing={motion.easings.chart}
              activeDot={{ r: 4, fill: '#e4e4e7', strokeWidth: 0 }}
            />
            <Line
              yAxisId="vacancy"
              type="monotone"
              dataKey="vacancyRate"
              name="Vacancy Rate"
              stroke="#818cf8"
              strokeWidth={2}
              dot={false}
              isAnimationActive={!motion.reducedMotion}
              animationBegin={120}
              animationDuration={motion.durations.chartDraw}
              animationEasing={motion.easings.chart}
              activeDot={{ r: 4, fill: '#818cf8', strokeWidth: 0 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </article>
  )
}
