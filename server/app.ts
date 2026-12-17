import { Hono, type Context } from 'hono'
import { ops, redact } from '../src/api/core'
import type { GpsFix, Outcome, Viewer } from '../src/api/types'
import { change, read, restart } from './store'
import { allowed, speech } from './voice'

/**
 * Sardi Sahayak's API, served at /api next to the app. The rules live in src/api/core.ts
 * (shared with the offline mock); this file checks who is asking and what they may see.
 *
 * Who is asking, for the demo: reporters are anonymous by design; volunteers are named by
 * their demo link (?v=ojas); the control room sends the coordinator PIN (CONTROL_PIN, an
 * Amplify secret). Without CONTROL_PIN set, as in local development, the control room is open.
 */

const OUTCOMES: Outcome[] = ['blanket', 'shelter', 'medical', 'not-found', 'declined']
const MAX_TEXT = 600

class Bad extends Error {
  readonly status: 400 | 401 | 429
  constructor(message: string, status: 400 | 401 | 429 = 400) {
    super(message)
    this.status = status
  }
}

const isControl = (c: Context) => {
  const pin = process.env.CONTROL_PIN
  return !pin || c.req.header('x-control-pin') === pin
}
const requireControl = (c: Context) => {
  if (!isControl(c)) throw new Bad('control room PIN needed', 401)
}

const str = (v: unknown, name: string, max = 80) => {
  if (typeof v !== 'string' || !v || v.length > max) throw new Bad(`${name} is missing or too long`)
  return v
}
const num = (v: unknown, name: string) => {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Bad(`${name} must be a number`)
  return v
}
const fix = (v: unknown): GpsFix | null => {
  if (v == null) return null
  const f = v as GpsFix
  const lat = num(f.lat, 'lat')
  const lng = num(f.lng, 'lng')
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new Bad('GPS out of range')
  return { lat, lng, accuracyM: Math.max(0, num(f.accuracyM, 'accuracyM')) }
}

async function body(c: Context): Promise<Record<string, unknown>> {
  const b = await c.req.json().catch(() => null)
  if (!b || typeof b !== 'object') throw new Bad('JSON body needed')
  return b as Record<string, unknown>
}

function viewerOf(c: Context): Viewer {
  const v = c.req.query('viewer') ?? 'reporter'
  if (v === 'control') {
    requireControl(c)
    return { kind: 'control' }
  }
  if (v.startsWith('volunteer:')) return { kind: 'volunteer', id: str(v.slice(10), 'volunteer') }
  return { kind: 'reporter' }
}

/** A volunteer acts for themself; 'control' acts only with the PIN. */
const actor = (c: Context, v: unknown) => {
  const a = str(v, 'actor')
  if (a === 'control') requireControl(c)
  return a
}

export const app = new Hono().basePath('/api')

app.onError((err, c) => {
  if (err instanceof Bad) return c.json({ error: err.message }, err.status)
  console.error(err)
  return c.json({ error: 'server error' }, 500)
})

app.get('/health', (c) => c.json({ ok: true }))

/** Sahayak's reply, spoken by Polly. The phone falls back to its own voice if this fails. */
app.post('/speak', async (c) => {
  const b = await body(c)
  const text = str(b.text, 'text', MAX_TEXT)
  const lang = b.lang === 'en' ? 'en' : 'hi'
  const who = c.req.header('x-forwarded-for')?.split(',')[0].trim() || 'local'
  if (!allowed(who)) throw new Bad('too many voice requests, try again in a minute', 429)
  const audio = await speech(text, lang)
  return c.body(audio as Uint8Array<ArrayBuffer>, 200, { 'content-type': 'audio/mpeg', 'cache-control': 'no-store' })
})

app.get('/state', async (c) => {
  const viewer = viewerOf(c)
  const s = await read()
  c.header('cache-control', 'no-store')
  return c.json({ ...s, rescues: s.rescues.map((r) => redact(r, viewer)) })
})

app.post('/report', async (c) => {
  const b = await body(c)
  const text = str(b.text, 'text', MAX_TEXT)
  const w = (b.weather ?? {}) as { tempC?: unknown; windKmh?: unknown }
  const weather = { tempC: num(w.tempC, 'tempC'), windKmh: num(w.windKmh, 'windKmh') }
  const mode = b.mode === 'bed' ? 'bed' : 'report'
  const gps = fix(b.gps)
  const result = await change((s, now) => ops.report(s, now, text, weather, mode, gps))
  // The reporter gets their own rescue back, without the exact spot (they know where they are).
  return c.json(result.rescue ? { ...result, rescue: redact(result.rescue, { kind: 'reporter' }) } : result)
})

app.post('/claim', async (c) => {
  const b = await body(c)
  const by = b.by === 'control' ? 'control' : 'self'
  if (by === 'control') requireControl(c)
  const id = str(b.id, 'id')
  const volunteerId = str(b.volunteerId, 'volunteerId')
  return c.json(await change((s, now) => ops.claim(s, now, id, volunteerId, by)))
})

app.post('/release', async (c) => {
  const b = await body(c)
  const id = str(b.id, 'id')
  const who = actor(c, b.actor)
  return c.json(await change((s, now) => ops.release(s, now, id, who)))
})

app.post('/close', async (c) => {
  const b = await body(c)
  const id = str(b.id, 'id')
  const who = actor(c, b.actor)
  const outcome = b.outcome as Outcome
  if (!OUTCOMES.includes(outcome)) throw new Bad('unknown outcome')
  return c.json(await change((s, now) => ops.close(s, now, id, who, outcome)))
})

app.post('/duty', async (c) => {
  const b = await body(c)
  const v = str(b.volunteerId, 'volunteerId')
  const on = b.onDuty === true
  await change((s, now) => ops.setDuty(s, now, v, on))
  return c.json({ ok: true })
})

app.post('/position', async (c) => {
  const b = await body(c)
  const v = str(b.volunteerId, 'volunteerId')
  const f = fix(b.fix)
  if (!f) throw new Bad('fix needed')
  await change((s, now) => ops.updatePosition(s, now, v, f))
  return c.json({ ok: true })
})

app.post('/seen', async (c) => {
  const b = await body(c)
  const id = str(b.id, 'id')
  const v = str(b.volunteerId, 'volunteerId')
  await change((s, now) => ops.markSeen(s, now, id, v))
  return c.json({ ok: true })
})

app.post('/night', async (c) => {
  requireControl(c)
  const b = await body(c)
  if (typeof b.coldNight === 'boolean') {
    const on = b.coldNight
    await change((s, now) => ops.setColdNight(s, now, on))
  }
  if (b.stepMs !== undefined) {
    const ms = Math.round(num(b.stepMs, 'stepMs'))
    if (ms < 5_000 || ms > 60 * 60_000) throw new Bad('stepMs out of range')
    await change((s, now) => ops.setStep(s, now, ms))
  }
  return c.json({ ok: true })
})

app.post('/reset', async (c) => {
  requireControl(c)
  await restart()
  return c.json({ ok: true })
})
