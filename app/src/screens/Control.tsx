import { useState } from 'react'
import { api } from '../api'
import { rescueStatus, type Status } from '../api/escalation'
import { DEMO_STEP_MS } from '../api/seed'
import type { DemoState, Rescue } from '../api/types'
import { GeoMap, type MapRescue } from '../components/GeoMap'
import { PixelIcon, SimNote, StateBand, TopBar, Urgency, fmtClock, googleViewUrl, rescueHeadline } from '../components/ui'
import { useDemo, useNow } from '../lib/hooks'
import { useLang, type StringKey } from '../lib/i18n'

const VIEWER = { kind: 'control' } as const
const REAL_STEP_MS = 15 * 60_000

type Ev = { at: number; text: string; kind: 'created' | 'alert' | 'timeout' | 'claimed' | 'reached' | 'escalated' }

function events(r: Rescue, st: Status, state: DemoState, pick: (b: { hi: string; en: string }) => string, tt: (k: StringKey) => string): Ev[] {
  const out: Ev[] = [{ at: r.createdAt, kind: 'created', text: tt('ev_created') }]
  const end = r.claimedAt ?? Date.now()
  st.order.forEach((v, i) => {
    const at = r.createdAt + i * state.stepMs
    if (at > end) return
    if (i > 0) out.push({ at, kind: 'timeout', text: `${pick(st.order[i - 1].name)}: ${tt('ev_timeout')}` })
    out.push({ at, kind: 'alert', text: `${pick(v.name)} ${tt('ev_alert')}` })
  })
  if (st.state === 'escalated') out.push({ at: r.createdAt + st.order.length * state.stepMs, kind: 'escalated', text: tt('ev_escalated') })
  const claimer = state.volunteers.find((v) => v.id === r.claimedBy)
  if (r.claimedAt && claimer) out.push({ at: r.claimedAt, kind: 'claimed', text: `${pick(claimer.name)} ${tt('ev_claimed')}` })
  const sh = state.shelters.find((s) => s.id === r.shelterId)
  if (r.reachedAt) out.push({ at: r.reachedAt, kind: 'reached', text: `${tt('ev_reached')}${sh ? ` · ${pick(sh.name)}` : ''}` })
  return out
}

const clock = (ms: number) => new Date(ms).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })

export function Control() {
  const { lang, t, pick } = useLang()
  const state = useDemo(VIEWER)
  const now = useNow()
  const [selected, setSelected] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)

  const rows = state.rescues.map((r) => ({ r, st: rescueStatus(r, state, now) }))
  const order = { escalated: 0, waiting: 1, claimed: 2, reached: 3 } as const
  rows.sort((a, b) => order[a.st.state] - order[b.st.state] || b.r.createdAt - a.r.createdAt)
  const focus = rows.find((x) => x.r.id === selected) ?? rows[0]

  const mapRescues: MapRescue[] = rows.map(({ r, st }) => ({ id: r.id, urgency: r.urgency, area: r.area, exact: r.exact, accuracyM: r.accuracyM, state: st.state, mine: false, unseen: st.state === 'waiting' && r.seenBy.length === 0 }))
  const base = `${location.origin}${location.pathname}`

  return (
    <div className="screen control">
      <TopBar title={t('controlTitle').toUpperCase()} />
      <div className="ctl-grid">
        <section className="ctl-map">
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
                  <td className={st.state === 'reached' ? 'struck' : ''}>{rescueHeadline(r, lang)}</td>
                  <td><Urgency level={r.urgency} /></td>
                  <td>
                    <span className={`pill pill-${st.state}`}>{t(`st_${st.state}`)}</span>
                    {st.state === 'waiting' && st.alerted && (
                      <span className="pill-sub num">{pick(st.alerted.name)} · {fmtClock(st.msLeft)}</span>
                    )}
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
                <h3 className="sub-title">{t('timeline')}</h3>
                <ol className="timeline">
                  {events(focus.r, focus.st, state, pick, t).map((e, i) => (
                    <li key={i} className={`ev ev-${e.kind}`}>
                      <span className="ev-time num">{clock(e.at)}</span>
                      <span className="ev-text">{e.text}</span>
                    </li>
                  ))}
                </ol>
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
          <SimNote />
        </aside>
      </div>
    </div>
  )
}
