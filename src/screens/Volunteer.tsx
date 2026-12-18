import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../api'
import { canSeePhoto } from '../api/core'
import { describe } from '../api/agent'
import { activeClaim, distanceKm, rescueStatus, walkMinutes, type Status } from '../api/escalation'
import type { DemoState, Outcome, Rescue, Volunteer as V } from '../api/types'
import { GeoMap, type MapRescue } from '../components/LazyGeoMap'
import { Skyline } from '../components/Winter'
import { FoodPanel, RescuePhoto } from '../components/Care'
import { Kohra, coldness, thaw } from '../components/Kohra'
import { NavButton, PixelIcon, RiskMeter, SimNote, StateBand, StockStrip, TopBar, Urgency, fmtClock, placeLabel, rescueHeadline, useAgo } from '../components/ui'
import { preloadSpeech, primeVoice, speak, stopVoice, useAlerts, useDemo, useGeolocation, useNow } from '../lib/hooks'
import { minutesLeft } from '../api/risk'
import { useLang } from '../lib/i18n'

const VOL_KEY = 'sardi-sahayak:volunteer'
const PICK_VIEWER = { kind: 'reporter' } as const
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
  // The list of names is public; the control-room view needs the PIN, so it would come back empty.
  const state = useDemo(PICK_VIEWER)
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
      // Then Sahayak reads out the details, if this phone may play sound yet.
      const row = r && rows.find((x) => x.r.id === r.id)
      if (row && me) {
        const photo = !!r.photoAt && canSeePhoto(r, viewer, state)
        setTimeout(() => speak(spoken(r, row.st, me, lang, distanceKm(me.at, r.exact ?? r.area), photo), lang, undefined, true), 1500)
      }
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

  // After "I'll go", once the full details (exact spot, the reporter's words) arrive, read them out.
  const claimedHere = useRef<string | null>(null)
  const mineKey = mine && mine.r.exact ? mine.r.id : ''
  useEffect(() => {
    if (!mine || !me || claimedHere.current !== mine.r.id) return
    claimedHere.current = null
    speak(spoken(mine.r, mine.st, me, lang, distanceKm(me.at, mine.r.exact ?? mine.r.area), !!mine.r.photoAt), lang)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mineKey])
  useEffect(() => () => stopVoice(), [])

  // Opening a card counts as seeing it; the lamp stops pulsing on this phone.
  useEffect(() => {
    if (focus && !focus.r.seenBy.includes(id)) api.markSeen(focus.r.id, id)
  }, [focus, id])

  if (!me || !pickup) return null

  const goOnDuty = async () => {
    primeVoice()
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
      <main className="vol-main">
        {focus ? (
          <RescueCard key={focus.r.id} row={focus} me={me} state={state} now={now} onClaimed={(rid) => (claimedHere.current = rid)} />
        ) : (
          <div className="empty-state">
            <p>{t('allQuiet')}</p>
            <Skyline className="sky-quiet" />
          </div>
        )}
      </main>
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
      <main className="vol-main vol-rest">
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

/** What Sahayak says about a rescue to a volunteer: who, what they need, how far, what to do. */
function spoken(r: Rescue, st: Status, me: V, lang: 'hi' | 'en', km: number, photo: boolean): string {
  const place = placeLabel(r, lang)
  const mine = r.claimedBy === me.id && st.state === 'claimed'
  const min = walkMinutes(km)
  const d = km.toFixed(1)
  if (lang === 'hi') {
    const parts = [
      mine ? `यह मदद अब आपकी है: ${place} के पास, ${describe(r, 'hi')}।` : `नई मदद: ${place} के पास, ${describe(r, 'hi')}।`,
      r.medical ? 'हालत गंभीर लग रही है, ज़रूरत हो तो 112 पर कॉल कीजिए।' : '',
      r.noBlanket ? 'उनके पास कंबल नहीं है।' : '',
      r.food && !r.food.givenAt ? 'उन्हें खाना भी चाहिए।' : '',
      mine && r.transcript ? `रिपोर्ट करने वाले ने कहा: ${r.transcript}।` : '',
      photo ? 'फ़ोटो देखकर उन्हें पहचानिए।' : '',
      `आपसे ${d} किलोमीटर दूर, लगभग ${min} मिनट पैदल।`,
      mine ? 'कंबल लेकर जाइए। "रास्ता" बटन से नक्शा खुलेगा, और पहुँचकर बताइए कि मदद कैसे पूरी हुई।' : 'जा सकें, तो "मदद करने निकलें" दबाइए।',
    ]
    return parts.filter(Boolean).join(' ')
  }
  const parts = [
    mine ? `This rescue is yours: ${describe(r, 'en')} near ${place}.` : `New rescue: ${describe(r, 'en')} near ${place}.`,
    r.medical ? 'It looks serious; call 112 if needed.' : '',
    r.noBlanket ? 'They have no blanket.' : '',
    r.food && !r.food.givenAt ? 'They need food too.' : '',
    mine && r.transcript ? `The reporter said: ${r.transcript}.` : '',
    photo ? 'Use the photo to recognise them.' : '',
    `${d} kilometres from you, about ${min} minutes on foot.`,
    mine ? 'Take a blanket. The route button opens the map; when you are done, tap how it ended.' : "If you can go, tap \"I'll go\".",
  ]
  return parts.filter(Boolean).join(' ')
}

/** Where this rescue is for this volunteer: 1 alert, 2 on the way, 3 done. */
function VSteps({ at }: { at: 0 | 1 | 2 }) {
  const { t } = useLang()
  return (
    <ol className="vsteps" aria-label={`${at + 1}/3`}>
      {[t('vstep1'), t('vstep2'), t('vstep3')].map((l, i) => (
        <li key={l} className={i < at ? 'done' : i === at ? 'now' : ''} aria-current={i === at ? 'step' : undefined}>
          <span className="vsteps-n num">{i < at ? '✓' : i + 1}</span>
          {l}
        </li>
      ))}
    </ol>
  )
}

function RescueCard({ row, me, state, now, onClaimed }: { row: Row; me: V; state: DemoState; now: number; onClaimed: (id: string) => void }) {
  const { lang, t, pick } = useLang()
  const { r, st } = row
  const [pending, setPending] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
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
  const photo = !!r.photoAt && !r.photoGone && canSeePhoto(r, { kind: 'volunteer', id: me.id }, state)
  const step: 0 | 1 | 2 | null = isOpen(st) ? 0 : isMine && st.state === 'claimed' ? 1 : st.state === 'closed' && isMine ? 2 : null

  async function run(fn: () => Promise<unknown>) {
    setPending(true)
    setMsg(null)
    await fn()
    setPending(false)
  }
  const claim = () =>
    run(async () => {
      primeVoice()
      const res = await api.claim(r.id, me.id)
      if (res.ok) return onClaimed(r.id)
      if (res.reason === 'taken') {
        const by = state.volunteers.find((v) => v.id === res.by)
        setMsg(`${t('takenBy')} ${by ? pick(by.name) : ''}`)
      } else setMsg(t(res.reason === 'no-stock' ? 'noStock' : res.reason === 'busy' ? 'busy' : 'goneNow'))
    })
  const line = spoken(r, st, me, lang, km, photo)
  const listen = () => {
    primeVoice()
    speak(line, lang)
  }
  // Ready before the tap, so "Listen" answers at once.
  useEffect(() => {
    if (st.state !== 'closed') preloadSpeech(line, lang)
  }, [line, lang, st.state])

  const right = st.state === 'waiting' ? `${t('nextIn')} ${fmtClock(st.msLeft)}` : r.id
  return (
    <article className={`paper rescue-card${st.state === 'closed' ? ' is-closed' : ''}`} aria-labelledby={`h-${r.id}`}>
      <StateBand state={st.state} right={right} />
      {st.state === 'claimed' && st.overdue && <div className="band band-overdue">{t('overdue')}</div>}
      {alertingMe && <div className="alert-strip" role="status">{t('alertingYou')}</div>}
      {step !== null && <VSteps at={step} />}
      {st.state !== 'closed' && <RescuePhoto r={r} viewer={{ kind: 'volunteer', id: me.id }} state={state} hero />}
      <div className="paper-body">
        {isMine && st.state === 'claimed' && <span className="stamp" aria-hidden="true">{t('stamped')}</span>}
        <div className="card-head">
          <h2 id={`h-${r.id}`} className="paper-title">
            {rescueHeadline(r, lang)}
          </h2>
          {st.state !== 'closed' && (
            <button type="button" className="listen" onClick={listen}>
              <PixelIcon name="speaker" size={14} /> {t('listen')}
            </button>
          )}
        </div>
        <ul className="facts">
          {r.medical && <li className="fact-medical">{t('factMedical')}</li>}
          {r.noBlanket && (
            <li>
              <PixelIcon name="bundle" size={14} /> {t('factNoBlanket')}
            </li>
          )}
          {r.food && !r.food.givenAt && (
            <li>
              <PixelIcon name="bowl" size={14} /> {t('factFood')}
            </li>
          )}
          <li>
            <PixelIcon name="pin" size={14} />
            <span className="num">
              {km.toFixed(1)} {t('km')} · ~{walkMinutes(km)} {t('min')} {t('factWalk')}
            </span>
          </li>
          <li className="fact-quiet">
            <Urgency level={r.urgency} />
            <span className="num">
              {r.tempC}°C · {ago(now - r.createdAt)}
              {r.reports > 1 && ` · ${r.reports} ${t('reportsN')}`}
            </span>
          </li>
        </ul>
        {st.state !== 'closed' && <RiskMeter r={r} now={now} />}

        {isMine && r.transcript && (
          <blockquote className="heard">
            <span>{t('heard')}</span>“{r.transcript}”
          </blockquote>
        )}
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
            {!busy && !noStock && <p className="paper-note small">{t('exactAfterClaim')}</p>}
            {busy && <p className="paper-note">{t('busy')}</p>}
            {noStock && !busy && <p className="paper-error">{t('noStock')}</p>}
          </>
        )}

        {isMine && st.state === 'claimed' && (
          <>
            {st.overdue && <p className="paper-error">{t('overdueHint')}</p>}
            {r.exact && <NavButton to={r.exact} from={me.at} label={t('navToPerson')} />}
            <p className="paper-note">{t('takeBlanket')}</p>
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
