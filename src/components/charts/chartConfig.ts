/**
 * File: src/components/charts/chartConfig.ts
 * Author: Asifur Rahman
 * Purpose: Shared chart colours, fonts and sizing for Recharts.
 */

export const RESPONSIVE_CHART_INITIAL_DIMENSION = {
  width: 320,
  height: 240,
} as const

/** Chart colours and text, matching the "instrument panel" theme tokens. */
export const CHART = {
  ink: '#141414',
  accent: '#FF5A1F',
  muted: '#55534E',
  faint: '#8E8C86',
  grid: '#D3D1CB',
  tick: { fontSize: 11, fill: '#55534E', fontFamily: '"Geist Mono", ui-monospace, monospace' },
  tooltip: {
    background: '#141414',
    border: '0',
    borderRadius: 0,
    fontSize: 12,
    color: '#ECEBE7',
    padding: '8px 12px',
    fontFamily: '"Geist Mono", ui-monospace, monospace',
  },
  tooltipLabel: { color: '#9C9A94', marginBottom: 4 },
  // Tooltip rows default to their line's colour, which hides ink lines on the
  // dark tooltip; every row is drawn light instead.
  tooltipItem: { color: '#ECEBE7' },
} as const
