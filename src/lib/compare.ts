/**
 * File: src/lib/compare.ts
 * Author: Asifur Rahman
 * Purpose: Compare-page limits and reading market ids from a link.
 */

/** Most markets the Compare page lines up at once. */
export const MAX_COMPARE = 4

/** Read "?markets=a,b,c" into at most MAX_COMPARE unique ids. */
export const parseCompareIds = (value: string | null) =>
  [...new Set((value ?? '').split(',').map((id) => id.trim()).filter(Boolean))].slice(0, MAX_COMPARE)
