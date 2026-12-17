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

/** A claim not closed after this many escalation steps is flagged to the coordinator (2 min in the demo, 1 h for real). */
export const CLAIM_TIMEOUT_STEPS = 4

/** The open rescue a volunteer is already handling, if any. One at a time. */
export const activeClaim = (volunteerId: string, state: DemoState) =>
  state.rescues.find((r) => r.claimedBy === volunteerId && !r.closedAt)

/** Why a volunteer would not be alerted for a rescue, or null if they would be. */
export function ineligibleReason(v: Volunteer, rescue: Rescue, state: DemoState): 'off-duty' | 'released' | 'no-stock' | 'busy' | null {
  if (!v.onDuty) return 'off-duty'
  if (rescue.skipped.includes(v.id)) return 'released'
  const p = state.pickups.find((x) => x.id === v.pickupId)
  if (!p || p.stock <= 0) return 'no-stock'
  const busy = activeClaim(v.id, state)
  if (busy && busy.id !== rescue.id) return 'busy'
  return null
}

/** Volunteers in the order Step Functions would alert them: eligible ones, nearest first. */
export function alertOrder(rescue: Rescue, state: DemoState): Volunteer[] {
  return state.volunteers
    .filter((v) => ineligibleReason(v, rescue, state) === null)
    .sort((a, b) => distanceKm(a.at, rescue.area) - distanceKm(b.at, rescue.area))
}

/** Critical rescues alert two volunteers at once and move on twice as fast. */
export const waveSize = (r: Rescue) => (r.urgency === 3 ? 2 : 1)
/**
 * Time between waves. Critical rescues move twice as fast, and when the time-to-danger
 * window is shorter than the whole alert plan the steps compress so the coordinator still
 * hears about it before the window closes (never below a minute, or below the demo step).
 */
export function stepFor(r: Rescue, state: DemoState) {
  const base = r.urgency === 3 ? state.stepMs / 2 : state.stepMs
  const waves = Math.max(1, Math.ceil(r.plan.length / waveSize(r)))
  const leftAtStart = r.windowMin * 60_000 - (r.escalateFrom - r.createdAt)
  return Math.max(Math.min(base, 60_000), Math.min(base, leftAtStart / (waves + 1)))
}

/** Waves come from the frozen plan; who is actually alerted is checked at each turn. */
export function alertWaves(rescue: Rescue, state: DemoState): Volunteer[][] {
  const order = rescue.plan.map((id) => state.volunteers.find((v) => v.id === id)).filter((v): v is Volunteer => !!v)
  const size = waveSize(rescue)
  const waves: Volunteer[][] = []
  for (let i = 0; i < order.length; i += size) waves.push(order.slice(i, i + size))
  return waves
}

export interface Status {
  state: RescueState
  /** Volunteers alerted right now, while waiting. */
  alerted: Volunteer[]
  /** Index of the current wave. */
  wave: number
  waves: Volunteer[][]
  /** Milliseconds until the next wave, while waiting. */
  msLeft: number
  step: number
  /** Claimed, but not closed in time. */
  overdue: boolean
}

/**
 * Mirrors the Step Functions run: alert the nearest eligible volunteer (two for a critical
 * rescue), wait one step for a claim, move on, and after the last one escalate to the
 * coordinator. Derived from timestamps so every open screen agrees without a shared timer.
 */
export function rescueStatus(rescue: Rescue, state: DemoState, now = Date.now()): Status {
  const step = stepFor(rescue, state)
  const base = { alerted: [], wave: -1, waves: [], msLeft: 0, step, overdue: false }
  if (rescue.closedAt) return { ...base, state: 'closed' }
  if (rescue.claimedBy) {
    const overdue = now - (rescue.claimedAt ?? now) > state.stepMs * CLAIM_TIMEOUT_STEPS
    return { ...base, state: 'claimed', overdue }
  }
  const waves = alertWaves(rescue, state)
  const elapsed = Math.max(0, now - rescue.escalateFrom)
  const wave = Math.floor(elapsed / step)
  if (wave >= waves.length) return { ...base, waves, wave: waves.length, state: 'escalated' }
  // Someone who went off duty or got busy since the plan was made is skipped at their turn.
  const alerted = waves[wave].filter((v) => ineligibleReason(v, rescue, state) === null)
  return { ...base, state: 'waiting', alerted, wave, waves, msLeft: step - (elapsed % step) }
}

export function nearestShelter(at: LatLng, state: DemoState) {
  return [...state.shelters]
    .filter((s) => s.free > 0)
    .sort((a, b) => distanceKm(a.at, at) - distanceKm(b.at, at))[0]
}
