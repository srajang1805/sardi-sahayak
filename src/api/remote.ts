import type { Actor, ClaimResult, FoodResult } from './core'
import type { Api } from './mock'
import { DEMO_STEP_MS } from './seed'
import type { DemoState, Viewer } from './types'

/**
 * The app's client for the server at /api. Screens read a cached snapshot synchronously;
 * the cache is refreshed every few seconds while a screen is open and visible, and at once
 * after anything this device does, so every phone and the control room see the same night.
 */

const POLL_MS = 2000
const PIN_KEY = 'sardi-sahayak:control-pin'

const EMPTY: DemoState = { version: 5, rescues: [], volunteers: [], pickups: [], shelters: [], stepMs: DEMO_STEP_MS, seq: 0 }

const listeners = new Set<() => void>()
const cache = new Map<string, { raw: string; state: DemoState }>()
/** Viewers a screen has asked for recently: these are the ones polled. */
const wanted = new Map<string, number>()
let timer: ReturnType<typeof setInterval> | null = null
/** 'ok' until the server refuses the control room: then 'ask', or 'wrong' if a stored PIN was refused. */
let pinState: 'ok' | 'ask' | 'wrong' = 'ok'

const viewerKey = (v: Viewer) => (v.kind === 'volunteer' ? `volunteer:${v.id}` : v.kind)
const notify = () => listeners.forEach((l) => l())

function headers(): HeadersInit {
  const pin = localStorage.getItem(PIN_KEY)
  return { 'content-type': 'application/json', ...(pin ? { 'x-control-pin': pin } : {}) }
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/${path}`, body === undefined ? { headers: headers() } : { method: 'POST', headers: headers(), body: JSON.stringify(body) })
  if (res.status === 401) {
    const next = localStorage.getItem(PIN_KEY) ? 'wrong' : 'ask'
    if (pinState !== next) {
      pinState = next
      notify()
    }
  }
  if (!res.ok) throw new Error(`${path}: ${res.status} ${(await res.json().catch(() => ({})))?.error ?? ''}`.trim())
  return res.json() as Promise<T>
}

async function refresh(key: string) {
  try {
    const state = await call<DemoState>(`state?viewer=${encodeURIComponent(key)}`)
    const raw = JSON.stringify(state)
    if (cache.get(key)?.raw === raw) return
    cache.set(key, { raw, state })
    if (key === 'control') pinState = 'ok'
    notify()
  } catch {
    /* offline or refused: keep showing the last night we saw */
  }
}

/** Refresh every viewer a screen asked for in the last minute. */
function refreshAll() {
  const now = Date.now()
  for (const [key, at] of wanted) {
    if (now - at > 60_000) wanted.delete(key)
    else void refresh(key)
  }
}

function startPolling() {
  if (timer || document.hidden) return
  timer = setInterval(refreshAll, POLL_MS)
}
function stopPolling() {
  if (timer) clearInterval(timer)
  timer = null
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopPolling()
  else if (listeners.size) {
    refreshAll()
    startPolling()
  }
})

/** Run an action, then show its effect right away. */
async function act<T>(path: string, body: unknown): Promise<T> {
  const out = await call<T>(path, body)
  refreshAll()
  return out
}

export const remoteApi: Api & { pin: { state(): 'ok' | 'ask' | 'wrong'; set(pin: string): void } } = {
  subscribe(fn) {
    listeners.add(fn)
    refreshAll()
    startPolling()
    return () => {
      listeners.delete(fn)
      if (!listeners.size) stopPolling()
    }
  },
  snapshot(viewer) {
    const key = viewerKey(viewer)
    if (!wanted.has(key)) {
      wanted.set(key, Date.now())
      void refresh(key)
    } else wanted.set(key, Date.now())
    return cache.get(key)?.state ?? EMPTY
  },
  report: (text, weather, mode, gps) => act('report', { text, weather, mode, gps }),
  claim: (id, volunteerId, by = 'self') => act<ClaimResult>('claim', { id, volunteerId, by }),
  release: (id, actor) => act('release', { id, actor }),
  close: (id, actor, outcome) => act('close', { id, actor, outcome }),
  setDuty: (volunteerId, onDuty) => act('duty', { volunteerId, onDuty }),
  updatePosition: (volunteerId, fix) => act('position', { volunteerId, fix }),
  markSeen: (id, volunteerId) => act('seen', { id, volunteerId }),
  setColdNight: (coldNight) => act('night', { coldNight }),
  setStep: (stepMs) => act('night', { stepMs }),
  reset: () => act('reset', {}),
  addPhoto: (id, key, image) => act<{ ok: boolean }>('photo', { id, key, image }).then((r) => r.ok, () => false),
  async photoUrl(id, viewer) {
    const res = await fetch(`/api/photo/${encodeURIComponent(id)}?viewer=${encodeURIComponent(viewerKey(viewer))}`, { headers: headers() })
    if (!res.ok) return null
    return URL.createObjectURL(await res.blob())
  },
  food: (id, action, actor: Actor) =>
    act<boolean | FoodResult>('food', {
      id,
      action,
      actor: actor.kind === 'volunteer' ? actor.id : actor.kind,
      key: actor.kind === 'reporter' ? actor.key : undefined,
    }),
  pin: {
    state: () => pinState,
    set(pin: string) {
      localStorage.setItem(PIN_KEY, pin)
      // Ask the server straight away; the answer flips the state to 'ok' or 'wrong'.
      if (pinState === 'wrong') {
        pinState = 'ask'
        notify()
      }
      void refresh('control')
    },
  },
}
