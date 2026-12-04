import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { MarketData } from '../../types/market'
import { RESPONSIVE_CHART_INITIAL_DIMENSION } from './chartConfig'

type ComparisonBarChartProps = {
  markets: MarketData[]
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

const legendStyle = { fontSize: 11, color: '#71717a' }

const pctFormatter = (value: unknown) => `${Number(value ?? 0).toFixed(1)}%`
const signedPctFormatter = (value: unknown) => {
  const number = Number(value ?? 0)

  return `${number > 0 ? '+' : ''}${number.toFixed(1)}%`
}

function ChartPanel({
  title,
  subtitle,
  note,
  children,
}: {
  title: string
  subtitle: string
  note?: string
  children: React.ReactNode
}) {
  return (
    <div className="min-w-0 border border-white/10 bg-black p-4 sm:p-5">
      <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">{title}</p>
      <p className="mt-1 font-heading text-base font-semibold text-white">{subtitle}</p>
      {note ? <p className="mt-1 text-xs text-zinc-600">{note}</p> : null}
      <div className="mt-4 h-60 min-w-0 w-full sm:mt-5 sm:h-64">{children}</div>
    </div>
  )
}

export const ComparisonBarChart = ({ markets }: ComparisonBarChartProps) => {
  const chartData = markets.map((m) => ({
    market: m.city,
    homeGrowth: m.metrics.homeGrowthYoY,
    rentGrowth: m.metrics.rentGrowthYoY,
    rentToPrice: m.metrics.rentToPriceRatio,
    vacancyRate:
      m.dataCoverage?.vacancyRate === false
        ? undefined
        : m.metrics.vacancyRate,
  }))
  const largestGrowthMagnitude = Math.max(
    2,
    ...chartData.flatMap(({ homeGrowth, rentGrowth }) => [
      Math.abs(homeGrowth),
      Math.abs(rentGrowth),
    ]),
  )
  const growthDomainLimit = Math.ceil(largestGrowthMagnitude * 2) / 2
  const growthTicks = [
    -growthDomainLimit,
    -growthDomainLimit / 2,
    0,
    growthDomainLimit / 2,
    growthDomainLimit,
  ]

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <ChartPanel
        title="YoY Growth"
        subtitle="Home Value vs Rent Appreciation"
        note="Bars below the zero line indicate year-over-year decline."
      >
        <ResponsiveContainer
          width="100%"
          height="100%"
          initialDimension={RESPONSIVE_CHART_INITIAL_DIMENSION}
        >
          <BarChart data={chartData} barCategoryGap="35%" barGap={4}>
            <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.06)" />
            <XAxis dataKey="market" tick={TICK} axisLine={false} tickLine={false} />
            <YAxis
              domain={[-growthDomainLimit, growthDomainLimit]}
              ticks={growthTicks}
              tick={TICK}
              axisLine={false}
              tickLine={false}
              tickFormatter={pctFormatter}
              width={42}
            />
            <ReferenceLine
              y={0}
              stroke="rgba(255,255,255,0.45)"
              strokeWidth={1.5}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              labelStyle={{ color: '#71717a', marginBottom: 4 }}
              formatter={signedPctFormatter}
              cursor={{ fill: 'rgba(255,255,255,0.03)' }}
            />
            <Legend wrapperStyle={legendStyle} />
            <Bar dataKey="homeGrowth" name="Home Growth %" fill="#e4e4e7" radius={2} />
            <Bar dataKey="rentGrowth" name="Rent Growth %" fill="#f59e0b" radius={2} />
          </BarChart>
        </ResponsiveContainer>
      </ChartPanel>

      <ChartPanel title="Yield & Vacancy" subtitle="Rent-to-Price Ratio vs Rental Vacancy Rate">
        <ResponsiveContainer
          width="100%"
          height="100%"
          initialDimension={RESPONSIVE_CHART_INITIAL_DIMENSION}
        >
          <BarChart data={chartData} barCategoryGap="35%" barGap={4}>
            <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.06)" />
            <XAxis dataKey="market" tick={TICK} axisLine={false} tickLine={false} />
            <YAxis tick={TICK} axisLine={false} tickLine={false} tickFormatter={pctFormatter} width={42} />
            <Tooltip
              contentStyle={tooltipStyle}
              labelStyle={{ color: '#71717a', marginBottom: 4 }}
              formatter={pctFormatter}
              cursor={{ fill: 'rgba(255,255,255,0.03)' }}
            />
            <Legend wrapperStyle={legendStyle} />
            <Bar dataKey="rentToPrice" name="Rent-to-Price %" fill="#818cf8" radius={[2, 2, 0, 0]} />
            <Bar dataKey="vacancyRate" name="Rental Vacancy %" fill="#71717a" radius={[2, 2, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartPanel>
    </div>
  )
}
