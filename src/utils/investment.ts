/**
 * File: src/utils/investment.ts
 * Author: Asifur Rahman
 * Purpose: Investment math shared by the calculator and saved scenarios.
 */

export type InvestmentInputs = {
  purchasePrice: number
  downPaymentPercent: number
  mortgageRatePercent: number
  propertyTaxAnnual: number
  insuranceAnnual: number
  expectedRentMonthly: number
  maintenancePercent: number
  vacancyPercent: number
}

export type InvestmentOutputs = {
  monthlyCashFlow: number
  capRate: number
  grossRentMultiplier: number
  cashOnCashReturn: number
  monthlyMortgagePayment: number
  monthlyNOI: number
}

/** ``loanTermYears`` defaults to 30, matching the Deal Finder (backend/deal_finder.py). */
export const calculateInvestment = (
  inputs: InvestmentInputs,
  loanTermYears = 30,
): InvestmentOutputs => {
  const downPayment = (inputs.purchasePrice * inputs.downPaymentPercent) / 100
  const loanAmount = inputs.purchasePrice - downPayment

  const monthlyRate = inputs.mortgageRatePercent / 100 / 12
  const numberOfPayments = Math.max(1, Math.round(loanTermYears * 12))

  const monthlyMortgagePayment =
    monthlyRate === 0
      ? loanAmount / numberOfPayments
      : (loanAmount * monthlyRate * (1 + monthlyRate) ** numberOfPayments) /
        ((1 + monthlyRate) ** numberOfPayments - 1)

  const effectiveRent =
    inputs.expectedRentMonthly * (1 - inputs.vacancyPercent / 100)
  const monthlyMaintenance =
    inputs.expectedRentMonthly * (inputs.maintenancePercent / 100)
  const monthlyTax = inputs.propertyTaxAnnual / 12
  const monthlyInsurance = inputs.insuranceAnnual / 12

  const monthlyNOI =
    effectiveRent - monthlyMaintenance - monthlyTax - monthlyInsurance

  const monthlyCashFlow = monthlyNOI - monthlyMortgagePayment

  const capRate = (monthlyNOI * 12 * 100) / inputs.purchasePrice
  const grossRentMultiplier =
    inputs.purchasePrice / (inputs.expectedRentMonthly * 12)
  const cashOnCashReturn =
    downPayment > 0 ? (monthlyCashFlow * 12 * 100) / downPayment : 0

  return {
    monthlyCashFlow,
    capRate,
    grossRentMultiplier,
    cashOnCashReturn,
    monthlyMortgagePayment,
    monthlyNOI,
  }
}
