import type { DemoState, LatLng, Rescue, RescueState, Volunteer } from './types'

export function distanceKm(a: LatLng, b: LatLng): number {
  const R = 6371
  const dLat = ((b.lat - a.lat) * Math.PI) / 180
  const dLng = ((b.lng - a.lng) * Math.PI) / 180
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(s))
}

/** Walking minutes at about 5 km/h, rounded up. */
export const walkMinutes = (km: number) => Math.max(1, Math.ceil((km / 5) * 60))

/** Volunteers in the order Step Functions would alert them: nearest first. */
export function alertOrder(rescue: Rescue, volunteers: Volunteer[]): Volunteer[] {
  return [...volunteers].sort((a, b) => distanceKm(a.at, rescue.area) - distanceKm(b.at, rescue.area))
}

export interface Status {
  state: RescueState
  /** Volunteer currently alerted, while waiting. */
  alerted?: Volunteer
  /** Index in alertOrder of the alerted volunteer. */
  step: number
  /** Milliseconds until the next escalation step, while waiting. */
  msLeft: number
  order: Volunteer[]
}

/**
 * Mirrors the Step Functions run: notify the nearest volunteer, wait one step for a claim,
 * move to the next, and after the last one escalate to the coordinator. Derived from
 * timestamps so every open screen agrees without a shared timer.
 */
export function rescueStatus(rescue: Rescue, state: DemoState, now = Date.now()): Status {
  const order = alertOrder(rescue, state.volunteers)
  if (rescue.reachedAt) return { state: 'reached', step: -1, msLeft: 0, order }
  if (rescue.claimedBy) return { state: 'claimed', step: -1, msLeft: 0, order }
  const elapsed = Math.max(0, now - rescue.createdAt)
  const step = Math.floor(elapsed / state.stepMs)
  if (step >= order.length) return { state: 'escalated', step: order.length, msLeft: 0, order }
  return {
    state: 'waiting',
    alerted: order[step],
    step,
    msLeft: state.stepMs - (elapsed % state.stepMs),
    order,
  }
}

export function nearestShelter(at: LatLng, state: DemoState) {
  return [...state.shelters]
    .filter((s) => s.free > 0)
    .sort((a, b) => distanceKm(a.at, at) - distanceKm(b.at, at))[0]
}
