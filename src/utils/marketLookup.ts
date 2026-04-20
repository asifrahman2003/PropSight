import { mockMarkets } from '../data/mockMarkets'

const normalize = (value: string) => value.trim().toLowerCase()

export const getMarketById = (id: string) =>
  mockMarkets.find((market) => market.id === id)

export const searchMarkets = (query: string) => {
  const normalizedQuery = normalize(query)

  if (!normalizedQuery) {
    return mockMarkets
  }

  return mockMarkets.filter((market) => {
    const searchable = [
      market.city,
      market.state,
      market.metro,
      market.county,
      ...market.zipSamples,
      `${market.city} ${market.state}`,
    ]

    return searchable.some((value) => normalize(value).includes(normalizedQuery))
  })
}
