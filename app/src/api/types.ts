export type Lang = 'hi' | 'en'
export type Bilingual = { hi: string; en: string }
export type LatLng = { lat: number; lng: number }

/** 1 = needs help, 2 = urgent, 3 = critical. Shown as lamp glow size. */
export type Urgency = 1 | 2 | 3
export type Who = 'elder' | 'child' | 'adult' | 'family'

/** Derived, never stored: see rescueStatus() in escalation.ts */
export type RescueState = 'waiting' | 'claimed' | 'reached' | 'escalated'

export interface Landmark {
  id: string
  name: Bilingual
  at: LatLng
  aliases: string[]
}

export interface Rescue {
  id: string
  createdAt: number
  transcript: string
  landmarkId: string
  /** Exact point. The API only returns it to the coordinator and to the volunteer who claimed it. */
  exact: LatLng | null
  /** Where the exact point came from: the reporter's phone GPS, or the named landmark. */
  source: 'gps' | 'landmark'
  /** GPS accuracy radius in metres, when source is gps. */
  accuracyM?: number
  /** Distance from the exact point to the landmark used to name it. */
  nearKm: number
  /** Rounded to roughly 1 km so unclaimed rescues never reveal where a person sleeps. */
  area: LatLng
  people: number
  who: Who
  noBlanket: boolean
  urgency: Urgency
  tempC: number
  claimedBy?: string
  claimedAt?: number
  reachedAt?: number
  shelterId?: string
  /** Volunteer ids who have opened this rescue since its last change (gate-board highlight). */
  seenBy: string[]
  changedAt: number
}

export interface Volunteer {
  id: string
  name: Bilingual
  pickupId: string
  at: LatLng
}

export interface Pickup {
  id: string
  name: Bilingual
  at: LatLng
  stock: number
  capacity: number
}

export interface Shelter {
  id: string
  name: Bilingual
  at: LatLng
  capacity: number
  /** SIMULATED until shelters share live counts. */
  free: number
}

export type Viewer = { kind: 'volunteer'; id: string } | { kind: 'control' } | { kind: 'reporter' }

export type GpsFix = LatLng & { accuracyM: number }

export interface ReportResult {
  ok: boolean
  /** What Sahayak says back, in both languages. Spoken in the UI language. */
  reply: Bilingual
  rescue?: Rescue
  shelter?: Shelter
  /** The agent could not find a place in the words. */
  needsPlace?: boolean
}

export interface DemoState {
  version: 1
  rescues: Rescue[]
  pickups: Pickup[]
  shelters: Shelter[]
  volunteers: Volunteer[]
  /** Escalation step: 30 s for the demo, 15 min for real use. */
  stepMs: number
  seq: number
}
