import { animate, stagger } from 'animejs'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useRef } from 'react'
import { useAnimationSettings } from '../../context/animation'
import type { MarketData } from '../../types/market'
import {
  mapMetricLayers,
  type MapMetricLayer,
} from '../../utils/mapLayers'

type LeafletMarketMapProps = {
  markets: MarketData[]
  metricLayer: MapMetricLayer
}

// Longest time the staggered marker entrance may take, however many markers.
const MAX_STAGGER_TOTAL_MS = 800

// With hundreds of markets, full-size labeled markers hide their neighbors.
const COMPACT_MARKER_THRESHOLD = 60

// Alaska and Hawaii markets would zoom the initial view out to half the globe;
// frame the lower 48 states and leave them a pan away.
const OUTSIDE_INITIAL_VIEW = new Set(['AK', 'HI'])

const createMarkerIcon = (
  market: MarketData,
  metricLayer: MapMetricLayer,
  compact: boolean,
) => {
  const layer = mapMetricLayers[metricLayer]
  const value = layer.getValue(market)
  const available = layer.isAvailable(market)
  const tone = available ? layer.getTone(value) : 'neutral'
  const size = compact ? 26 : 44

  return L.divIcon({
    className: `propsight-leaflet-marker propsight-leaflet-marker--${tone}${
      compact ? ' propsight-leaflet-marker--compact' : ''
    }`,
    html: `<span>${available ? layer.formatValue(value) : 'N/A'}</span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  })
}

export const LeafletMarketMap = ({
  markets,
  metricLayer,
}: LeafletMarketMapProps) => {
  const mapElementRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const layerRef = useRef<L.LayerGroup | null>(null)
  const motion = useAnimationSettings()

  useEffect(() => {
    if (!mapElementRef.current || mapRef.current) {
      return
    }

    mapRef.current = L.map(mapElementRef.current, {
      center: [39.5, -98.35],
      zoom: 4,
      minZoom: 3,
      maxZoom: 12,
      zoomControl: false,
      attributionControl: false,
    })

    L.control.zoom({ position: 'bottomright' }).addTo(mapRef.current)
    L.control.attribution({ position: 'bottomleft', prefix: false }).addTo(
      mapRef.current,
    )

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
      className: 'propsight-map-tiles',
    }).addTo(mapRef.current)

    layerRef.current = L.layerGroup().addTo(mapRef.current)

    return () => {
      mapRef.current?.remove()
      mapRef.current = null
      layerRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!mapRef.current || !layerRef.current) {
      return
    }

    layerRef.current.clearLayers()

    const bounds = L.latLngBounds([])
    const compact = markets.length > COMPACT_MARKER_THRESHOLD
    const framedMarkets = markets.some((market) => !OUTSIDE_INITIAL_VIEW.has(market.state))

    markets.forEach((market) => {
      const layer = mapMetricLayers[metricLayer]
      const value = layer.getValue(market)
      const available = layer.isAvailable(market)
      const position = L.latLng(
        market.geo.center.latitude,
        market.geo.center.longitude,
      )

      if (!framedMarkets || !OUTSIDE_INITIAL_VIEW.has(market.state)) {
        bounds.extend(position)
      }

      L.marker(position, { icon: createMarkerIcon(market, metricLayer, compact) })
        .bindPopup(
          `<strong>${market.city}, ${market.state}</strong><br />${layer.label}: ${
            available ? layer.formatValue(value) : 'Not available'
          }<br /><a href="/market/${market.id}">Open dashboard</a>`,
        )
        .addTo(layerRef.current as L.LayerGroup)
    })

    if (bounds.isValid()) {
      mapRef.current.fitBounds(bounds, {
        padding: [60, 60],
        maxZoom: 6,
      })
    }

    if (motion.reducedMotion) {
      return
    }

    const markerElements =
      mapElementRef.current?.querySelectorAll('.propsight-leaflet-marker')

    if (!markerElements?.length) {
      return
    }

    const markerAnimation = animate(markerElements, {
      opacity: [0, 1],
      scale: [0.72, 1],
      duration: motion.durations.marker,
      // Spread the entrance over at most MAX_STAGGER_TOTAL_MS: a fixed
      // per-marker delay would take 30+ seconds with hundreds of markers.
      delay: stagger(
        Math.min(motion.stagger.relaxed, MAX_STAGGER_TOTAL_MS / markerElements.length),
      ),
      ease: motion.easings.standard,
    })

    return () => {
      markerAnimation.revert()
    }
  }, [markets, metricLayer, motion])

  return (
    <div className="relative min-h-[360px] overflow-hidden border border-white/10 bg-black sm:min-h-[460px] lg:min-h-[520px]">
      {/* On wide screens, fill the grid row so the map matches the sidebar's height. */}
      <div ref={mapElementRef} className="h-[360px] w-full sm:h-[460px] lg:h-full lg:min-h-[520px]" />
    </div>
  )
}
