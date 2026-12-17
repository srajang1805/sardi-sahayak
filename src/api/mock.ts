import { ops, redact, type ClaimResult } from './core'
import { LANDMARKS, seedState } from './seed'
import type { DemoState, GpsFix, Outcome, ReportResult, Viewer } from './types'

/**
 * In-browser stand-in for the server (VITE_API=mock). State lives in localStorage and every
 * open tab on this device hears changes over a BroadcastChannel. It runs the same rules as
 * the server (core.ts), so it is also how the app works offline in development.
 */
const KEY = 'sardi-sahayak:state:v5'
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('sardi-sahayak') : null
const listeners = new Set<() => void>()

function load(): DemoState {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const s = JSON.parse(raw) as DemoState
      if (s.version === 5) return s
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

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Load, apply one op, save: serialised across tabs, like the server's lock. */
async function run<T>(fn: (s: DemoState, now: number) => T, delayMs = 0): Promise<T> {
  if (delayMs) await wait(delayMs)
  const apply = () => {
    const s = load()
    const out = fn(s, Date.now())
    save(s)
    return out
  }
  return navigator.locks ? navigator.locks.request('sardi-sahayak-write', async () => apply()) : apply()
}

export interface Api {
  subscribe(fn: () => void): () => void
  snapshot(viewer: Viewer): DemoState
  report(text: string, weather: { tempC: number; windKmh: number }, mode: 'report' | 'bed', gps?: GpsFix | null): Promise<ReportResult>
  claim(rescueId: string, volunteerId: string, by?: 'self' | 'control'): Promise<ClaimResult>
  release(rescueId: string, actor: string): Promise<boolean>
  close(rescueId: string, actor: string, outcome: Outcome): Promise<boolean>
  setDuty(volunteerId: string, onDuty: boolean): Promise<void>
  updatePosition(volunteerId: string, fix: GpsFix): Promise<void>
  markSeen(rescueId: string, volunteerId: string): Promise<void>
  setColdNight(on: boolean): Promise<void>
  setStep(ms: number): Promise<void>
  reset(): Promise<void>
}

export const mockApi: Api = {
  subscribe(fn) {
    listeners.add(fn)
    return () => listeners.delete(fn)
  },
  snapshot(viewer) {
    const s = load()
    return { ...s, rescues: s.rescues.map((r) => redact(r, viewer)) }
  },
  // The delays stand in for the network and, for a report, the speech and language round trip.
  report: (text, weather, mode, gps) => run((s, now) => ops.report(s, now, text, weather, mode, gps), 700),
  claim: (id, v, by = 'self') => run((s, now) => ops.claim(s, now, id, v, by), 250),
  release: (id, actor) => run((s, now) => ops.release(s, now, id, actor), 200),
  close: (id, actor, outcome) => run((s, now) => ops.close(s, now, id, actor, outcome), 200),
  setDuty: (v, on) => run((s, now) => ops.setDuty(s, now, v, on)),
  updatePosition: (v, fix) => run((s, now) => ops.updatePosition(s, now, v, fix)),
  markSeen: (id, v) => run((s, now) => ops.markSeen(s, now, id, v)),
  setColdNight: (on) => run((s, now) => ops.setColdNight(s, now, on)),
  setStep: (ms) => run((s, now) => ops.setStep(s, now, ms)),
  reset: async () => save(seedState()),
}

export const landmarkById = (id: string) => LANDMARKS.find((l) => l.id === id)
