import { useEffect, useMemo, useRef, useState } from 'react'
import { api, landmarkById } from '../api'
import { distanceKm, rescueStatus, walkMinutes, type Status } from '../api/escalation'
import type { DemoState, Rescue, Volunteer as V } from '../api/types'
import { GeoMap, type MapRescue } from '../components/GeoMap'
import { NavButton, PixelIcon, SimNote, StateBand, StockStrip, TopBar, Urgency, fmtClock, rescueHeadline, useAgo } from '../components/ui'
import { useDemo, useNow } from '../lib/hooks'
import { useLang } from '../lib/i18n'

const VOL_KEY = 'sardi-sahayak:volunteer'

function volunteerFromHash(): string | null {
  const q = location.hash.split('?')[1]
  return q ? new URLSearchParams(q).get('v') : null
}

export function Volunteer() {
  const [id, setId] = useState<string | null>(() => volunteerFromHash() ?? localStorage.getItem(VOL_KEY))
  const choose = (v: string | null) => {
    if (v) localStorage.setItem(VOL_KEY, v)
    else localStorage.removeItem(VOL_KEY)
    history.replaceState(null, '', v ? `#/volunteer?v=${v}` : '#/volunteer')
    setId(v)
  }
  return id ? <VolunteerHome id={id} onSwitch={() => choose(null)} /> : <PickVolunteer onPick={choose} />
}

function PickVolunteer({ onPick }: { onPick: (id: string) => void }) {
  const { t, pick } = useLang()
  const state = useDemo({ kind: 'control' })
  return (
    <div className="screen volunteer">
      <TopBar />
      <main className="pick">
        <h1 className="pick-title">{t('whoAreYou')}</h1>
        <p className="pick-sub">{t('pickVolunteer')}</p>
        <ul className="pick-list">
          {state.volunteers.map((v) => {
            const p = state.pickups.find((x) => x.id === v.pickupId)
            return (
              <li key={v.id}>
                <button className="pick-btn" onClick={() => onPick(v.id)}>
                  <span className="pick-name">{pick(v.name)}</span>
                  <span className="pick-point">{p && pick(p.name)}</span>
                </button>
              </li>
            )
          })}
        </ul>
        <SimNote />
      </main>
    </div>
  )
}

type Row = { r: Rescue; st: Status }

function VolunteerHome({ id, onSwitch }: { id: string; onSwitch: () => void }) {
  const { t, pick } = useLang()
  const viewer = useMemo(() => ({ kind: 'volunteer' as const, id }), [id])
  const state = useDemo(viewer)
  const now = useNow()
  const me = state.volunteers.find((v) => v.id === id)
  const pickup = state.pickups.find((p) => p.id === me?.pickupId)
  const [selected, setSelected] = useState<string | null>(null)

  const rows: Row[] = state.rescues.map((r) => ({ r, st: rescueStatus(r, state, now) }))
  const mine = rows.find((x) => x.r.claimedBy === id && x.st.state === 'claimed')
  const open = rows.filter((x) => x.st.state === 'waiting' || x.st.state === 'escalated')
  const done = rows.filter((x) => x.st.state === 'reached' || (x.st.state === 'claimed' && x.r.claimedBy !== id))
  const alertingMe = open.find((x) => x.st.alerted?.id === id)
  const focus = rows.find((x) => x.r.id === selected) ?? mine ?? alertingMe ?? open[0]

  // Stock flash when a blanket leaves the strip.
  const [flash, setFlash] = useState(false)
  const lastStock = useRef(pickup?.stock)
  useEffect(() => {
    if (pickup && lastStock.current !== undefined && pickup.stock < lastStock.current) {
      setFlash(true)
      const tm = setTimeout(() => setFlash(false), 1200)
      lastStock.current = pickup.stock
      return () => clearTimeout(tm)
    }
    lastStock.current = pickup?.stock
  }, [pickup])

  // Opening a card counts as seeing it; the lamp stops pulsing on this phone.
  useEffect(() => {
    if (focus && !focus.r.seenBy.includes(id)) api.markSeen(focus.r.id, id)
  }, [focus, id])

  if (!me || !pickup) return null

  const mapRescues: MapRescue[] = rows.map(({ r, st }) => ({
    id: r.id,
    urgency: r.urgency,
    area: r.area,
    exact: r.exact,
    accuracyM: r.accuracyM,
    state: st.state,
    mine: r.claimedBy === id,
    unseen: (st.state === 'waiting' || st.state === 'escalated') && !r.seenBy.includes(id),
  }))
  const myShelter = mine && state.shelters.find((s) => s.id === mine.r.shelterId)
  const route = mine?.r.exact ? [me.at, mine.r.exact, ...(myShelter ? [myShelter.at] : [])] : undefined

  return (
    <div className="screen volunteer">
      <TopBar>
        <button className="who-chip" onClick={onSwitch} title={t('switchVolunteer')}>
          {pick(me.name)}
          <span className="who-switch">{t('switchVolunteer')}</span>
        </button>
      </TopBar>
      <GeoMap
        rescues={mapRescues}
        shelters={state.shelters}
        pickups={[pickup]}
        me={me.at}
        route={route}
        selectedId={focus?.r.id}
        onSelect={setSelected}
        label={t('openRescues')}
      />
      <main className="vol-main">
        {focus ? <RescueCard key={focus.r.id} row={focus} me={me} state={state} now={now} /> : <p className="empty-state">{t('allQuiet')}</p>}
        <StockStrip pickup={pickup} flash={flash} />
        {open.filter((x) => x !== focus).length > 0 && (
          <RescueList title={t('openRescues')} rows={open.filter((x) => x !== focus)} me={me} onPick={setSelected} />
        )}
        {done.filter((x) => x !== focus).length > 0 && (
          <RescueList title={t('done')} rows={done.filter((x) => x !== focus).slice(0, 4)} me={me} onPick={setSelected} />
        )}
        <SimNote />
      </main>
    </div>
  )
}

function RescueCard({ row, me, state, now }: { row: Row; me: V; state: DemoState; now: number }) {
  const { lang, t, pick } = useLang()
  const { r, st } = row
  const [pending, setPending] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const lm = landmarkById(r.landmarkId)
  const isMine = r.claimedBy === me.id
  const km = distanceKm(me.at, r.exact ?? r.area)
  const shelter = state.shelters.find((s) => s.id === r.shelterId)
  const claimer = state.volunteers.find((v) => v.id === r.claimedBy)
  const pickup = state.pickups.find((p) => p.id === me.pickupId)
  const ago = useAgo()

  async function claim() {
    setPending(true)
    setMsg(null)
    const res = await api.claim(r.id, me.id)
    setPending(false)
    if (!res.ok) {
      if (res.reason === 'taken') {
        const by = state.volunteers.find((v) => v.id === res.by)
        setMsg(`${t('takenBy')} ${by ? pick(by.name) : ''}`)
      } else setMsg(t(res.reason === 'no-stock' ? 'noStock' : 'goneNow'))
    }
  }
  async function reached() {
    setPending(true)
    await api.reached(r.id, me.id)
    setPending(false)
  }

  const right = st.state === 'waiting' ? `${t('nextIn')} ${fmtClock(st.msLeft)}` : r.id
  return (
    <article className={`paper rescue-card${st.state === 'reached' ? ' is-reached' : ''}`} aria-labelledby={`h-${r.id}`}>
      <StateBand state={st.state} right={right} />
      <div className="paper-body">
        {isMine && st.state === 'claimed' && <span className="stamp" aria-hidden="true">{t('stamped')}</span>}
        <h2 id={`h-${r.id}`} className="paper-title">
          {isMine || !lm ? rescueHeadline(r, lang) : r.nearKm > 1 ? `${lm.name[lang]} ${t('nearArea')} (${r.nearKm.toFixed(1)} ${t('km')})` : `${lm.name[lang]} ${t('nearArea')}`}
        </h2>
        <div className="tags">
          <Urgency level={r.urgency} />
          {r.noBlanket && <span className="tag">{t('noBlanket')}</span>}
          <span className="tag num">{r.tempC}°C</span>
          <span className="tag">{ago(now - r.createdAt)}</span>
          {isMine && r.exact && (
            <span className="tag tag-gps">
              {r.source === 'gps' ? <>{t('gpsTag')} <span className="num">±{r.accuracyM ?? '?'} {t('metres')}</span></> : t('landmarkTag')}
            </span>
          )}
        </div>
        <p className="paper-meta num">
          {km.toFixed(1)} {t('km')} · ~{walkMinutes(km)} {t('min')}
        </p>

        {isMine && r.transcript && (
          <blockquote className="heard">
            <span>{t('heard')}</span>“{r.transcript}”
          </blockquote>
        )}
        {!isMine && (st.state === 'waiting' || st.state === 'escalated') && <p className="paper-note">{t('exactAfterClaim')}</p>}
        {!isMine && st.state === 'claimed' && claimer && <p className="paper-note">{pick(claimer.name)} {t('ev_claimed')}</p>}

        {isMine && st.state === 'claimed' && shelter && (
          <div className="shelter-line">
            <PixelIcon name="house" size={14} />
            <span>
              {t('shelterFor')}: <b>{pick(shelter.name)}</b> · <span className="num">{shelter.free}</span> {t('bedsFree')} <span className="sim-tag">{t('simulated')}</span>
            </span>
          </div>
        )}

        {(st.state === 'waiting' || st.state === 'escalated') && (
          <button className="btn btn-claim" onClick={claim} disabled={pending || (pickup?.stock ?? 0) <= 0} aria-busy={pending}>
            {pending ? t('claiming') : t('claim')}
            {!pending && <span className="btn-sub">{t('claimSub')}</span>}
          </button>
        )}
        {isMine && st.state === 'claimed' && (
          <>
            <p className="paper-note">{t('takeBlanket')}</p>
            {r.exact && <NavButton to={r.exact} from={me.at} label={t('navToPerson')} />}
            <div className="btn-row">
              {shelter && <NavButton to={shelter.at} from={r.exact ?? me.at} label={t('navToShelter')} variant="ghost" />}
              <button className="btn btn-done" onClick={reached} disabled={pending}>
                <PixelIcon name="check" size={14} />
                {t('reachedBtn')}
              </button>
            </div>
          </>
        )}
        {(pickup?.stock ?? 0) <= 0 && st.state === 'waiting' && <p className="paper-error">{t('noStock')}</p>}
        {msg && <p className="paper-error" role="alert">{msg}</p>}
      </div>
    </article>
  )
}

function RescueList({ title, rows, me, onPick }: { title: string; rows: Row[]; me: V; onPick: (id: string) => void }) {
  const { lang, t } = useLang()
  return (
    <section className="rlist">
      <h3 className="rlist-title">{title}</h3>
      <ul>
        {rows.map(({ r, st }) => {
          const lm = landmarkById(r.landmarkId)
          const unseen = (st.state === 'waiting' || st.state === 'escalated') && !r.seenBy.includes(me.id)
          return (
            <li key={r.id}>
              <button className={`rrow rrow-${st.state}${unseen ? ' unseen' : ''}`} onClick={() => onPick(r.id)}>
                <span className={`rrow-dot dot-${st.state}`} aria-hidden="true" />
                <span className="rrow-place">{r.claimedBy === me.id ? rescueHeadline(r, lang) : lm?.name[lang]}</span>
                <span className="rrow-state">{t(`st_${st.state}`)}</span>
                <span className="rrow-km num">{distanceKm(me.at, r.exact ?? r.area).toFixed(1)} {t('km')}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
