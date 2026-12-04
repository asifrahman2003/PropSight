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
import type { TrendPoint, YearlyStat } from '../../types/market'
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

type YearlyPressureChartProps = {
  data: YearlyStat[]
}

/** Every year from the first to the last, with gaps (e.g. 2020) left empty. */
const withGapYears = (data: YearlyStat[]) => {
  if (!data.length) return []

  const byYear = new Map(data.map((entry) => [entry.year, entry]))
  const first = data[0].year
  const last = data[data.length - 1].year

  return Array.from({ length: last - first + 1 }, (_, index) => {
    const year = first + index
    const entry = byYear.get(year)

    return {
      year: String(year),
      rentBurden: entry?.rentBurden ?? null,
      rentalVacancy: entry?.rentalVacancy ?? null,
    }
  })
}

export const YearlyPressureChart = ({ data }: YearlyPressureChartProps) => {
  const motion = useAnimationSettings()
  const points = withGapYears(data)
  const hasVacancy = data.some((entry) => entry.rentalVacancy !== null)
  const first = points[0]?.year
  const last = points[points.length - 1]?.year

  return (
    <article className="min-w-0 border border-white/10 bg-black p-4 md:p-5">
      <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">
        Market Pressure · {first}-{last}
      </p>
      <p className="mt-1 font-heading text-base font-semibold text-white">
        Rent Burden{hasVacancy ? ' vs Rental Vacancy' : ''} by year
      </p>
      <div className="mt-4 h-60 min-w-0 w-full sm:mt-5 sm:h-72">
        <ResponsiveContainer
          width="100%"
          height="100%"
          initialDimension={RESPONSIVE_CHART_INITIAL_DIMENSION}
        >
          <LineChart data={points}>
            <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.06)" />
            <XAxis dataKey="year" tick={TICK} axisLine={false} tickLine={false} minTickGap={12} />
            <YAxis
              yAxisId="rentBurden"
              tick={TICK}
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
                tick={TICK}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `${v}%`}
                domain={[0, 'dataMax + 1']}
                allowDecimals={false}
                width={42}
              />
            ) : null}
            <Tooltip
              contentStyle={tooltipStyle}
              labelStyle={{ color: '#71717a', marginBottom: 4 }}
              formatter={(value, name) =>
                value == null ? ['Not published', name] : [percent(Number(value)), name]
              }
            />
            <Legend wrapperStyle={{ fontSize: 11, color: '#71717a' }} />
            <Line
              yAxisId="rentBurden"
              type="monotone"
              dataKey="rentBurden"
              name="Rent Burden"
              stroke="#e4e4e7"
              strokeWidth={2}
              dot={{ r: 2.5, fill: '#e4e4e7', strokeWidth: 0 }}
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
                name="Rental Vacancy"
                stroke="#818cf8"
                strokeWidth={2}
                dot={{ r: 2.5, fill: '#818cf8', strokeWidth: 0 }}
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
      <p className="mt-3 text-xs leading-relaxed text-zinc-600">
        Census ACS 1-year estimates, which have wider margins of error than the 5-year
        survey. 2020 was not published because of the pandemic.{' '}
        {hasVacancy
          ? 'Gaps in vacancy are years the Census did not publish it for this city.'
          : 'The Census does not publish yearly rental vacancy for this city.'}{' '}
        The rental vacancy card above uses the 2020-2024 5-year estimate, available for
        every city.
      </p>
    </article>
  )
}
