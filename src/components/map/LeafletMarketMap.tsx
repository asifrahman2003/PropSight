/**
 * File: src/components/map/LeafletMarketMap.tsx
 * Author: Asifur Rahman
 * Purpose: Interactive Leaflet map of every market, coloured by the chosen metric.
 */

import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Minus, Plus } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { MarketSummary } from '../../types/market'
import { BAND_COLORS, bandOf, mapMetricLayers, type MapMetricLayer } from '../../utils/mapLayers'

type Props = {
  markets: MarketSummary[]
  metricLayer: MapMetricLayer
  selectedId: string | null
  onSelect: (id: string | null) => void
}

// Alaska and Hawaii would zoom the first view out to half the globe; frame the
// lower 48 states and leave them a pan away.
const OUTSIDE_INITIAL_VIEW = new Set(['AK', 'HI'])

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char)

const markerIcon = (color: string, selected: boolean, label: string) => {
  const size = selected ? 18 : 11
  return L.divIcon({
    className: `ps-map-marker${selected ? ' ps-map-marker--selected' : ''}`,
    html: `<span role="img" aria-label="${escapeHtml(label)}" style="background:${color}"></span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2 - 4],
  })
}

export const LeafletMarketMap = ({ markets, metricLayer, selectedId, onSelect }: Props) => {
  const mapElementRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const layerRef = useRef<L.LayerGroup | null>(null)
  const markersRef = useRef(new Map<string, L.Marker>())
  const framedRef = useRef(false)
  const onSelectRef = useRef(onSelect)

  useEffect(() => {
    onSelectRef.current = onSelect
  }, [onSelect])

  useEffect(() => {
    if (!mapElementRef.current || mapRef.current) return

    const map = L.map(mapElementRef.current, {
      center: [39.5, -98.35],
      zoom: 4,
      minZoom: 3,
      maxZoom: 12,
      zoomControl: false,
      attributionControl: false,
    })
    L.control.attribution({ position: 'bottomright', prefix: false }).addTo(map)
    // OpenStreetMap tiles, greyed and lightened in CSS (.ps-map-tiles) so the
    // markers carry the colour. (CARTO's light tiles now need an API key.)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
      className: 'ps-map-tiles',
    }).addTo(map)
    map.on('popupclose', () => onSelectRef.current(null))

    mapRef.current = map
    layerRef.current = L.layerGroup().addTo(map)
    const markers = markersRef.current

    return () => {
      map.remove()
      mapRef.current = null
      layerRef.current = null
      markers.clear()
      framedRef.current = false
    }
  }, [])

  // Draw (or redraw) the markers for the active layer.
  useEffect(() => {
    const map = mapRef.current
    const group = layerRef.current
    if (!map || !group) return

    group.clearLayers()
    markersRef.current.clear()
    const layer = mapMetricLayers[metricLayer]
    const bounds = L.latLngBounds([])

    markets.forEach((market) => {
      const available = layer.isAvailable(market)
      const value = layer.getValue(market)
      const color = available ? BAND_COLORS[bandOf(layer, value)] : '#FFFFFF'
      const position = L.latLng(market.geo.center.latitude, market.geo.center.longitude)
      const name = `${market.city}, ${market.state}`
      const shown = available ? layer.formatValue(value) : 'No data'

      if (!OUTSIDE_INITIAL_VIEW.has(market.state)) bounds.extend(position)

      const marker = L.marker(position, {
        icon: markerIcon(color, market.id === selectedId, `${name}: ${shown}`),
        title: `${name} · ${shown}`,
        riseOnHover: true,
      })
        .bindPopup(
          `<div class="ps-map-callout">
             <span class="ps-map-callout__eyebrow">Selected</span>
             <strong>${escapeHtml(name)}</strong>
             <span>${escapeHtml(layer.label)} <b>${escapeHtml(shown)}</b></span>
             <a href="/market/${encodeURIComponent(market.id)}">Open dashboard <span className="ps-arrow" aria-hidden="true">→</span></a>
           </div>`,
          { className: 'ps-map-popup', closeButton: false, offset: [0, -2] },
        )
        .on('click', () => onSelectRef.current(market.id))
        .addTo(group)

      markersRef.current.set(market.id, marker)
    })

    // Frame the markets once; later layer switches keep the user's view.
    if (!framedRef.current && bounds.isValid()) {
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 6 })
      framedRef.current = true
    }
    // Redraw only when the data or layer changes; selection is handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markets, metricLayer])

  // Reflect the selection: enlarge the marker, open its callout, bring it into view.
  useEffect(() => {
    const layer = mapMetricLayers[metricLayer]
    markersRef.current.forEach((marker, id) => {
      const market = markets.find((item) => item.id === id)
      if (!market) return
      const available = layer.isAvailable(market)
      const value = layer.getValue(market)
      const color = available ? BAND_COLORS[bandOf(layer, value)] : '#FFFFFF'
      marker.setIcon(markerIcon(color, id === selectedId, `${market.city}, ${market.state}`))
    })

    const marker = selectedId ? markersRef.current.get(selectedId) : null
    if (marker && mapRef.current) {
      if (!mapRef.current.getBounds().contains(marker.getLatLng())) mapRef.current.panTo(marker.getLatLng())
      if (!marker.isPopupOpen()) marker.openPopup()
    }
  }, [selectedId, markets, metricLayer])

  const zoomButton = 'ps-focus flex h-11 w-11 items-center justify-center bg-ps-surface ps-sweep'

  return (
    <div className="relative h-[420px] min-w-0 sm:h-[520px] lg:h-full lg:min-h-[600px]">
      <div ref={mapElementRef} className="h-full w-full bg-[#F2F1EE]" aria-label="Map of U.S. markets" />
      <div className="absolute right-3 top-3 z-[500] flex flex-col border border-ps-ink">
        <button type="button" aria-label="Zoom in" className={`${zoomButton} border-b border-ps-ink`} onClick={() => mapRef.current?.zoomIn()}>
          <Plus size={18} aria-hidden="true" />
        </button>
        <button type="button" aria-label="Zoom out" className={zoomButton} onClick={() => mapRef.current?.zoomOut()}>
          <Minus size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
