export type GeoPoint = {
  latitude: number
  longitude: number
}

export type GeoBounds = {
  north: number
  south: number
  east: number
  west: number
}

export type MarketGeoFeature = {
  type: 'Feature'
  properties: {
    marketId: string
    label: string
    regionType: 'city' | 'metro' | 'county' | 'zip'
  }
  geometry: {
    type: 'Point'
    coordinates: [number, number]
  }
}

export type MarketGeo = {
  center: GeoPoint
  bounds: GeoBounds
  feature: MarketGeoFeature
}
