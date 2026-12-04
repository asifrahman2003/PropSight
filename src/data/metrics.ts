/**
 * File: src/data/metrics.ts
 * Author: Asifur Rahman
 * Purpose: The 12 per-city metrics PropSight publishes, grouped for display.
 */

/**
 * The per-city metrics PropSight actually publishes, grouped for the home page
 * and market dashboard. Codes are stable labels (M-01 … M-12).
 * Metro-level figures are each city's metro's Zillow numbers.
 */
export const METRIC_GROUPS = [
  {
    title: 'Price',
    items: [
      { code: 'M-01', label: 'Typical home value', source: 'Zillow ZHVI' },
      { code: 'M-02', label: 'Home value growth (YoY)', source: 'Zillow ZHVI' },
      { code: 'M-03', label: 'Days to pending (metro)', source: 'Zillow' },
      { code: 'M-04', label: 'Listings with a price cut (metro)', source: 'Zillow' },
    ],
  },
  {
    title: 'Rent',
    items: [
      { code: 'M-05', label: 'Typical rent', source: 'Zillow ZORI' },
      { code: 'M-06', label: 'Rent growth (YoY)', source: 'Zillow ZORI' },
      { code: 'M-07', label: 'Rent-to-income (median)', source: 'Census ACS' },
      { code: 'M-08', label: 'Rental vacancy', source: 'Census ACS' },
    ],
  },
  {
    title: 'Returns, costs & outlook',
    items: [
      { code: 'M-09', label: 'Rent-to-price ratio', source: 'Derived from Zillow' },
      { code: 'M-10', label: 'Property tax rate', source: 'Census ACS' },
      { code: 'M-11', label: 'Population', source: 'Census estimates' },
      { code: 'M-12', label: '3-month forecast, with its track record', source: 'PropSight backtest' },
    ],
  },
] as const

export const METRIC_COUNT = METRIC_GROUPS.reduce((total, group) => total + group.items.length, 0)
