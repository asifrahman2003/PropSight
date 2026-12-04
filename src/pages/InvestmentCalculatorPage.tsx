import { useMemo, useState } from 'react'
import { AnimatedMetricValue } from '../components/shared/AnimatedMetricValue'
import { SectionHeading } from '../components/shared/SectionHeading'
import { currency, percent } from '../utils/formatters'
import {
  calculateInvestment,
  type InvestmentInputs,
} from '../utils/investment'

const initialInputs: InvestmentInputs = {
  purchasePrice: 420000,
  downPaymentPercent: 20,
  mortgageRatePercent: 6.5,
  propertyTaxAnnual: 4200,
  insuranceAnnual: 1600,
  expectedRentMonthly: 2300,
  maintenancePercent: 8,
  vacancyPercent: 5,
}

type FieldDef = {
  key: keyof InvestmentInputs
  label: string
  prefix?: string
  suffix?: string
}

const fieldGroups: Array<{ label: string; fields: FieldDef[] }> = [
  {
    label: 'Property',
    fields: [
      { key: 'purchasePrice', label: 'Purchase Price', prefix: '$' },
      { key: 'downPaymentPercent', label: 'Down Payment', suffix: '%' },
    ],
  },
  {
    label: 'Financing',
    fields: [
      { key: 'mortgageRatePercent', label: 'Mortgage Rate', suffix: '% / yr' },
    ],
  },
  {
    label: 'Income',
    fields: [
      { key: 'expectedRentMonthly', label: 'Monthly Rent', prefix: '$', suffix: '/ mo' },
    ],
  },
  {
    label: 'Expenses',
    fields: [
      { key: 'propertyTaxAnnual', label: 'Property Tax', prefix: '$', suffix: '/ yr' },
      { key: 'insuranceAnnual', label: 'Insurance', prefix: '$', suffix: '/ yr' },
      { key: 'maintenancePercent', label: 'Maintenance Reserve', suffix: '% rent' },
      { key: 'vacancyPercent', label: 'Vacancy Rate', suffix: '% rent' },
    ],
  },
]

const resultCards = [
  {
    key: 'monthlyCashFlow' as const,
    label: 'Monthly Cash Flow',
    note: 'NOI minus mortgage payment',
    format: currency,
  },
  {
    key: 'capRate' as const,
    label: 'Cap Rate',
    note: 'Annual NOI / purchase price',
    format: percent,
  },
  {
    key: 'grossRentMultiplier' as const,
    label: 'Gross Rent Multiplier',
    note: 'Purchase price / annual rent',
    format: (v: number) => v.toFixed(2) + '×',
  },
  {
    key: 'cashOnCashReturn' as const,
    label: 'Cash-on-Cash Return',
    note: 'Annual cash flow / down payment',
    format: percent,
  },
  {
    key: 'monthlyMortgagePayment' as const,
    label: 'Monthly Mortgage',
    note: 'Principal + interest',
    format: currency,
  },
  {
    key: 'monthlyNOI' as const,
    label: 'Monthly NOI',
    note: 'Rent minus operating expenses',
    format: currency,
  },
]

export const InvestmentCalculatorPage = () => {
  const [inputs, setInputs] = useState<InvestmentInputs>(initialInputs)
  const outputs = useMemo(() => calculateInvestment(inputs), [inputs])

  const downPaymentAmount = (inputs.purchasePrice * inputs.downPaymentPercent) / 100
  const loanAmount = inputs.purchasePrice - downPaymentAmount
  const isPositive = outputs.monthlyCashFlow >= 0

  const updateField = (key: keyof InvestmentInputs, value: string) => {
    const n = Number(value)
    setInputs((s) => ({ ...s, [key]: Number.isFinite(n) ? n : 0 }))
  }

  return (
    <div className="space-y-7">
      <SectionHeading
        eyebrow="Investment Calculator"
        title="Model monthly cash flow and returns"
        description="Enter property assumptions to estimate cash flow, cap rate, gross rent multiplier, and cash-on-cash return."
      />

      <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* ── Inputs ── */}
        <div className="min-w-0 border border-white/10">
          {/* Derived summary row */}
          <div className="grid grid-cols-2 border-b border-white/10 bg-zinc-950 text-xs sm:grid-cols-3">
            {[
              ['Purchase Price', currency(inputs.purchasePrice)],
              ['Down Payment', currency(downPaymentAmount)],
              ['Loan Amount', currency(loanAmount)],
            ].map(([label, val]) => (
              <div
                key={label}
                className="border-r border-b border-white/10 px-3 py-3 last:col-span-2 last:border-b-0 last:border-r-0 sm:border-b-0 sm:px-4 sm:last:col-span-1"
              >
                <p className="text-zinc-600">{label}</p>
                <p className="mt-0.5 font-mono font-medium text-zinc-300">{val}</p>
              </div>
            ))}
          </div>

          {/* Field groups */}
          {fieldGroups.map((group) => (
            <div key={group.label}>
              <div className="border-b border-white/10 bg-zinc-950 px-4 py-2">
                <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">
                  {group.label}
                </p>
              </div>
              <div className="grid gap-px bg-white/5 sm:grid-cols-2">
                {group.fields.map(({ key, label, prefix, suffix }) => (
                  <div key={key} className="bg-black px-4 py-3">
                    <label className="block text-xs text-zinc-500">{label}</label>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      {prefix ? (
                        <span className="shrink-0 font-mono text-sm text-zinc-500">{prefix}</span>
                      ) : null}
                      <input
                        type="number"
                        value={inputs[key]}
                        onChange={(e) => updateField(key, e.target.value)}
                        className="w-full bg-transparent font-mono text-sm text-white outline-none placeholder:text-zinc-700 focus:outline-none"
                      />
                      {suffix ? (
                        <span className="shrink-0 font-mono text-xs text-zinc-600">{suffix}</span>
                      ) : null}
                    </div>
                    <div className="mt-1.5 h-px w-full bg-white/8 transition focus-within:bg-white/25" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* ── Results ── */}
        <div className="min-w-0 flex flex-col gap-4">
          {/* Cash flow status bar */}
          <div
            className={[
                'border px-4 py-4 sm:px-5',
              isPositive
                ? 'border-emerald-500/20 bg-emerald-950/20'
                : 'border-red-500/20 bg-red-950/15',
            ].join(' ')}
          >
            <p className="text-xs font-semibold uppercase tracking-widest text-zinc-500">
              Monthly Cash Flow
            </p>
            <p
              className={[
                'mt-1 break-words font-heading text-3xl font-semibold tracking-tight sm:text-4xl',
                isPositive ? 'text-emerald-400' : 'text-red-400',
              ].join(' ')}
            >
              <AnimatedMetricValue value={outputs.monthlyCashFlow} formatter={currency} />
            </p>
            <p className="mt-1 text-xs text-zinc-600">
              {isPositive ? 'Positive cash flow — property covers its costs.' : 'Negative cash flow — costs exceed income.'}
            </p>
          </div>

          {/* Metric grid */}
          <div className="grid gap-px bg-white/8 sm:grid-cols-2">
            {resultCards.slice(1).map(({ key, label, note, format }) => (
              <div key={key} className="bg-black px-4 py-4">
                <p className="text-xs uppercase tracking-wide text-zinc-600">{label}</p>
                <p className="mt-2 font-heading text-2xl font-semibold text-white">
                  <AnimatedMetricValue value={outputs[key]} formatter={format} />
                </p>
                <p className="mt-1 text-xs text-zinc-700">{note}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
