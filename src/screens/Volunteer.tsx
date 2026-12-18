import { useEffect, useMemo, useRef, useState } from 'react'
import { api, landmarkById } from '../api'
import { activeClaim, distanceKm, rescueStatus, walkMinutes, type Status } from '../api/escalation'
import type { DemoState, Outcome, Rescue, Volunteer as V } from '../api/types'
import { GeoMap, type MapRescue } from '../components/GeoMap'
import { Skyline } from '../components/Winter'
import { FoodPanel, RescuePhoto } from '../components/Care'
import { Kohra, coldness, thaw } from '../components/Kohra'
import { NavButton, PixelIcon, RiskMeter, SimNote, StateBand, StockStrip, TopBar, Urgency, fmtClock, placeLabel, rescueHeadline, useAgo } from '../components/ui'
import { useAlerts, useDemo, useGeolocation, useNow } from '../lib/hooks'
import { minutesLeft } from '../api/risk'
import { useLang } from '../lib/i18n'

const VOL_KEY = 'sardi-sahayak:volunteer'
const OUTCOMES: Outcome[] = ['blanket', 'shelter', 'medical', 'not-found', 'declined']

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
const isOpen = (st: Status) => st.state === 'waiting' || st.state === 'escalated'

function VolunteerHome({ id, onSwitch }: { id: string; onSwitch: () => void }) {
  const { lang, t, pick } = useLang()
  const viewer = useMemo(() => ({ kind: 'volunteer' as const, id }), [id])
  const state = useDemo(viewer)
  const now = useNow()
  const geo = useGeolocation()
  const alerts = useAlerts()
  const me = state.volunteers.find((v) => v.id === id)
  const pickup = state.pickups.find((p) => p.id === me?.pickupId)
  const [selected, setSelected] = useState<string | null>(null)

  const rows: Row[] = state.rescues.map((r) => ({ r, st: rescueStatus(r, state, now) }))
  const mine = rows.find((x) => x.r.claimedBy === id && x.st.state === 'claimed')
  // Least time left first.
  const open = rows.filter((x) => isOpen(x.st)).sort((a, b) => minutesLeft(a.r, now) - minutesLeft(b.r, now))
  const done = rows.filter((x) => x.st.state === 'closed' || (x.st.state === 'claimed' && x.r.claimedBy !== id))
  const alertingMe = open.filter((x) => x.st.alerted.some((v) => v.id === id))
  const focus = rows.find((x) => x.r.id === selected) ?? mine ?? alertingMe[0] ?? open[0]

  // The phone's GPS replaces the demo position, so "nearest volunteer" is real.
  useEffect(() => {
    if (geo.fix) api.updatePosition(id, geo.fix)
  }, [geo.fix, id])

  // Ring once for each rescue that starts alerting this volunteer.
  const alertKey = alertingMe.map((x) => x.r.id).join(',')
  const rang = useRef<Set<string>>(new Set())
  useEffect(() => {
    const ids = alertKey ? alertKey.split(',') : []
    const fresh = ids.filter((x) => !rang.current.has(x))
    rang.current = new Set(ids)
    if (fresh.length) {
      const r = state.rescues.find((x) => x.id === fresh[0])
      alerts.ring(t('notifTitle'), r ? `${placeLabel(r, lang)} ${t('nearArea')}` : t('alertingYou'))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alertKey])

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

  const goOnDuty = async () => {
    const next = !me.onDuty
    await api.setDuty(id, next)
    if (next) {
      alerts.enable()
      geo.start()
    }
  }
  const turnOnAlerts = () => {
    alerts.enable()
    geo.start()
  }

  const mapRescues: MapRescue[] = rows.map(({ r, st }) => ({
    id: r.id,
    urgency: r.urgency,
    area: r.area,
    exact: r.exact,
    accuracyM: r.accuracyM,
    state: st.state,
    mine: r.claimedBy === id,
    unseen: isOpen(st) && !r.seenBy.includes(id),
  }))
  const myShelter = mine && state.shelters.find((s) => s.id === mine.r.shelterId)
  const route = mine?.r.exact ? [me.at, mine.r.exact, ...(myShelter ? [myShelter.at] : [])] : undefined

  return (
    <div className="screen volunteer">
      {/* On this phone the frost follows the rescue in front of the volunteer. */}
      <Kohra level={focus && focus.st.state !== 'closed' ? coldness(focus.r, now) : 0} />
      <TopBar>
        <button className="who-chip" onClick={onSwitch} title={t('switchVolunteer')}>
          {pick(me.name)}
          <span className="who-switch">{t('switchVolunteer')}</span>
        </button>
      </TopBar>
      <div className="duty">
        <button className={`duty-toggle${me.onDuty ? ' on' : ''}`} onClick={goOnDuty} aria-pressed={me.onDuty}>
          <i aria-hidden="true" />
          {me.onDuty ? t('onDuty') : t('offDuty')}
        </button>
        <span className="duty-pos">
          {me.atSource === 'gps' ? (
            <>
              {t('gpsTag')} <span className="num">±{me.accuracyM} {t('metres')}</span>
            </>
          ) : (
            t('posDemo')
          )}
        </span>
        {me.onDuty && !alerts.enabled ? (
          <button className="linkbtn duty-alerts" onClick={turnOnAlerts}>
            {t('alertsEnable')}
          </button>
        ) : (
          <span className="duty-pos">{me.onDuty ? t('alertsOn') : t('dutyHintOff')}</span>
        )}
      </div>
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
        {focus ? <RescueCard key={focus.r.id} row={focus} me={me} state={state} now={now} /> : <div className="empty-state">
            <p>{t('allQuiet')}</p>
            <Skyline className="sky-quiet" />
          </div>}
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
  const current = activeClaim(me.id, state)
  const busy = !!current && current.id !== r.id
  const noStock = (pickup?.stock ?? 0) <= 0
  const alertingMe = st.alerted.some((v) => v.id === me.id)
  const ago = useAgo()

  async function run(fn: () => Promise<unknown>) {
    setPending(true)
    setMsg(null)
    await fn()
    setPending(false)
  }
  const claim = () =>
    run(async () => {
      const res = await api.claim(r.id, me.id)
      if (res.ok) return
      if (res.reason === 'taken') {
        const by = state.volunteers.find((v) => v.id === res.by)
        setMsg(`${t('takenBy')} ${by ? pick(by.name) : ''}`)
      } else setMsg(t(res.reason === 'no-stock' ? 'noStock' : res.reason === 'busy' ? 'busy' : 'goneNow'))
    })

  const right = st.state === 'waiting' ? `${t('nextIn')} ${fmtClock(st.msLeft)}` : r.id
  return (
    <article className={`paper rescue-card${st.state === 'closed' ? ' is-closed' : ''}`} aria-labelledby={`h-${r.id}`}>
      <StateBand state={st.state} right={right} />
      {st.state === 'claimed' && st.overdue && <div className="band band-overdue">{t('overdue')}</div>}
      {alertingMe && (
        <div className="alert-strip" role="status">
          {t('alertingYou')}
          {st.alerted.length > 1 && (
            <span>
              {' · '}
              {t('alsoAlerted')}: {st.alerted.filter((v) => v.id !== me.id).map((v) => pick(v.name)).join(', ')}
            </span>
          )}
        </div>
      )}
      <div className="paper-body">
        {isMine && st.state === 'claimed' && <span className="stamp" aria-hidden="true">{t('stamped')}</span>}
        <h2 id={`h-${r.id}`} className="paper-title">
          {isMine || !lm ? rescueHeadline(r, lang) : r.nearKm > 1 ? `${placeLabel(r, lang)} ${t('nearArea')} (${r.nearKm.toFixed(1)} ${t('km')})` : `${placeLabel(r, lang)} ${t('nearArea')}`}
        </h2>
        <div className="tags">
          {r.medical && <span className="tag tag-medical">{t('medicalTag')}</span>}
          <Urgency level={r.urgency} />
          {r.noBlanket && <span className="tag">{t('noBlanket')}</span>}
          {r.food && !r.food.givenAt && <span className="tag tag-food">{t('foodNeedTag')}</span>}
          {r.photoAt && !r.photoGone && <span className="tag tag-photo">{t('photoTag')}</span>}
          {r.reports > 1 && (
            <span className="tag">
              <span className="num">{r.reports}</span> {t('reportsN')}
            </span>
          )}
          <span className="tag num">{r.tempC}°C</span>
          <span className="tag">{ago(now - r.createdAt)}</span>
          {isMine && r.exact && (
            <span className="tag tag-gps">
              {r.source === 'gps' ? <>{t('gpsTag')} <span className="num">±{r.accuracyM ?? '?'} {t('metres')}</span></> : t('landmarkTag')}
            </span>
          )}
        </div>
        {st.state !== 'closed' && <RiskMeter r={r} now={now} />}
        <p className="paper-meta num">
          {km.toFixed(1)} {t('km')} · ~{walkMinutes(km)} {t('min')}
        </p>

        {isMine && r.transcript && (
          <blockquote className="heard">
            <span>{t('heard')}</span>“{r.transcript}”
          </blockquote>
        )}
        <RescuePhoto r={r} viewer={{ kind: 'volunteer', id: me.id }} />
        {!isMine && isOpen(st) && <p className="paper-note">{t('exactAfterClaim')}</p>}
        {!isMine && st.state === 'claimed' && claimer && <p className="paper-note">{pick(claimer.name)} {t('ev_claimed')}</p>}
        {st.state === 'closed' && r.outcome && (
          <p className="paper-outcome">
            <PixelIcon name="check" size={14} /> {t(`out_${r.outcome}`)}
          </p>
        )}

        {r.medical && st.state !== 'closed' && (isMine || isOpen(st)) && (
          <a className="btn btn-112" href="tel:112">
            {t('call112')}
            <span className="btn-sub">{t('call112Sub')}</span>
          </a>
        )}

        {isOpen(st) && (
          <>
            <button className="btn btn-claim" onClick={claim} disabled={pending || noStock || busy} aria-busy={pending}>
              {pending ? t('claiming') : t('claim')}
              {!pending && <span className="btn-sub">{t('claimSub')}</span>}
            </button>
            {busy && <p className="paper-note">{t('busy')}</p>}
            {noStock && !busy && <p className="paper-error">{t('noStock')}</p>}
          </>
        )}

        {isMine && st.state === 'claimed' && (
          <>
            {st.overdue && <p className="paper-error">{t('overdueHint')}</p>}
            <p className="paper-note">{t('takeBlanket')}</p>
            {r.exact && <NavButton to={r.exact} from={me.at} label={t('navToPerson')} />}
            {shelter && (
              <div className="shelter-line">
                <PixelIcon name="house" size={14} />
                <span>
                  {t('shelterFor')}: <b>{pick(shelter.name)}</b> · <span className="num">{shelter.free}</span> {t('bedsFree')} <span className="sim-tag">{t('simulated')}</span>
                </span>
              </div>
            )}
            {shelter && <NavButton to={shelter.at} from={r.exact ?? me.at} label={t('navToShelter')} variant="ghost" />}

            <fieldset className="outcomes" disabled={pending}>
              <legend>{t('howEnded')}</legend>
              {OUTCOMES.map((o) => (
                <button
                  key={o}
                  className={`btn outcome outcome-${o}`}
                  onClick={(e) => {
                    if (o === 'blanket' || o === 'shelter') thaw(e.clientX, e.clientY)
                    run(() => api.close(r.id, me.id, o))
                  }}
                >
                  {t(`out_${o}`)}
                </button>
              ))}
            </fieldset>

            <button className="linkbtn linkbtn-ink" onClick={() => run(() => api.release(r.id, me.id))} disabled={pending}>
              {t('release')}
            </button>
            <p className="paper-note small">{t('releaseHint')}</p>
          </>
        )}
        <FoodPanel r={r} actor={{ kind: 'volunteer', id: me.id }} state={state} from={me.at} />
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
          const unseen = isOpen(st) && !r.seenBy.includes(me.id)
          return (
            <li key={r.id}>
              <button className={`rrow rrow-${st.state}${unseen ? ' unseen' : ''}`} onClick={() => onPick(r.id)}>
                <span className={`rrow-dot dot-${st.state}`} aria-hidden="true" />
                <span className="rrow-place">
                  {r.claimedBy === me.id ? rescueHeadline(r, lang) : placeLabel(r, lang)}
                  {r.food && !r.food.givenAt && !r.closedAt && <span className="tag tag-food rrow-food">{t('foodNeedTag')}</span>}
                </span>
                <span className="rrow-state">{st.state === 'closed' && r.outcome ? t(`out_${r.outcome}`) : t(`st_${st.state}`)}</span>
                <span className="rrow-km num">{distanceKm(me.at, r.exact ?? r.area).toFixed(1)} {t('km')}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
