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

const createMarkerIcon = (market: MarketData, metricLayer: MapMetricLayer) => {
  const layer = mapMetricLayers[metricLayer]
  const value = layer.getValue(market)
  const available = layer.isAvailable(market)
  const tone = available ? layer.getTone(value) : 'neutral'

  return L.divIcon({
    className: `propsight-leaflet-marker propsight-leaflet-marker--${tone}`,
    html: `<span>${available ? layer.formatValue(value) : 'N/A'}</span>`,
    iconSize: [44, 44],
    iconAnchor: [22, 22],
    popupAnchor: [0, -18],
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

    markets.forEach((market) => {
      const layer = mapMetricLayers[metricLayer]
      const value = layer.getValue(market)
      const available = layer.isAvailable(market)
      const position = L.latLng(
        market.geo.center.latitude,
        market.geo.center.longitude,
      )

      bounds.extend(position)

      L.marker(position, { icon: createMarkerIcon(market, metricLayer) })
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
      delay: stagger(motion.stagger.relaxed),
      ease: motion.easings.standard,
    })

    return () => {
      markerAnimation.revert()
    }
  }, [markets, metricLayer, motion])

  return (
    <div className="relative min-h-[360px] overflow-hidden border border-white/10 bg-black sm:min-h-[460px] lg:min-h-[520px]">
      <div ref={mapElementRef} className="h-[360px] w-full sm:h-[460px] lg:h-[520px]" />
    </div>
  )
}
