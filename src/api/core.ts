import { describe, extract } from './agent'
import { riskWindow, urgencyFromWindow } from './risk'
import { activeClaim, alertOrder, distanceKm, nearestShelter } from './escalation'
import { LANDMARKS } from './seed'
import type { DemoState, GpsFix, Landmark, LatLng, Outcome, Rescue, ReportResult, Urgency, Viewer } from './types'

/**
 * The rescue rules, shared by the server (/api, on Postgres) and the in-browser mock.
 * Each op changes the state it is given in place and returns its result; the caller
 * loads the state first and saves it after, under a lock, so two ops never interleave.
 */
/** GPS more than this far from the place the reporter named is probably where they are, not where the person is. */
const GPS_TRUST_KM = 1.5
/** A fix farther than this from every known Delhi place is not in Delhi: it isn't used. */
const DELHI_KM = 40
/** Reports this close together within the window are the same person. */
const DUP_GPS_KM = 0.15
const DUP_WINDOW_MS = 60 * 60_000

/** What a viewer may see, like the Cedar policy: exact spots only for the claimer and the coordinator. */
export function redact(r: Rescue, viewer: Viewer): Rescue {
  if (viewer.kind === 'control') return r
  if (viewer.kind === 'volunteer' && r.claimedBy === viewer.id) return r
  return { ...r, exact: null, accuracyM: undefined, transcript: '' }
}

const nearestLandmark = (p: LatLng) => [...LANDMARKS].sort((a, b) => distanceKm(a.at, p) - distanceKm(b.at, p))[0]

/** Decide where the person is from the words and the phone's GPS. */
function resolvePlace(spoken: Landmark | undefined, gps: GpsFix | null | undefined) {
  if (gps && distanceKm(gps, nearestLandmark(gps).at) > DELHI_KM) {
    // The phone is outside Delhi (someone trying the app from elsewhere): use the words only.
    return spoken ? { lm: spoken, exact: null, gpsIgnored: true, outside: true } : null
  }
  if (gps && spoken && distanceKm(gps, spoken.at) > GPS_TRUST_KM) {
    // They named a place far from where they stand: they are reporting from elsewhere.
    return { lm: spoken, exact: null, gpsIgnored: true, outside: false }
  }
  if (gps) return { lm: spoken ?? nearestLandmark(gps), exact: gps as GpsFix, gpsIgnored: false, outside: false }
  if (spoken) return { lm: spoken, exact: null, gpsIgnored: false, outside: false }
  return null
}

function findDuplicate(s: DemoState, at: LatLng, landmarkId: string, fromGps: boolean, now: number) {
  return s.rescues.find((r) => {
    if (r.closedAt || now - r.createdAt > DUP_WINDOW_MS || !r.exact) return false
    if (fromGps && r.source === 'gps') return distanceKm(r.exact, at) <= DUP_GPS_KM
    // Otherwise compare by landmark, but only when both points really are at that landmark.
    const lmAt = LANDMARKS.find((l) => l.id === landmarkId)?.at
    return r.landmarkId === landmarkId && r.nearKm <= 0.5 && (!lmAt || distanceKm(at, lmAt) <= 0.5)
  })
}

const returnBlanket = (s: DemoState, volunteerId: string) => {
  const v = s.volunteers.find((x) => x.id === volunteerId)
  const p = s.pickups.find((x) => x.id === v?.pickupId)
  if (p && p.stock < p.capacity) p.stock += 1
}

export type ClaimResult = { ok: true } | { ok: false; by?: string; reason: 'taken' | 'no-stock' | 'gone' | 'busy' }

export const ops = {
  report(s: DemoState, now: number, text: string, weather: { tempC: number; windKmh: number }, mode: 'report' | 'bed', gps?: GpsFix | null): ReportResult {
    const { tempC, windKmh } = weather
    const e = extract(text)
    const place = resolvePlace(e.landmark, gps)
    if (!place) {
      const outside = gps && distanceKm(gps, nearestLandmark(gps).at) > DELHI_KM
      const why = outside
        ? { hi: 'आपका GPS दिल्ली से बाहर है। ', en: 'Your GPS is outside Delhi. ' }
        : { hi: '', en: '' }
      return {
        ok: false,
        needsPlace: true,
        medical: e.medical,
        reply: e.medical
          ? { hi: 'अगर हालत गंभीर है तो अभी 112 पर कॉल करें। साथ ही पास की कोई जगह बताइए, जैसे ITO या कश्मीरी गेट।', en: 'If this is serious, call 112 now. Also name a nearby landmark, like ITO or Kashmere Gate.' }
          : outside
            ? { hi: `${why.hi}दिल्ली में वो जगह बताइए जहाँ आपने उन्हें देखा, जैसे ITO या कश्मीरी गेट।`, en: `${why.en}Name the place in Delhi where you saw them, like ITO or Kashmere Gate.` }
            : { hi: 'माफ़ कीजिए, जगह समझ नहीं आई। पास की कोई जगह बताइए, जैसे ITO या कश्मीरी गेट।', en: "Sorry, I couldn't catch the place. Name a nearby landmark, like ITO or Kashmere Gate." },
      }
    }
    const { lm, gpsIgnored } = place

    if (mode === 'bed') {
      const from = place.exact ?? lm.at
      const shelter = nearestShelter(from, s)
      if (!shelter) {
        return { ok: false, reply: { hi: 'अभी पास में कोई खाली बिस्तर नहीं है। कोऑर्डिनेटर को खबर दी गई है।', en: 'No free beds nearby right now. The coordinator has been told.' } }
      }
      const km = distanceKm(from, shelter.at).toFixed(1)
      return {
        ok: true,
        shelter,
        reply: {
          hi: `सबसे पास ${shelter.name.hi} है, ${km} किलोमीटर दूर। वहाँ जगह है।`,
          en: `The nearest is ${shelter.name.en}, ${km} km away. It has space.`,
        },
      }
    }

    const result = (() => {
      // Spread landmark-only reports a little so pins don't stack.
      const jitter = () => (Math.random() - 0.5) * 0.004
      const exact = place.exact ? { lat: place.exact.lat, lng: place.exact.lng } : { lat: lm.at.lat + jitter(), lng: lm.at.lng + jitter() }
      const risk = riskWindow({ tempC, windKmh, who: e.who, noBlanket: e.noBlanket, medical: e.medical })
      const urgency = urgencyFromWindow(risk.windowMin, e.medical)

      const dup = findDuplicate(s, exact, lm.id, !!place.exact, now)
      if (dup) {
        dup.reports += 1
        dup.people = Math.max(dup.people, e.people)
        dup.urgency = Math.max(dup.urgency, urgency) as Urgency
        dup.medical ||= e.medical
        dup.noBlanket ||= e.noBlanket
        // The window only ever gets shorter: this report's estimate, counted from the first report.
        const sinceFirst = (now - dup.createdAt) / 60_000
        dup.windowMin = Math.min(dup.windowMin, Math.round(sinceFirst + risk.windowMin))
        if (dup.medical) dup.windowMin = 0
        if (place.exact && dup.source !== 'gps') {
          // A GPS report sharpens a landmark-only one.
          dup.exact = exact
          dup.source = 'gps'
          dup.accuracyM = Math.round(place.exact.accuracyM)
        }
        dup.changedAt = now
        if (!dup.claimedBy) dup.seenBy = []
        dup.log.push({ at: now, kind: 'report' })
        return { rescue: dup, duplicate: true }
      }

      s.seq += 1
      const r: Rescue = {
        id: `R-${s.seq}`,
        createdAt: now,
        changedAt: now,
        escalateFrom: now,
        transcript: text,
        landmarkId: lm.id,
        exact,
        source: place.exact ? 'gps' : 'landmark',
        accuracyM: place.exact ? Math.round(place.exact.accuracyM) : undefined,
        nearKm: Math.round(distanceKm(exact, lm.at) * 10) / 10,
        area: { lat: Math.round(exact.lat * 100) / 100, lng: Math.round(exact.lng * 100) / 100 },
        people: e.people,
        children: e.children || undefined,
        who: e.who,
        noBlanket: e.noBlanket,
        urgency,
        medical: e.medical,
        tempC,
        windKmh,
        feelsC: risk.feelsC,
        windowMin: risk.windowMin,
        seenBy: [],
        reports: 1,
        skipped: [],
        plan: [],
        log: [],
      }
      r.plan = alertOrder(r, s).map((v) => v.id)
      s.rescues.unshift(r)
      return { rescue: r, duplicate: false }
    })()

    const r = result.rescue
    const where = { hi: place.exact ? 'आपकी GPS जगह पर' : `${lm.name.hi} के पास`, en: place.exact ? 'at your GPS location' : `near ${lm.name.en}` }
    const call112 = { hi: 'हालत गंभीर लगती है: पहले 112 पर कॉल करें। ', en: 'This sounds serious: call 112 first. ' }
    const pre = { hi: e.medical ? call112.hi : '', en: e.medical ? call112.en : '' }
    const gpsNote = place.outside
      ? { hi: ' आपका GPS दिल्ली से बाहर है, इसलिए आपकी बताई जगह इस्तेमाल की।', en: ' Your GPS is outside Delhi, so we used the place you named.' }
      : gpsIgnored
        ? { hi: ` आपका GPS ${lm.name.hi} से दूर है, इसलिए आपकी बताई जगह इस्तेमाल की।`, en: ` Your GPS is far from ${lm.name.en}, so we used the place you named.` }
        : { hi: '', en: '' }
    const reply = result.duplicate
      ? {
          hi: `${pre.hi}धन्यवाद। ${where.hi} यह पहले से रिपोर्ट हो चुका है (${r.id}), मदद का इंतज़ाम हो रहा है।${gpsNote.hi}`,
          en: `${pre.en}Thank you. This was already reported ${where.en} (${r.id}), and help is being arranged.${gpsNote.en}`,
        }
      : {
          hi: `${pre.hi}धन्यवाद। ${where.hi} ${describe(e, 'hi', true)} के लिए मदद भेज रहे हैं। पास के स्वयंसेवक को खबर दी गई है।${gpsNote.hi}`,
          en: `${pre.en}Thank you. We're sending help for ${describe(e, 'en')} ${where.en}. The nearest volunteer has been alerted.${gpsNote.en}`,
        }
    return { ok: true, rescue: r, reply, medical: e.medical, duplicateOf: result.duplicate ? r.id : undefined, gpsIgnored }
  },

  /** Exactly one claim wins; the loser learns who got it. The coordinator can assign on a volunteer's behalf. */
  claim(s: DemoState, now: number, rescueId: string, volunteerId: string, by: 'self' | 'control' = 'self'): ClaimResult {
    const r = s.rescues.find((x) => x.id === rescueId)
    if (!r || r.closedAt) return { ok: false, reason: 'gone' }
    if (r.claimedBy) return { ok: false, reason: 'taken', by: r.claimedBy }
    const v = s.volunteers.find((x) => x.id === volunteerId)
    const p = s.pickups.find((x) => x.id === v?.pickupId)
    if (!v || !p || p.stock <= 0) return { ok: false, reason: 'no-stock' }
    if (activeClaim(volunteerId, s)) return { ok: false, reason: 'busy' }
    p.stock -= 1
    r.claimedBy = volunteerId
    r.claimedAt = now
    r.changedAt = now
    r.seenBy = by === 'self' ? [volunteerId] : []
    r.shelterId = nearestShelter(r.exact ?? r.area, s)?.id
    r.log.push({ at: now, kind: by === 'self' ? 'claimed' : 'assigned', by: volunteerId })
    return { ok: true }
  },

  /** "I can't go": the blanket goes back, escalation restarts without this volunteer. */
  release(s: DemoState, now: number, rescueId: string, actor: string) {
    const r = s.rescues.find((x) => x.id === rescueId)
    if (!r || r.closedAt || !r.claimedBy) return false
    if (actor !== 'control' && r.claimedBy !== actor) return false
    const who = r.claimedBy
    returnBlanket(s, who)
    r.skipped.push(who)
    r.log.push({ at: now, kind: 'released', by: actor === 'control' ? 'control' : who })
    r.claimedBy = undefined
    r.claimedAt = undefined
    r.shelterId = undefined
    r.escalateFrom = now
    r.plan = alertOrder(r, s).map((v) => v.id)
    r.changedAt = now
    r.seenBy = []
    return true
  },

  /** Every rescue ends with an outcome. The coordinator can close any open rescue. */
  close(s: DemoState, now: number, rescueId: string, actor: string, outcome: Outcome) {
    const r = s.rescues.find((x) => x.id === rescueId)
    if (!r || r.closedAt) return false
    if (actor !== 'control' && r.claimedBy !== actor) return false
    // The blanket comes back if it was never handed over.
    if (r.claimedBy && (outcome === 'not-found' || outcome === 'declined')) returnBlanket(s, r.claimedBy)
    if (outcome === 'shelter') {
      const sh = s.shelters.find((x) => x.id === (r.shelterId ?? nearestShelter(r.exact ?? r.area, s)?.id))
      if (sh && sh.free > 0) sh.free -= 1
      r.shelterId = sh?.id
    }
    r.closedAt = now
    r.outcome = outcome
    r.closedBy = actor
    r.changedAt = now
    r.log.push({ at: now, kind: 'closed', by: actor, outcome })
    return true
  },

  setDuty(s: DemoState, _now: number, volunteerId: string, onDuty: boolean) {
    const v = s.volunteers.find((x) => x.id === volunteerId)
    if (!v || v.onDuty === onDuty) return
    v.onDuty = onDuty
  },

  /** The volunteer's phone GPS replaces the seeded demo position. Small moves are ignored. */
  updatePosition(s: DemoState, _now: number, volunteerId: string, fix: GpsFix) {
    const v = s.volunteers.find((x) => x.id === volunteerId)
    if (!v) return
    if (v.atSource === 'gps' && distanceKm(v.at, fix) < 0.03 && Math.abs((v.accuracyM ?? 0) - fix.accuracyM) < 20) return
    v.at = { lat: fix.lat, lng: fix.lng }
    v.atSource = 'gps'
    v.accuracyM = Math.round(fix.accuracyM)
  },

  markSeen(s: DemoState, _now: number, rescueId: string, volunteerId: string) {
    const r = s.rescues.find((x) => x.id === rescueId)
    if (!r || r.seenBy.includes(volunteerId)) return
    r.seenBy.push(volunteerId)
  },

  setColdNight(s: DemoState, _now: number, on: boolean) {
    s.coldNight = on
  },

  setStep(s: DemoState, _now: number, ms: number) {
    s.stepMs = ms
  },
}
