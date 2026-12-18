import { useState, useSyncExternalStore } from 'react'
import { api, controlPin } from '../api'
import { CLAIM_TIMEOUT_STEPS, ineligibleReason, rescueStatus, type Status } from '../api/escalation'
import { DEMO_STEP_MS } from '../api/seed'
import type { DemoState, Outcome, Rescue } from '../api/types'
import { GeoMap, type MapRescue } from '../components/LazyGeoMap'
import { Skyline } from '../components/Winter'
import { FoodPanel, RescuePhoto } from '../components/Care'
import { Kohra, coldness, thaw } from '../components/Kohra'
import { PixelIcon, RiskBreakdown, RiskMeter, SimNote, StateBand, TopBar, Urgency, fmtClock, googleViewUrl, rescueHeadline } from '../components/ui'
import { useDemo, useNow } from '../lib/hooks'
import { minutesLeft } from '../api/risk'
import { useLang, type StringKey } from '../lib/i18n'

const VIEWER = { kind: 'control' } as const
const REAL_STEP_MS = 15 * 60_000

type Ev = { at: number; text: string; kind: 'created' | 'alert' | 'timeout' | 'claimed' | 'closed' | 'escalated' | 'report' | 'released' | 'overdue' | 'photo' | 'food' }
const OUTCOMES: Outcome[] = ['blanket', 'shelter', 'medical', 'not-found', 'declined']

/** Alert waves are derived from timestamps; claims, releases, merges and closes come from the log. */
function events(r: Rescue, st: Status, state: DemoState, pick: (b: { hi: string; en: string }) => string, tt: (k: StringKey) => string, now: number): Ev[] {
  const name = (id?: string) => (id === 'control' ? tt('by_control') : id === 'reporter' ? tt('by_reporter') : id === 'words' ? tt('by_words') : pick(state.volunteers.find((v) => v.id === id)?.name ?? { hi: '?', en: '?' }))
  const out: Ev[] = [{ at: r.createdAt, kind: 'created', text: tt('ev_created') }]
  for (const e of r.log) {
    if (e.kind === 'report') out.push({ at: e.at, kind: 'report', text: tt('ev_report') })
    if (e.kind === 'claimed') out.push({ at: e.at, kind: 'claimed', text: `${name(e.by)} ${tt('ev_claimed')}` })
    if (e.kind === 'assigned') out.push({ at: e.at, kind: 'claimed', text: `${name(e.by)} ${tt('ev_assigned')}` })
    if (e.kind === 'released') out.push({ at: e.at, kind: 'released', text: e.by === 'control' ? tt('ev_releasedCtl') : `${name(e.by)} ${tt('ev_released')}` })
    if (e.kind === 'photo') out.push({ at: e.at, kind: 'photo', text: tt('ev_photo') })
    if (e.kind === 'food-asked') out.push({ at: e.at, kind: 'food', text: `${tt('ev_foodAsked')} (${name(e.by)})` })
    if (e.kind === 'food-offered') out.push({ at: e.at, kind: 'food', text: `${name(e.by)} ${tt('ev_foodOffered')}` })
    if (e.kind === 'food-given') out.push({ at: e.at, kind: 'food', text: `${tt('ev_foodGiven')} (${name(e.by)})` })
    if (e.kind === 'closed') out.push({ at: e.at, kind: 'closed', text: `${tt('ev_closed')}: ${e.outcome ? tt(`out_${e.outcome}`) : ''} (${name(e.by)})` })
  }
  // The current round of alerts, from the last (re)start until a claim or the end of the waves.
  if (st.state === 'waiting' || st.state === 'escalated') {
    st.waves.forEach((wave, i) => {
      const at = r.escalateFrom + i * st.step
      if (at > now) return
      if (i > 0) out.push({ at, kind: 'timeout', text: `${st.waves[i - 1].map((v) => pick(v.name)).join(', ')}: ${tt('ev_timeout')}` })
      out.push({ at, kind: 'alert', text: `${wave.map((v) => pick(v.name)).join(', ')} ${tt('ev_alert')}` })
    })
    if (st.state === 'escalated') out.push({ at: r.escalateFrom + st.waves.length * st.step, kind: 'escalated', text: tt('ev_escalated') })
  }
  if (st.overdue && r.claimedAt) out.push({ at: r.claimedAt + state.stepMs * CLAIM_TIMEOUT_STEPS, kind: 'overdue', text: tt('ev_overdue') })
  return out.sort((a, b) => a.at - b.at)
}

const clock = (ms: number) => new Date(ms).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })

/** Asked for only when the server has a coordinator PIN set and this device has not given it. */
function PinGate({ tried }: { tried: boolean }) {
  const { t } = useLang()
  const [pin, setPin] = useState('')
  return (
    <div className="screen control">
      <TopBar title={t('controlTitle').toUpperCase()} />
      <form
        className="paper pin-gate"
        onSubmit={(e) => {
          e.preventDefault()
          if (pin.trim()) controlPin?.set(pin.trim())
        }}
      >
        <div className="paper-body">
          <h1 className="paper-title">{t('pinTitle')}</h1>
          <p className="paper-note">{t('pinBody')}</p>
          {tried && <p className="paper-error" role="alert">{t('pinWrong')}</p>}
          <input className="pin-input num" type="password" inputMode="numeric" autoComplete="current-password" aria-label={t('pinTitle')} value={pin} onChange={(e) => setPin(e.target.value)} autoFocus />
          <button className="btn btn-claim" type="submit">{t('pinGo')}</button>
        </div>
      </form>
    </div>
  )
}

export function Control() {
  const state = useDemo(VIEWER)
  // Its own subscription: a refused read changes no data, so useDemo would not re-render.
  const pin = useSyncExternalStore(api.subscribe, () => controlPin?.state() ?? 'ok')
  if (pin !== 'ok') return <PinGate tried={pin === 'wrong'} />
  return <ControlRoom state={state} />
}

function ControlRoom({ state }: { state: DemoState }) {
  const { lang, t, pick } = useLang()
  const now = useNow()
  const [selected, setSelected] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)

  const rows = state.rescues.map((r) => ({ r, st: rescueStatus(r, state, now) }))
  const order = { escalated: 0, waiting: 1, claimed: 2, closed: 3 } as const
  // Anything needing the coordinator first: escalated, overdue, then the rest.
  const rank = (x: (typeof rows)[number]) => (x.st.overdue ? 0 : order[x.st.state])
  rows.sort((a, b) => rank(a) - rank(b) || (a.st.state === 'closed' ? b.r.createdAt - a.r.createdAt : minutesLeft(a.r, now) - minutesLeft(b.r, now)))
  const focus = rows.find((x) => x.r.id === selected) ?? rows[0]

  const mapRescues: MapRescue[] = rows.map(({ r, st }) => ({ id: r.id, urgency: r.urgency, area: r.area, exact: r.exact, accuracyM: r.accuracyM, state: st.state, mine: false, unseen: st.state === 'waiting' && r.seenBy.length === 0 }))
  const base = `${location.origin}${location.pathname}`
  // The frost follows whichever open rescue is closest to its danger time.
  const frost = Math.max(0, ...rows.filter((x) => x.st.state !== 'closed').map((x) => coldness(x.r, now)))

  return (
    <div className="screen control">
      <TopBar title={t('controlTitle').toUpperCase()} />
      <div className="ctl-grid">
        <section className="ctl-map">
          {/* Frost lives on the map only, so it never sits on the text people act on. */}
          <Kohra level={frost} depth={0.16} contained className="kohra-map" />
          <GeoMap tall rescues={mapRescues} shelters={state.shelters} pickups={state.pickups} selectedId={focus?.r.id} onSelect={setSelected} label={t('openRescues')} />
        </section>

        <section className="ctl-list" aria-label={t('openRescues')}>
          <table className="ctl-table">
            <thead>
              <tr>
                <th scope="col">ID</th>
                <th scope="col">{t('openRescues')}</th>
                <th scope="col">{pick({ hi: 'ज़रूरत', en: 'Urgency' })}</th>
                <th scope="col">{pick({ hi: 'स्थिति', en: 'Status' })}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ r, st }) => (
                <tr key={r.id} className={`${focus?.r.id === r.id ? 'sel' : ''} row-${st.state}`} onClick={() => setSelected(r.id)}>
                  <td className="num">
                    <button className="rowbtn" onClick={() => setSelected(r.id)} aria-pressed={focus?.r.id === r.id}>{r.id}</button>
                  </td>
                  <td className={st.state === 'closed' ? 'struck' : ''}>
                    {r.medical && <span className="tag tag-medical">{t('medicalTag')}</span>} {rescueHeadline(r, lang)}
                    {r.reports > 1 && <span className="pill-sub">{r.reports} {t('reportsN')}</span>}
                  </td>
                  <td>
                    <Urgency level={r.urgency} />
                    {st.state !== 'closed' && <RiskMeter r={r} now={now} compact />}
                  </td>
                  <td>
                    <span className={`pill pill-${st.overdue ? 'escalated' : st.state}`}>{st.overdue ? t('overdue') : t(`st_${st.state}`)}</span>
                    {st.state === 'waiting' && st.alerted.length > 0 && (
                      <span className="pill-sub num">{st.alerted.map((v) => pick(v.name)).join(', ')} · {fmtClock(st.msLeft)}</span>
                    )}
                    {st.state === 'closed' && r.outcome && <span className="pill-sub">{t(`out_${r.outcome}`)}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {focus && (
            <article className="paper ctl-detail">
              <StateBand state={focus.st.state} right={focus.r.id} />
              <div className="paper-body">
                <h2 className="paper-title">{rescueHeadline(focus.r, lang)}</h2>
                {focus.st.state !== 'closed' && <RiskMeter r={focus.r} now={now} />}
                <RiskBreakdown r={focus.r} />
                <blockquote className="heard"><span>{t('heard')}</span>“{focus.r.transcript}”</blockquote>
                {focus.r.exact && (
                  <p className="geo-line">
                    <span className="num">{focus.r.exact.lat.toFixed(5)}, {focus.r.exact.lng.toFixed(5)}</span>
                    <span className="tag tag-gps">
                      {focus.r.source === 'gps' ? <>{t('gpsTag')} <span className="num">±{focus.r.accuracyM ?? '?'} {t('metres')}</span></> : t('landmarkTag')}
                    </span>
                    <a href={`https://www.openstreetmap.org/?mlat=${focus.r.exact.lat}&mlon=${focus.r.exact.lng}#map=18/${focus.r.exact.lat}/${focus.r.exact.lng}`} target="_blank" rel="noreferrer">OpenStreetMap</a>
                    <a href={googleViewUrl(focus.r.exact)} target="_blank" rel="noreferrer">Google Maps</a>
                  </p>
                )}
                <RescuePhoto r={focus.r} viewer={VIEWER} state={state} />
                <FoodPanel r={focus.r} actor={{ kind: 'control' }} state={state} />
                <h3 className="sub-title">{t('timeline')}</h3>
                <ol className="timeline">
                  {events(focus.r, focus.st, state, pick, t, now).map((e, i) => (
                    <li key={i} className={`ev ev-${e.kind}`}>
                      <span className="ev-time num">{clock(e.at)}</span>
                      <span className="ev-text">{e.text}</span>
                    </li>
                  ))}
                </ol>
                {focus.st.state !== 'closed' && <Actions r={focus.r} st={focus.st} state={state} />}
              </div>
            </article>
          )}
        </section>

        <aside className="ctl-side">
          <section>
            <h3 className="sub-title">{t('stockTitle')} <span className="sim-tag">{t('simulated')}</span></h3>
            <ul className="mini-list">
              {state.pickups.map((p) => (
                <li key={p.id}>
                  <PixelIcon name="bundle" size={14} />
                  <span>{pick(p.name)}</span>
                  <span className="mini-cells" aria-hidden="true">
                    {Array.from({ length: p.capacity }, (_, i) => <i key={i} className={i < p.stock ? 'full' : 'empty'} />)}
                  </span>
                  <b className="num">{p.stock}/{p.capacity}</b>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h3 className="sub-title">{t('sheltersTitle')} <span className="sim-tag">{t('simulated')}</span></h3>
            <ul className="mini-list">
              {state.shelters.map((s) => (
                <li key={s.id}>
                  <PixelIcon name="house" size={14} />
                  <span>{pick(s.name)}</span>
                  <b className="num">{s.free} {t('bedsFree')}</b>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h3 className="sub-title">{t('openScreens')}</h3>
            <ul className="link-list">
              <li><a href={`${base}#/`} target="_blank" rel="noreferrer">{t('reporterScreen')}</a></li>
              {state.volunteers.map((v) => (
                <li key={v.id}><a href={`${base}#/volunteer?v=${v.id}`} target="_blank" rel="noreferrer">{t('volunteerScreen')}: {pick(v.name)}</a></li>
              ))}
            </ul>
          </section>

          <section className="demo-box">
            <h3 className="sub-title">{t('demoControls')}</h3>
            <label className="field">
              <span>{t('stepLabel')}</span>
              <select value={state.stepMs} onChange={(e) => api.setStep(Number(e.target.value))}>
                <option value={DEMO_STEP_MS}>{t('step30')}</option>
                <option value={REAL_STEP_MS}>{t('step15m')}</option>
              </select>
            </label>
            <label className="check">
              <input type="checkbox" checked={!!state.coldNight} onChange={(e) => api.setColdNight(e.target.checked)} />
              <span>{t('coldNightLabel')}</span>
            </label>
            <div className="danger-zone">
              {confirming ? (
                <div className="confirm" role="alertdialog" aria-label={t('reset')}>
                  <p>{t('resetConfirm')}</p>
                  <div className="btn-row">
                    <button className="btn btn-danger" onClick={async () => { await api.reset(); setSelected(null); setConfirming(false) }}>{t('resetYes')}</button>
                    <button className="btn btn-ghost" onClick={() => setConfirming(false)}>{t('cancel')}</button>
                  </div>
                </div>
              ) : (
                <button className="btn btn-outline-danger" onClick={() => setConfirming(true)}>{t('reset')}</button>
              )}
            </div>
          </section>
          <p className="kohra-note">{t('kohraNote')}</p>
          <Skyline className="sky-side" />
          <SimNote />
        </aside>
      </div>
    </div>
  )
}

/** What the coordinator can do: hand an open rescue to a volunteer, pull back a stuck claim, or record how it ended. */
function Actions({ r, st, state }: { r: Rescue; st: Status; state: DemoState }) {
  const { t, pick } = useLang()
  const [who, setWho] = useState('')
  const [outcome, setOutcome] = useState<Outcome>('blanket')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    setMsg(null)
    await fn()
    setBusy(false)
  }
  const options = state.volunteers.map((v) => ({ v, why: ineligibleReason(v, r, state) }))
  const firstFree = options.find((o) => o.why === null)?.v.id ?? ''
  const pickWho = who || firstFree

  return (
    <section className="actions" aria-label={t('actions')}>
      <h3 className="sub-title">{t('actions')}</h3>
      {!r.claimedBy ? (
        <div className="action-row">
          <label className="field">
            <span>{t('assignTo')}</span>
            <select value={pickWho} onChange={(e) => setWho(e.target.value)} disabled={busy}>
              {options.map(({ v, why }) => (
                <option key={v.id} value={v.id} disabled={why === 'no-stock' || why === 'busy'}>
                  {pick(v.name)}
                  {why ? ` (${t(`why_${why}`)})` : ''}
                </option>
              ))}
            </select>
          </label>
          <button
            className="btn btn-done"
            disabled={busy || !pickWho}
            onClick={() =>
              run(async () => {
                const res = await api.claim(r.id, pickWho, 'control')
                if (!res.ok) setMsg(t(res.reason === 'no-stock' ? 'noStock' : res.reason === 'busy' ? 'busy' : 'goneNow'))
              })
            }
          >
            {t('assign')}
          </button>
        </div>
      ) : (
        <button className="btn btn-ghost" disabled={busy} onClick={() => run(() => api.release(r.id, 'control'))}>
          {t('releaseCtl')}
          {st.overdue ? ` · ${t('overdue')}` : ''}
        </button>
      )}
      <div className="action-row">
        <label className="field">
          <span>{t('closeAs')}</span>
          <select value={outcome} onChange={(e) => setOutcome(e.target.value as Outcome)} disabled={busy}>
            {OUTCOMES.map((o) => (
              <option key={o} value={o}>
                {t(`out_${o}`)}
              </option>
            ))}
          </select>
        </label>
        <button
          className="btn btn-ghost"
          disabled={busy}
          onClick={(e) => {
            if (outcome === 'blanket' || outcome === 'shelter') thaw(e.clientX, e.clientY)
            run(() => api.close(r.id, 'control', outcome))
          }}
        >
          {t('closeBtn')}
        </button>
      </div>
      {msg && <p className="paper-error" role="alert">{msg}</p>}
    </section>
  )
}
