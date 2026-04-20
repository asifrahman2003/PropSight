import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { MarketData } from '../../types/market'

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

const pctFormatter = (v: number) => `${v.toFixed(1)}%`

function ChartPanel({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle: string
  children: React.ReactNode
}) {
  return (
    <div className="border border-white/10 bg-black p-5">
      <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">{title}</p>
      <p className="mt-1 font-heading text-base font-semibold text-white">{subtitle}</p>
      <div className="mt-5 h-64 w-full">{children}</div>
    </div>
  )
}

export const ComparisonBarChart = ({ markets }: ComparisonBarChartProps) => {
  const chartData = markets.map((m) => ({
    market: m.city,
    homeGrowth: m.metrics.homeGrowthYoY,
    rentGrowth: m.metrics.rentGrowthYoY,
    rentToPrice: m.metrics.rentToPriceRatio,
    vacancyRate: m.metrics.vacancyRate,
  }))

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <ChartPanel title="YoY Growth" subtitle="Home Value vs Rent Appreciation">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} barCategoryGap="35%" barGap={4}>
            <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.06)" />
            <XAxis dataKey="market" tick={TICK} axisLine={false} tickLine={false} />
            <YAxis tick={TICK} axisLine={false} tickLine={false} tickFormatter={pctFormatter} width={42} />
            <Tooltip
              contentStyle={tooltipStyle}
              labelStyle={{ color: '#71717a', marginBottom: 4 }}
              formatter={(v: number) => `${v.toFixed(1)}%`}
              cursor={{ fill: 'rgba(255,255,255,0.03)' }}
            />
            <Legend wrapperStyle={legendStyle} />
            <Bar dataKey="homeGrowth" name="Home Growth %" fill="#e4e4e7" radius={[2, 2, 0, 0]} />
            <Bar dataKey="rentGrowth" name="Rent Growth %" fill="#f59e0b" radius={[2, 2, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartPanel>

      <ChartPanel title="Yield & Vacancy" subtitle="Rent-to-Price Ratio vs Vacancy Rate">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} barCategoryGap="35%" barGap={4}>
            <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.06)" />
            <XAxis dataKey="market" tick={TICK} axisLine={false} tickLine={false} />
            <YAxis tick={TICK} axisLine={false} tickLine={false} tickFormatter={pctFormatter} width={42} />
            <Tooltip
              contentStyle={tooltipStyle}
              labelStyle={{ color: '#71717a', marginBottom: 4 }}
              formatter={(v: number) => `${v.toFixed(1)}%`}
              cursor={{ fill: 'rgba(255,255,255,0.03)' }}
            />
            <Legend wrapperStyle={legendStyle} />
            <Bar dataKey="rentToPrice" name="Rent-to-Price %" fill="#818cf8" radius={[2, 2, 0, 0]} />
            <Bar dataKey="vacancyRate" name="Vacancy Rate %" fill="#71717a" radius={[2, 2, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartPanel>
    </div>
  )
}
