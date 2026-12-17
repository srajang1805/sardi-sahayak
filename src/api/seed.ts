import { riskWindow } from './risk'
import type { DemoState, Landmark } from './types'

/**
 * Landmarks the agent understands. Coordinates are approximate public locations.
 * Night-shelter rows below are SAMPLE locations near real rain-basera sites; replace
 * them with the DUSIB list (step E of the build guide) before the demo.
 */
export const LANDMARKS: Landmark[] = [
  { id: 'ito', name: { hi: 'ITO फ्लाईओवर', en: 'ITO flyover' }, at: { lat: 28.6289, lng: 77.241 }, aliases: ['ito', 'आईटीओ', 'आई टी ओ', 'आइटीओ'] },
  { id: 'india-gate', name: { hi: 'इंडिया गेट', en: 'India Gate' }, at: { lat: 28.6129, lng: 77.2295 }, aliases: ['india gate', 'इंडिया गेट', 'इण्डिया गेट'] },
  { id: 'kashmere-gate', name: { hi: 'कश्मीरी गेट', en: 'Kashmere Gate' }, at: { lat: 28.6676, lng: 77.2281 }, aliases: ['kashmere gate', 'kashmiri gate', 'कश्मीरी गेट', 'कश्मीर गेट', 'isbt'] },
  { id: 'chandni-chowk', name: { hi: 'चांदनी चौक', en: 'Chandni Chowk' }, at: { lat: 28.6506, lng: 77.2303 }, aliases: ['chandni chowk', 'चांदनी चौक', 'चाँदनी चौक'] },
  { id: 'cp', name: { hi: 'कनॉट प्लेस', en: 'Connaught Place' }, at: { lat: 28.6315, lng: 77.2167 }, aliases: ['connaught', 'cp', 'कनॉट', 'राजीव चौक', 'rajiv chowk', 'सीपी'] },
  { id: 'nizamuddin', name: { hi: 'निज़ामुद्दीन', en: 'Nizamuddin' }, at: { lat: 28.5893, lng: 77.2507 }, aliases: ['nizamuddin', 'निज़ामुद्दीन', 'निजामुद्दीन'] },
  { id: 'sarai-kale-khan', name: { hi: 'सराय काले खां', en: 'Sarai Kale Khan' }, at: { lat: 28.589, lng: 77.2585 }, aliases: ['sarai kale khan', 'सराय काले खां', 'सराय काले खान'] },
  { id: 'aiims', name: { hi: 'एम्स', en: 'AIIMS' }, at: { lat: 28.5672, lng: 77.21 }, aliases: ['aiims', 'एम्स', 'ऐम्स'] },
]

export const DEMO_STEP_MS = 30_000

const pick = (r: { feelsC: number; windowMin: number }) => ({ feelsC: r.feelsC, windowMin: r.windowMin })

export function seedState(now = Date.now()): DemoState {
  return {
    version: 5,
    seq: 103,
    stepMs: DEMO_STEP_MS,
    volunteers: [
      { id: 'ojas', name: { hi: 'ओजस', en: 'Ojas' }, pickupId: 'p-ito', at: { lat: 28.6322, lng: 77.2362 }, onDuty: true, atSource: 'demo' },
      { id: 'yash', name: { hi: 'यश', en: 'Yash' }, pickupId: 'p-kashmere', at: { lat: 28.6551, lng: 77.2262 }, onDuty: true, atSource: 'demo' },
      { id: 'vishakha', name: { hi: 'विशाखा', en: 'Vishakha' }, pickupId: 'p-nizamuddin', at: { lat: 28.5921, lng: 77.2471 }, onDuty: true, atSource: 'demo' },
    ],
    pickups: [
      { id: 'p-ito', name: { hi: 'ITO पॉइंट', en: 'ITO point' }, at: { lat: 28.6301, lng: 77.2385 }, stock: 12, capacity: 12 },
      { id: 'p-kashmere', name: { hi: 'कश्मीरी गेट पॉइंट', en: 'Kashmere Gate point' }, at: { lat: 28.6662, lng: 77.2297 }, stock: 8, capacity: 12 },
      { id: 'p-nizamuddin', name: { hi: 'निज़ामुद्दीन पॉइंट', en: 'Nizamuddin point' }, at: { lat: 28.5905, lng: 77.2489 }, stock: 10, capacity: 12 },
    ],
    shelters: [
      { id: 's-yamuna', name: { hi: 'रैन बसेरा, यमुना पुश्ता', en: 'Night shelter, Yamuna Pushta' }, at: { lat: 28.6606, lng: 77.2392 }, capacity: 60, free: 14 },
      { id: 's-sarai', name: { hi: 'रैन बसेरा, सराय काले खां', en: 'Night shelter, Sarai Kale Khan' }, at: { lat: 28.5873, lng: 77.2566 }, capacity: 50, free: 9 },
      { id: 's-aiims', name: { hi: 'रैन बसेरा, एम्स', en: 'Night shelter, AIIMS' }, at: { lat: 28.5661, lng: 77.2082 }, capacity: 80, free: 21 },
      { id: 's-ito', name: { hi: 'रैन बसेरा, ITO', en: 'Night shelter, ITO' }, at: { lat: 28.6268, lng: 77.2437 }, capacity: 40, free: 6 },
    ],
    rescues: [
      {
        id: 'R-102',
        createdAt: now - 90_000,
        changedAt: now - 90_000,
        transcript: 'कश्मीरी गेट बस अड्डे के बाहर दो लोग सो रहे हैं, कंबल नहीं है',
        landmarkId: 'kashmere-gate',
        exact: { lat: 28.6683, lng: 77.2271 },
        source: 'gps',
        accuracyM: 14,
        nearKm: 0.1,
        area: { lat: 28.67, lng: 77.23 },
        people: 2,
        who: 'adult',
        noBlanket: true,
        urgency: 3,
        tempC: 4,
        windKmh: 9,
        ...pick(riskWindow({ tempC: 4, windKmh: 9, who: 'adult', noBlanket: true, medical: false })),
        seenBy: [],
        medical: false,
        reports: 1,
        escalateFrom: now - 90_000,
        skipped: [],
        plan: ['yash', 'ojas', 'vishakha'],
        log: [],
      },
      {
        id: 'R-101',
        createdAt: now - 40 * 60_000,
        changedAt: now - 12 * 60_000,
        transcript: 'India gate ke paas ek aurat aur bachcha baithe hain',
        landmarkId: 'india-gate',
        exact: { lat: 28.6121, lng: 77.2311 },
        source: 'gps',
        accuracyM: 22,
        nearKm: 0.2,
        area: { lat: 28.61, lng: 77.23 },
        people: 2,
        who: 'family',
        noBlanket: false,
        urgency: 2,
        tempC: 5,
        windKmh: 7,
        ...pick(riskWindow({ tempC: 5, windKmh: 7, who: 'family', noBlanket: false, medical: false })),
        claimedBy: 'ojas',
        claimedAt: now - 36 * 60_000,
        closedAt: now - 12 * 60_000,
        outcome: 'shelter',
        closedBy: 'ojas',
        shelterId: 's-ito',
        seenBy: ['ojas', 'yash', 'vishakha'],
        medical: false,
        reports: 1,
        escalateFrom: now - 40 * 60_000,
        skipped: [],
        plan: ['ojas', 'vishakha', 'yash'],
        log: [
          { at: now - 36 * 60_000, kind: 'claimed', by: 'ojas' },
          { at: now - 12 * 60_000, kind: 'closed', by: 'ojas', outcome: 'shelter' },
        ],
      },
    ],
  }
}
