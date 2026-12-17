export type Lang = 'hi' | 'en'
export type Bilingual = { hi: string; en: string }
export type LatLng = { lat: number; lng: number }

/** 1 = needs help, 2 = urgent, 3 = critical. Shown as lamp glow size. */
export type Urgency = 1 | 2 | 3
export type Who = 'elder' | 'child' | 'adult' | 'family'

/** Derived, never stored: see rescueStatus() in escalation.ts */
export type RescueState = 'waiting' | 'claimed' | 'closed' | 'escalated'

/** How a rescue ended. Most real nights end in 'blanket': the person stays where they are. */
export type Outcome = 'blanket' | 'shelter' | 'medical' | 'not-found' | 'declined'

/** Things that happened to a rescue that can't be derived from timestamps. */
export interface LogEntry {
  at: number
  kind: 'report' | 'claimed' | 'assigned' | 'released' | 'closed'
  by?: string
  outcome?: Outcome
}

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
  /** How many of them are children, when the caller said so. */
  children?: number
  who: Who
  noBlanket: boolean
  urgency: Urgency
  tempC: number
  windKmh: number
  /** Wind-chill temperature at report time. */
  feelsC: number
  /** Minutes from the report until serious cold risk (see risk.ts); 0 for a medical emergency. */
  windowMin: number
  claimedBy?: string
  claimedAt?: number
  closedAt?: number
  outcome?: Outcome
  /** Volunteer id, or 'control' when the coordinator closed it. */
  closedBy?: string
  /** The reporter's words suggest a medical emergency: 112 comes first. */
  medical: boolean
  /** How many separate reports were merged into this rescue. */
  reports: number
  /** Escalation restarts from here after a release. */
  escalateFrom: number
  /** Volunteers who released it; they are not alerted again. */
  skipped: string[]
  /** Alert order frozen when escalation (re)starts, so the timeline never rewrites itself. */
  plan: string[]
  log: LogEntry[]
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
  /** Off-duty volunteers are never alerted. */
  onDuty: boolean
  /** 'gps' once the phone has shared its position, else the seeded demo position. */
  atSource: 'gps' | 'demo'
  accuracyM?: number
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
  /** Words suggest a medical emergency: tell the reporter to call 112 first. */
  medical?: boolean
  /** This was merged into an existing rescue. */
  duplicateOf?: string
  /** The phone's GPS was far from the place they named, so the named place was used. */
  gpsIgnored?: boolean
}

export interface DemoState {
  version: 5
  rescues: Rescue[]
  pickups: Pickup[]
  shelters: Shelter[]
  volunteers: Volunteer[]
  /** Escalation step: 30 s for the demo, 15 min for real use. */
  stepMs: number
  /** Demo switch: use a labelled cold night (4 °C, 12 km/h) instead of live weather. */
  coldNight?: boolean
  seq: number
}
