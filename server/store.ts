import { createDatabaseConnector } from '@aws-amplifygen3/db-js'
import pg from 'pg'
import { seedState } from '../src/api/seed'
import type { DemoState, Pickup, Rescue, Shelter, Volunteer } from '../src/api/types'

/**
 * The night's state in Postgres. Every change runs in one transaction under one advisory
 * lock: load, apply a rule from core.ts, write back only the rows that changed. Two
 * volunteers pressing "claim" at the same moment are served one after the other, so
 * exactly one of them wins.
 */

let pool: Promise<pg.Pool> | null = null
// db-js finds the local stack under `local run`, and the branch database when deployed.
const getPool = () => (pool ??= createDatabaseConnector().pgConfig().then((c) => new pg.Pool({ ...c, max: 5 })))

const LOCK = 7_042_026 // any constant: the one lock all writers share
/** Closed rescues older than this are left out of the night's state. */
const KEEP_CLOSED_MS = 24 * 60 * 60_000

type Loaded = { state: DemoState; raw: Map<string, string> }
const key = (table: string, id: string) => `${table}:${id}`
const nightKey = (s: DemoState) => JSON.stringify([s.stepMs, !!s.coldNight, s.seq])

async function load(db: pg.PoolClient): Promise<Loaded | null> {
  const night = await db.query<{ step_ms: number; cold_night: boolean; seq: number }>('select step_ms, cold_night, seq from night where id = 1')
  const n = night.rows[0]
  if (!n) return null
  const since = new Date(Date.now() - KEEP_CLOSED_MS)
  const rescues = await db.query<{ doc: Rescue }>('select doc from rescues where closed_at is null or created_at > $1 order by created_at desc', [since])
  const volunteers = await db.query<{ doc: Volunteer }>('select doc from volunteers order by pos')
  const pickups = await db.query<{ doc: Pickup }>('select doc from pickups order by pos')
  const shelters = await db.query<{ doc: Shelter }>('select doc from shelters order by pos')
  const state: DemoState = {
    version: 5,
    rescues: rescues.rows.map((r) => r.doc),
    volunteers: volunteers.rows.map((r) => r.doc),
    pickups: pickups.rows.map((r) => r.doc),
    shelters: shelters.rows.map((r) => r.doc),
    stepMs: n.step_ms,
    coldNight: n.cold_night,
    seq: n.seq,
  }
  return { state, raw: rowsOf(state) }
}

function rowsOf(s: DemoState) {
  const raw = new Map<string, string>()
  s.rescues.forEach((r) => raw.set(key('rescues', r.id), JSON.stringify(r)))
  s.volunteers.forEach((v) => raw.set(key('volunteers', v.id), JSON.stringify(v)))
  s.pickups.forEach((p) => raw.set(key('pickups', p.id), JSON.stringify(p)))
  s.shelters.forEach((x) => raw.set(key('shelters', x.id), JSON.stringify(x)))
  raw.set('night', nightKey(s))
  return raw
}

/** Write the rows whose JSON differs from what was loaded. */
async function save(db: pg.PoolClient, s: DemoState, before: Map<string, string>) {
  const changed = (k: string, doc: unknown) => before.get(k) !== JSON.stringify(doc)
  const ts = (ms?: number) => (ms ? new Date(ms) : null)

  for (const r of s.rescues) {
    if (!changed(key('rescues', r.id), r)) continue
    await db.query(
      `insert into rescues (id, created_at, claimed_by, closed_at, doc, updated_at) values ($1, $2, $3, $4, $5, now())
       on conflict (id) do update set claimed_by = excluded.claimed_by, closed_at = excluded.closed_at, doc = excluded.doc, updated_at = now()`,
      [r.id, ts(r.createdAt), r.claimedBy ?? null, ts(r.closedAt), r],
    )
  }
  for (const [pos, v] of s.volunteers.entries()) {
    if (!changed(key('volunteers', v.id), v)) continue
    await db.query(
      `insert into volunteers (id, pos, on_duty, doc, updated_at) values ($1, $2, $3, $4, now())
       on conflict (id) do update set pos = excluded.pos, on_duty = excluded.on_duty, doc = excluded.doc, updated_at = now()`,
      [v.id, pos, v.onDuty, v],
    )
  }
  for (const [pos, p] of s.pickups.entries()) {
    if (!changed(key('pickups', p.id), p)) continue
    await db.query(
      `insert into pickups (id, pos, stock, doc, updated_at) values ($1, $2, $3, $4, now())
       on conflict (id) do update set pos = excluded.pos, stock = excluded.stock, doc = excluded.doc, updated_at = now()`,
      [p.id, pos, p.stock, p],
    )
  }
  for (const [pos, x] of s.shelters.entries()) {
    if (!changed(key('shelters', x.id), x)) continue
    await db.query(
      `insert into shelters (id, pos, doc, updated_at) values ($1, $2, $3, now())
       on conflict (id) do update set pos = excluded.pos, doc = excluded.doc, updated_at = now()`,
      [x.id, pos, x],
    )
  }
  if (before.get('night') !== nightKey(s)) {
    await db.query(
      `insert into night (id, step_ms, cold_night, seq, updated_at) values (1, $1, $2, $3, now())
       on conflict (id) do update set step_ms = excluded.step_ms, cold_night = excluded.cold_night, seq = excluded.seq, updated_at = now()`,
      [s.stepMs, !!s.coldNight, s.seq],
    )
  }
}

async function tx<T>(fn: (db: pg.PoolClient) => Promise<T>): Promise<T> {
  const db = await (await getPool()).connect()
  try {
    await db.query('begin')
    await db.query('select pg_advisory_xact_lock($1)', [LOCK])
    const out = await fn(db)
    await db.query('commit')
    return out
  } catch (e) {
    await db.query('rollback').catch(() => {})
    throw e
  } finally {
    db.release()
  }
}

/** Load the night, seeding an empty database with the demo night first. */
async function loadOrSeed(db: pg.PoolClient): Promise<Loaded> {
  const got = await load(db)
  if (got) return got
  const s = seedState()
  await save(db, s, new Map())
  return { state: s, raw: rowsOf(s) }
}

/** Read the night. Reads take no lock; the first read on an empty database seeds it. */
export async function read(): Promise<DemoState> {
  const db = await (await getPool()).connect()
  try {
    const got = await load(db)
    if (got) return got.state
  } finally {
    db.release()
  }
  return tx(async (db) => (await loadOrSeed(db)).state)
}

/** Apply one rule to the night, atomically. */
export function change<T>(fn: (s: DemoState, now: number) => T): Promise<T> {
  return tx(async (db) => {
    const { state, raw } = await loadOrSeed(db)
    const out = fn(state, Date.now())
    await save(db, state, raw)
    return out
  })
}

/** The reporter's photo for a rescue. Stored apart from the night's state, read only by /api. */
export async function putPhoto(rescueId: string, image: Buffer) {
  const db = await getPool()
  await db.query(
    `insert into rescue_photos (rescue_id, image) values ($1, $2)
     on conflict (rescue_id) do update set image = excluded.image, created_at = now()`,
    [rescueId, image],
  )
}
export async function getPhoto(rescueId: string): Promise<Buffer | null> {
  const db = await getPool()
  const got = await db.query<{ image: Buffer }>('select image from rescue_photos where rescue_id = $1', [rescueId])
  return got.rows[0]?.image ?? null
}
export async function deletePhoto(rescueId: string) {
  const db = await getPool()
  await db.query('delete from rescue_photos where rescue_id = $1', [rescueId])
}

/** Start the night again from the demo seed: every rescue is removed. */
export function restart(): Promise<void> {
  return tx(async (db) => {
    await db.query('delete from rescues')
    await db.query('delete from volunteers')
    await db.query('delete from pickups')
    await db.query('delete from shelters')
    await db.query('delete from night')
    await save(db, seedState(), new Map())
  })
}
