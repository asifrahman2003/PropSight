import { animate, stagger } from 'animejs'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useRef } from 'react'
import type { MarketData } from '../../types/market'
import { percent } from '../../utils/formatters'
import { prefersReducedMotion } from '../../utils/motion'

type LeafletMarketMapProps = {
  markets: MarketData[]
}

const createMarkerIcon = (market: MarketData) =>
  L.divIcon({
    className: 'propsight-leaflet-marker',
    html: `<span>${percent(market.metrics.rentToPriceRatio, 0)}</span>`,
    iconSize: [44, 44],
    iconAnchor: [22, 22],
    popupAnchor: [0, -18],
  })

export const LeafletMarketMap = ({ markets }: LeafletMarketMapProps) => {
  const mapElementRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const layerRef = useRef<L.LayerGroup | null>(null)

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
      const position = L.latLng(
        market.geo.center.latitude,
        market.geo.center.longitude,
      )

      bounds.extend(position)

      L.marker(position, { icon: createMarkerIcon(market) })
        .bindPopup(
          `<strong>${market.city}, ${market.state}</strong><br />Rent-to-price: ${percent(
            market.metrics.rentToPriceRatio,
          )}<br /><a href="/market/${market.id}">Open dashboard</a>`,
        )
        .addTo(layerRef.current as L.LayerGroup)
    })

    if (bounds.isValid()) {
      mapRef.current.fitBounds(bounds, {
        padding: [60, 60],
        maxZoom: 6,
      })
    }

    if (prefersReducedMotion()) {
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
      boxShadow: [
        '0 0 0 0 rgba(255,255,255,0)',
        '0 0 0 4px rgba(255,255,255,0.16)',
      ],
      duration: 680,
      delay: stagger(80),
      ease: 'out(3)',
    })

    return () => {
      markerAnimation.revert()
    }
  }, [markets])

  return (
    <div className="relative min-h-[520px] overflow-hidden border border-white/10 bg-black">
      <div ref={mapElementRef} className="h-[520px] w-full" />
    </div>
  )
}
