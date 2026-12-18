import { lazy, Suspense } from 'react'
import type { GeoMapProps } from './GeoMap'

export type { MapRescue } from './GeoMap'

// Leaflet is most of the app's code by weight: it loads the first time a map is on screen.
const Real = lazy(() => import('./GeoMap').then((m) => ({ default: m.GeoMap })))

/** The map, loaded on first use; until then the same frame holds its place, so nothing shifts. */
export function GeoMap(props: GeoMapProps) {
  const frame = (
    <div className={`map geo${props.tall ? ' geo-tall' : ''}${props.compact ? ' geo-compact' : ''}`}>
      <div className="geo-canvas" role="region" aria-label={props.label} aria-busy="true" />
    </div>
  )
  return (
    <Suspense fallback={frame}>
      <Real {...props} />
    </Suspense>
  )
}
