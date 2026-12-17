import { describe, extract, urgencyOf } from './agent'
import { distanceKm, nearestShelter } from './escalation'
import { LANDMARKS, seedState } from './seed'
import type { DemoState, GpsFix, Rescue, ReportResult, Viewer } from './types'

/**
 * In-browser stand-in for API Gateway + Lambda + DynamoDB. State lives in localStorage
 * and every open tab on this device hears changes over a BroadcastChannel, so the demo
 * works across tabs before the AWS backend exists. Phones on different devices need the
 * real backend (set VITE_API_URL).
 */
const KEY = 'sardi-sahayak:state:v2'
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('sardi-sahayak') : null
const listeners = new Set<() => void>()

function load(): DemoState {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const s = JSON.parse(raw) as DemoState
      if (s.version === 1) return s
    }
  } catch {
    /* corrupt or unavailable storage: start from the seed */
  }
  const s = seedState()
  localStorage.setItem(KEY, JSON.stringify(s))
  return s
}

function save(s: DemoState) {
  localStorage.setItem(KEY, JSON.stringify(s))
  channel?.postMessage('changed')
  listeners.forEach((l) => l())
}

channel?.addEventListener('message', () => listeners.forEach((l) => l()))
window.addEventListener('storage', (e) => {
  if (e.key === KEY) listeners.forEach((l) => l())
})

/** Serialises writes across tabs, like a DynamoDB conditional write. */
async function exclusive<T>(fn: () => T): Promise<T> {
  if (navigator.locks) return navigator.locks.request('sardi-sahayak-write', async () => fn())
  return fn()
}

/** What a viewer may see, like the Cedar policy: exact spots only for the claimer and the coordinator. */
function redact(r: Rescue, viewer: Viewer): Rescue {
  if (viewer.kind === 'control') return r
  if (viewer.kind === 'volunteer' && r.claimedBy === viewer.id) return r
  return { ...r, exact: null, accuracyM: undefined, transcript: '' }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

export const mockApi = {
  subscribe(fn: () => void) {
    listeners.add(fn)
    return () => listeners.delete(fn)
  },

  snapshot(viewer: Viewer): DemoState {
    const s = load()
    return { ...s, rescues: s.rescues.map((r) => redact(r, viewer)) }
  },

  async report(text: string, tempC: number, mode: 'report' | 'bed', gps?: GpsFix | null): Promise<ReportResult> {
    await wait(700) // roughly the Transcribe + Bedrock round trip
    const e = extract(text)
    // A GPS fix beats words: name it after the nearest landmark, but pin the real spot.
    const nearest = gps ? [...LANDMARKS].sort((a, b) => distanceKm(a.at, gps) - distanceKm(b.at, gps))[0] : undefined
    if (!e.landmark && nearest) e.landmark = nearest
    if (!e.landmark) {
      return {
        ok: false,
        needsPlace: true,
        reply: {
          hi: 'माफ़ कीजिए, जगह समझ नहीं आई। पास की कोई जगह बताइए, जैसे ITO या कश्मीरी गेट।',
          en: "Sorry, I couldn't catch the place. Name a nearby landmark, like ITO or Kashmere Gate.",
        },
      }
    }
    const lm = e.landmark
    if (mode === 'bed' || e.needsBed) {
      const s = load()
      const shelter = nearestShelter(gps ?? lm.at, s)
      if (!shelter) {
        return { ok: false, reply: { hi: 'अभी पास में कोई खाली बिस्तर नहीं है। कोऑर्डिनेटर को खबर दी गई है।', en: 'No free beds nearby right now. The coordinator has been told.' } }
      }
      const km = distanceKm(gps ?? lm.at, shelter.at).toFixed(1)
      return {
        ok: true,
        shelter,
        reply: {
          hi: `सबसे पास ${shelter.name.hi} है, ${km} किलोमीटर दूर। वहाँ जगह है।`,
          en: `The nearest is ${shelter.name.en}, ${km} km away. It has space.`,
        },
      }
    }

    const rescue = await exclusive(() => {
      const s = load()
      s.seq += 1
      const now = Date.now()
      // Spread reports a little around the landmark so pins don't stack.
      const jitter = () => (Math.random() - 0.5) * 0.004
      const exact = gps ? { lat: gps.lat, lng: gps.lng } : { lat: lm.at.lat + jitter(), lng: lm.at.lng + jitter() }
      const r: Rescue = {
        id: `R-${s.seq}`,
        createdAt: now,
        changedAt: now,
        transcript: text,
        landmarkId: lm.id,
        exact,
        source: gps ? 'gps' : 'landmark',
        accuracyM: gps ? Math.round(gps.accuracyM) : undefined,
        nearKm: Math.round(distanceKm(exact, lm.at) * 10) / 10,
        area: { lat: Math.round(exact.lat * 100) / 100, lng: Math.round(exact.lng * 100) / 100 },
        people: e.people,
        who: e.who,
        noBlanket: e.noBlanket,
        urgency: urgencyOf(e, tempC),
        tempC,
        seenBy: [],
      }
      s.rescues.unshift(r)
      save(s)
      return r
    })
    return {
      ok: true,
      rescue,
      reply: {
        hi: `धन्यवाद। ${gps ? 'आपकी GPS जगह पर' : `${lm.name.hi} के पास`} ${describe(e, 'hi')} के लिए मदद भेज रहे हैं। पास के स्वयंसेवक को खबर दी गई है।`,
        en: `Thank you. We're sending help for ${describe(e, 'en')} ${gps ? 'at your GPS location' : `near ${lm.name.en}`}. The nearest volunteer has been alerted.`,
      },
    }
  },

  /** Exactly one claim wins; the loser learns who got it. */
  async claim(rescueId: string, volunteerId: string): Promise<{ ok: true } | { ok: false; by?: string; reason: 'taken' | 'no-stock' | 'gone' }> {
    await wait(250)
    return exclusive(() => {
      const s = load()
      const r = s.rescues.find((x) => x.id === rescueId)
      if (!r || r.reachedAt) return { ok: false as const, reason: 'gone' as const }
      if (r.claimedBy) return { ok: false as const, reason: 'taken' as const, by: r.claimedBy }
      const v = s.volunteers.find((x) => x.id === volunteerId)
      const p = s.pickups.find((x) => x.id === v?.pickupId)
      if (!v || !p || p.stock <= 0) return { ok: false as const, reason: 'no-stock' as const }
      p.stock -= 1
      r.claimedBy = volunteerId
      r.claimedAt = Date.now()
      r.changedAt = r.claimedAt
      r.seenBy = [volunteerId]
      r.shelterId = nearestShelter(r.exact ?? r.area, s)?.id
      save(s)
      return { ok: true as const }
    })
  },

  async reached(rescueId: string, volunteerId: string) {
    await wait(200)
    return exclusive(() => {
      const s = load()
      const r = s.rescues.find((x) => x.id === rescueId)
      if (!r || r.claimedBy !== volunteerId || r.reachedAt) return false
      r.reachedAt = Date.now()
      r.changedAt = r.reachedAt
      r.seenBy = [volunteerId]
      const sh = s.shelters.find((x) => x.id === r.shelterId)
      if (sh && sh.free > 0) sh.free -= 1
      save(s)
      return true
    })
  },

  async markSeen(rescueId: string, volunteerId: string) {
    return exclusive(() => {
      const s = load()
      const r = s.rescues.find((x) => x.id === rescueId)
      if (!r || r.seenBy.includes(volunteerId)) return
      r.seenBy.push(volunteerId)
      save(s)
    })
  },

  async setStep(ms: number) {
    return exclusive(() => {
      const s = load()
      s.stepMs = ms
      save(s)
    })
  },

  async reset() {
    return exclusive(() => save(seedState()))
  },
}

export const landmarkById = (id: string) => LANDMARKS.find((l) => l.id === id)
