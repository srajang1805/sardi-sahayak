import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { LatLng, Pickup, Rescue, RescueState, Shelter } from '../api/types'
import { useLang } from '../lib/i18n'

/**
 * Real map, kept plain: OpenStreetMap tiles drawn no closer than zoom 13, where the standard
 * style shows roads, water, parks and area names but no building footprints (those start at
 * 14). Zooming one step further enlarges the same plain tiles. Tinted to the night in CSS. Every marker carries
 * its name on the map itself, so nobody has to tap to learn what a dot is. Before a claim a volunteer sees only a dashed ~800 m circle
 * around the rounded area; the exact geotag appears for the claimer and the coordinator.
 *
 * Tiles come from tile.openstreetmap.org, fine for a demo under the OSMF tile policy
 * (attribution kept, light use). For production, switch TILE_URL to an Amazon Location
 * Service map style.
 */
const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
/** Plain tiles stop here; the exact walk goes to Google Maps. */
const TILE_ZOOM = 13
const MAX_ZOOM = 14
const DELHI: L.LatLngTuple = [28.62, 77.23]
/** The NCT of Delhi with a little margin. The map can't be dragged or zoomed out past it. */
const DELHI_BOUNDS = L.latLngBounds([28.40, 76.83], [28.89, 77.35])
const AREA_RADIUS_M = 800

export type MapRescue = Pick<Rescue, 'id' | 'urgency' | 'area' | 'exact' | 'accuracyM'> & {
  state: RescueState
  unseen: boolean
  mine: boolean
  /** Written on the map beside the lamp; defaults to the rescue's id. */
  label?: string
}

export interface GeoMapProps {
  rescues: MapRescue[]
  shelters?: Shelter[]
  pickups?: Pickup[]
  me?: LatLng
  route?: LatLng[]
  selectedId?: string
  onSelect?: (id: string) => void
  label: string
  tall?: boolean
  /** A pulsing beacon: where the reporter is, or the spot they reported. */
  beacon?: { at: LatLng; label: string; accuracyM?: number; calm?: boolean }
  /** The volunteer heading there, as their phone last reported. */
  helper?: { at: LatLng; label: string }
  compact?: boolean
  /** Write every marker's name beside it (the phone screens); off, names show on hover. */
  labelled?: boolean
}

// Fixed empty lists: a fresh [] each render would redraw every marker and restart their animations.
const NONE_S: Shelter[] = []
const NONE_P: Pickup[] = []

const ll = (p: LatLng): L.LatLngTuple => [p.lat, p.lng]
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
/** A name tag beside the marker: always shown, never part of the tap target's size. */
const tag = (text: string | undefined, kind: string) => (text ? `<span class="geo-label geo-label-${kind}">${esc(text)}</span>` : '')
const LAMP_SIZE = { 1: 28, 2: 36, 3: 46 } as const

function lampIcon(r: MapRescue, selected: boolean, label?: string) {
  const size = r.state === 'closed' ? 24 : LAMP_SIZE[r.urgency]
  const cls = ['geo-lamp', `lamp-${r.state}`, r.unseen ? 'lamp-unseen' : '', selected ? 'lamp-selected' : '', `u${r.urgency}`].join(' ')
  return L.divIcon({
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div class="${cls}" style="--s:${size}px"><i class="glow"></i><i class="ring"></i><i class="frame"><i class="flame"></i></i></div>${tag(label, r.mine ? 'mine' : 'rescue')}`,
  })
}

const pixelIcon = (cls: string, title: string, label?: string) =>
  L.divIcon({ className: '', iconSize: [16, 16], iconAnchor: [8, 8], html: `<div class="${cls}" title="${esc(title)}"></div>${tag(label, cls.replace('geo-', ''))}` })

/** Rings that keep going out from the spot until someone is on the way; then one slow ring. */
const beaconIcon = (label: string, calm: boolean, show: boolean) =>
  L.divIcon({
    className: '',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    html: `<div class="geo-beacon${calm ? ' calm' : ''}" title="${label.replace(/"/g, '&quot;')}"><i class="pulse"></i><i class="pulse"></i><i class="pulse"></i><i class="pin"></i></div>${show ? tag(label, 'beacon') : ''}`,
  })

/** "Night shelter, Yamuna Pushta" → "Yamuna Pushta": the icon already says shelter. */
const short = (name: string) => name.replace(/^(night shelter|रैन बसेरा)[,:]?\s*/i, '')

export function GeoMap({ rescues, shelters = NONE_S, pickups = NONE_P, me, route, selectedId, onSelect, label, tall, beacon, helper, compact, labelled }: GeoMapProps) {
  const { lang, t } = useLang()
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const layer = useRef<L.LayerGroup | null>(null)
  const fitted = useRef(false)
  const onSelectRef = useRef(onSelect)
  useEffect(() => {
    onSelectRef.current = onSelect
  }, [onSelect])

  // Create the map once.
  useEffect(() => {
    if (!el.current) return
    const m = L.map(el.current, {
      center: DELHI,
      zoom: 13,
      maxZoom: MAX_ZOOM,
      maxBounds: DELHI_BOUNDS,
      maxBoundsViscosity: 1, // hard edge: no rubber-banding outside Delhi
      zoomControl: true,
      attributionControl: true,
    })
    // The furthest you can zoom out is "all of Delhi fills the map", whatever the screen size.
    const lockZoom = () => m.setMinZoom(m.getBoundsZoom(DELHI_BOUNDS, true))
    lockZoom()
    L.tileLayer(TILE_URL, {
      maxZoom: MAX_ZOOM,
      maxNativeZoom: TILE_ZOOM,
      attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
    }).addTo(m)
    m.attributionControl.setPrefix(false)
    layer.current = L.layerGroup().addTo(m)
    map.current = m
    const ro = new ResizeObserver(() => {
      m.invalidateSize()
      lockZoom()
    })
    ro.observe(el.current)
    return () => {
      ro.disconnect()
      m.remove()
      map.current = null
      fitted.current = false
    }
  }, [])

  // Redraw markers whenever the data changes.
  useEffect(() => {
    const m = map.current
    const g = layer.current
    if (!m || !g) return
    g.clearLayers()
    const pts: L.LatLngTuple[] = []

    shelters.forEach((s) => {
      L.marker(ll(s.at), { icon: pixelIcon('geo-shelter', s.name[lang], labelled ? `${t('mapShelter')} · ${short(s.name[lang])}` : undefined), keyboard: false, title: s.name[lang] }).addTo(g)
    })
    pickups.forEach((p) => {
      L.marker(ll(p.at), { icon: pixelIcon('geo-pickup', p.name[lang], labelled ? `${t('mapBlankets')} · ${p.name[lang]}` : undefined), keyboard: false, title: p.name[lang] }).addTo(g)
    })
    if (me) {
      L.marker(ll(me), { icon: pixelIcon('geo-me', t('you'), labelled ? t('you') : undefined), keyboard: false, title: t('you'), zIndexOffset: 500 }).addTo(g)
      pts.push(ll(me))
    }
    if (beacon) {
      if (beacon.accuracyM) L.circle(ll(beacon.at), { radius: beacon.accuracyM, className: 'geo-accuracy', interactive: false }).addTo(g)
      L.marker(ll(beacon.at), { icon: beaconIcon(beacon.label, !!beacon.calm, !!labelled), keyboard: false, title: beacon.label, alt: beacon.label, zIndexOffset: 800 }).addTo(g)
      pts.push(ll(beacon.at))
    }
    if (helper) {
      L.marker(ll(helper.at), { icon: pixelIcon('geo-helper', helper.label, labelled ? helper.label : undefined), keyboard: false, title: helper.label, zIndexOffset: 700 }).addTo(g)
      pts.push(ll(helper.at))
    }
    if (route && route.length > 1) {
      L.polyline(route.map(ll), { className: 'geo-route', weight: 4, dashArray: '8 6', interactive: false }).addTo(g)
    }

    rescues.forEach((r) => {
      const selected = r.id === selectedId
      const exact = r.exact
      const at = exact ?? r.area
      if (!exact && r.state !== 'closed') {
        // Unclaimed for this viewer: show only the rough area.
        L.circle(ll(r.area), { radius: AREA_RADIUS_M, className: `geo-area area-${r.state}`, interactive: false }).addTo(g)
      } else if (exact && r.accuracyM && r.state !== 'closed') {
        L.circle(ll(exact), { radius: r.accuracyM, className: 'geo-accuracy', interactive: false }).addTo(g)
      }
      const mk = L.marker(ll(at), {
        icon: lampIcon(r, selected, labelled ? (r.label ?? r.id) : undefined),
        title: `${r.id}, ${t(`st_${r.state}`)}`,
        alt: `${r.id}, ${t(`st_${r.state}`)}`,
        keyboard: !!onSelectRef.current,
        zIndexOffset: selected ? 1000 : r.state === 'closed' ? -100 : 0,
      }).addTo(g)
      mk.on('click', () => onSelectRef.current?.(r.id))
      if (r.state !== 'closed') pts.push(ll(at))
    })

    if (!fitted.current && pts.length) {
      fitted.current = true
      if (pts.length === 1) m.setView(pts[0], MAX_ZOOM)
      else m.fitBounds(L.latLngBounds(pts), { padding: [36, 36], maxZoom: MAX_ZOOM })
    }
  }, [rescues, shelters, pickups, me, route, selectedId, lang, t, beacon, helper, labelled])

  // Bring the selected rescue (and the route, once claimed) into view.
  const sel = rescues.find((r) => r.id === selectedId)
  const selKey = sel ? `${sel.id}:${sel.exact ? 'x' : 'a'}` : ''
  useEffect(() => {
    const m = map.current
    if (!m || !sel) return
    if (route && route.length > 1) m.flyToBounds(L.latLngBounds(route.map(ll)), { padding: [40, 40], maxZoom: MAX_ZOOM, duration: 0.6 })
    else m.panTo(ll(sel.exact ?? sel.area), { animate: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selKey])

  return (
    <div className={`map geo${tall ? ' geo-tall' : ''}${compact ? ' geo-compact' : ''}`}>
      <div ref={el} className="geo-canvas" role="region" aria-label={label} />
    </div>
  )
}
