/**
 * File: src/data/censusPlaces.ts
 * Author: Asifur Rahman
 * Purpose: Markets the Census reports as consolidated city-county governments.
 */

/**
 * Markets the Census reports as a consolidated city-county government, so its
 * population and ACS figures cover that whole government, not only the core
 * city. Names as published by the Census Bureau.
 */
export const CONSOLIDATED_CENSUS_NAMES: Record<string, string> = {
  'nashville-tn': 'Nashville-Davidson metropolitan government',
  'louisville-ky': 'Louisville/Jefferson County metro government',
  'lexington-ky': 'Lexington-Fayette urban county',
  'augusta-ga': 'Augusta-Richmond County consolidated government',
  'athens-ga': 'Athens-Clarke County unified government',
}
