/**
 * File: src/components/calculator/CalculatorResults.tsx
 * Author: Asifur Rahman
 * Purpose: Investment calculator results: cash flow, outflow breakdown and return metrics.
 */

import type { ReactNode } from 'react'
import { breakEvenRent, fmtPct, fmtUSD } from '../../lib/format'
import type { InvestmentInputs, InvestmentOutputs } from '../../utils/investment'
import { StatTile } from '../ui/primitives'

type Props = {
  inputs: InvestmentInputs
  outputs: InvestmentOutputs
  /** Actions row at the bottom (links/buttons). */
  actions?: ReactNode
}

/** Right-hand results panel: cash-flow headline, outflow bar, six KPI tiles. */
export function CalculatorResults({ inputs, outputs, actions }: Props) {
  const negative = outputs.monthlyCashFlow < 0
  const breakEven = breakEvenRent({
    mortgageMonthly: outputs.monthlyMortgagePayment,
    vacancyPct: inputs.vacancyPercent,
    maintenancePct: inputs.maintenancePercent,
    taxAnnual: inputs.propertyTaxAnnual,
    insuranceAnnual: inputs.insuranceAnnual,
  })
  const rent = inputs.expectedRentMonthly

  const outflows = [
    { label: 'Mortgage', value: outputs.monthlyMortgagePayment, color: '#141414' },
    { label: 'Property tax', value: inputs.propertyTaxAnnual / 12, color: '#55534E' },
    { label: 'Maintenance', value: (rent * inputs.maintenancePercent) / 100, color: '#8E8C86' },
    { label: 'Insurance', value: inputs.insuranceAnnual / 12, color: '#B5B3AD' },
    { label: 'Vacancy', value: (rent * inputs.vacancyPercent) / 100, color: '#D3D1CB' },
  ]
  const totalOut = outflows.reduce((sum, item) => sum + item.value, 0)
  const scale = Math.max(totalOut, rent, 1)

  return (
    <section aria-label="Results" className="flex min-w-0 flex-col border border-ps-ink">
      {/* Headline */}
      <div className="flex flex-col gap-2.5 bg-ps-ink px-6 pb-7 pt-6 text-ps-dark-text" aria-live="polite">
        <div className="ps-mono flex justify-between text-xs uppercase tracking-[0.12em] text-[#B5B3AD]">
          <span>Monthly cash flow</span>
          <span className={negative ? 'text-ps-neg-dark' : 'text-[#7FD3A6]'}>● {negative ? 'Negative' : 'Positive'}</span>
        </div>
        <div className={`ps-mono text-[52px] font-medium leading-none tracking-[-0.05em] md:text-[72px] ${negative ? 'text-ps-neg-dark' : 'text-white'}`}>
          {fmtUSD(outputs.monthlyCashFlow)}
        </div>
        <p className="text-[15px] leading-normal text-ps-line">
          {negative ? (
            <>
              Costs exceed income by {fmtUSD(-outputs.monthlyCashFlow)} a month.
              {Number.isFinite(breakEven) ? (
                <>
                  {' '}
                  Rent would need to reach <span className="ps-mono text-white">{fmtUSD(breakEven)}</span> to break even.
                </>
              ) : null}
            </>
          ) : (
            <>Income covers all costs with {fmtUSD(outputs.monthlyCashFlow)} to spare each month.</>
          )}
        </p>
      </div>

      {/* Outflow breakdown */}
      <div className="flex flex-col gap-3 border-b border-ps-ink bg-ps-surface px-6 py-5">
        <div className="ps-mono flex justify-between text-xs uppercase tracking-[0.1em] text-ps-muted">
          <span>Monthly outflow</span>
          <span className="text-ps-ink">{fmtUSD(totalOut)}</span>
        </div>
        <div className="flex h-3.5 gap-0.5" aria-hidden="true">
          {outflows.map((item) => (
            <div key={item.label} style={{ width: `${(item.value / scale) * 100}%`, background: item.color }} />
          ))}
        </div>
        <div className="flex h-3.5" aria-hidden="true">
          <div className="bg-ps-accent" style={{ width: `${(rent / scale) * 100}%` }} />
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[13px]">
          {outflows.map((item) => (
            <div key={item.label} className="flex justify-between">
              <dt className="flex items-center gap-2">
                <span aria-hidden="true" className="inline-block h-2.5 w-2.5 border border-[#B5B3AD]" style={{ background: item.color }} />
                {item.label}
              </dt>
              <dd className="ps-mono">{fmtUSD(item.value)}</dd>
            </div>
          ))}
          <div className="flex justify-between font-semibold">
            <dt className="flex items-center gap-2">
              <span aria-hidden="true" className="inline-block h-2.5 w-2.5 bg-ps-accent" />
              Rent in
            </dt>
            <dd className="ps-mono">{fmtUSD(rent)}</dd>
          </div>
        </dl>
      </div>

      {/* Six KPI tiles, so the grid is always full */}
      <div className="grid grid-cols-2 bg-ps-surface">
        <StatTile label="Cap rate" value={fmtPct(outputs.capRate)} hint="Annual NOI ÷ purchase price" className="border-b border-r" />
        <StatTile
          label="Cash-on-cash"
          value={fmtPct(outputs.cashOnCashReturn)}
          valueClass={outputs.cashOnCashReturn < 0 ? 'text-ps-neg' : ''}
          hint="Annual cash flow ÷ down payment"
          className="border-b"
        />
        <StatTile label="Gross rent multiplier" value={`${outputs.grossRentMultiplier.toFixed(2)}×`} hint="Purchase price ÷ annual rent" className="border-b border-r" />
        <StatTile label="Monthly mortgage" value={fmtUSD(outputs.monthlyMortgagePayment)} hint="Principal + interest" className="border-b" />
        <StatTile label="Monthly NOI" value={fmtUSD(outputs.monthlyNOI)} hint="Rent minus operating expenses" className="border-r" />
        <StatTile
          label="Break-even rent"
          value={Number.isFinite(breakEven) ? fmtUSD(breakEven) : 'n/a'}
          hint="Rent where cash flow reaches $0"
        />
      </div>

      {actions ? <div className="flex border-t border-ps-ink">{actions}</div> : null}
    </section>
  )
}

export function CalculatorResultsSkeleton() {
  return (
    <div aria-label="Loading today's mortgage rate" className="flex min-h-[640px] animate-pulse flex-col border border-ps-ink">
      <div className="h-[190px] bg-ps-ink" />
      <div className="flex-1 bg-ps-surface" />
    </div>
  )
}
