import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api } from '../api'
import { rescueStatus } from '../api/escalation'
import type { Bilingual, ReportResult, Shelter } from '../api/types'
import { useDemo, useGeolocation, useNow, useSpeechInput, useWeather, speak } from '../lib/hooks'
import { useLang } from '../lib/i18n'
import { Breath, Skyline } from '../components/Winter'
import { NavButton, PixelIcon, RiskMeter, StateBand, TopBar, fmtClock, rescueHeadline } from '../components/ui'

type Turn = { who: 'you'; text: string } | { who: 'sahayak'; text: Bilingual; medical?: boolean }
const MY_KEY = 'sardi-sahayak:my-report'
const VIEWER = { kind: 'reporter' } as const

export function Reporter() {
  const { lang, t, pick } = useLang()
  const temp = useWeather()
  const mic = useSpeechInput(lang)
  const geo = useGeolocation()
  const [mode, setMode] = useState<'report' | 'bed'>('report')
  const [turns, setTurns] = useState<Turn[]>([])
  const [busy, setBusy] = useState(false)
  const [typingChoice, setTyping] = useState(false)
  const [draft, setDraft] = useState('')
  const [myId, setMyId] = useState<string | null>(() => sessionStorage.getItem(MY_KEY))
  const [shelter, setShelter] = useState<Shelter | null>(null)
  const listEnd = useRef<HTMLDivElement>(null)
  const held = useRef(false)

  useEffect(() => {
    listEnd.current?.scrollIntoView({ block: 'end', behavior: 'smooth' })
  }, [turns, busy, mic.interim])
  // No mic in this browser, or permission refused: the text box is the only way in.
  const forcedTyping = mic.error === 'unsupported' || mic.error === 'denied'
  const typing = typingChoice || forcedTyping

  async function send(text: string) {
    const clean = text.trim()
    if (!clean) return
    setTurns((x) => [...x, { who: 'you', text: clean }])
    setBusy(true)
    if (geo.status === 'idle') geo.start()
    const gps = geo.status === 'denied' || geo.status === 'unavailable' ? null : await geo.current(4000)
    const res: ReportResult = await api.report(clean, { tempC: temp.c, windKmh: temp.windKmh }, mode, gps)
    setBusy(false)
    setTurns((x) => [...x, { who: 'sahayak', text: res.reply, medical: res.medical }])
    speak(res.reply[lang], lang)
    if (res.rescue) {
      sessionStorage.setItem(MY_KEY, res.rescue.id)
      setMyId(res.rescue.id)
      setShelter(null)
    }
    if (res.shelter) setShelter(res.shelter)
  }

  async function begin() {
    if (busy || mic.listening) return
    held.current = true
    if (geo.status === 'idle') geo.start()
    window.speechSynthesis?.cancel()
    mic.start()
  }
  async function end() {
    if (!held.current) return
    held.current = false
    const text = await mic.stop()
    if (text) send(text)
  }
  function onSubmit(e: FormEvent) {
    e.preventDefault()
    send(draft)
    setDraft('')
  }
  function startOver() {
    sessionStorage.removeItem(MY_KEY)
    setMyId(null)
    setShelter(null)
    setTurns([])
  }

  const micLabel = busy ? t('thinking') : mic.listening ? t('listening') : t('holdToSpeak')
  const errorText = mic.error === 'unsupported' ? t('noMic') : mic.error === 'denied' ? t('micDenied') : mic.error === 'nothing' ? t('heardNothing') : null

  return (
    <div className="screen reporter">
      <TopBar />
      <div className="seg" role="tablist" aria-label={t('appName')}>
        {(['report', 'bed'] as const).map((m) => (
          <button key={m} role="tab" aria-selected={mode === m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>
            <PixelIcon name={m === 'report' ? 'lamp' : 'house'} size={14} />
            {t(m === 'report' ? 'modeReport' : 'modeBed')}
          </button>
        ))}
      </div>

      <main className="talk" aria-live="polite">
        {turns.length === 0 && !myId && (
          <div className="talk-empty">
            <p className="talk-prompt">{t(mode === 'report' ? 'promptReport' : 'promptBed')}</p>
            <p className="talk-example">{t(mode === 'report' ? 'exampleReport' : 'exampleBed')}</p>
            <p className="talk-privacy">{t('privacy')}</p>
          </div>
        )}
        {turns.length === 0 && !myId && <Skyline className="sky-talk" />}
        {turns.map((turn, i) =>
          turn.who === 'you' ? (
            <div key={i} className="bubble bubble-you">
              <span className="bubble-who">{t('you')}</span>
              <p>{turn.text}</p>
            </div>
          ) : (
            <div key={i} className="bubble-group">
            <div className="bubble bubble-sahayak">
              <span className="bubble-who">{t('sahayak')}</span>
              <p>{pick(turn.text)}</p>
            </div>
            {turn.medical && (
              <a className="btn btn-112 call-112" href="tel:112">
                {t('call112')}
                <span className="btn-sub">{t('call112Sub')}</span>
              </a>
            )}
            </div>
          ),
        )}
        {mic.listening && mic.interim && (
          <div className="bubble bubble-you bubble-live">
            <span className="bubble-who">{t('you')}</span>
            <p>{mic.interim}</p>
          </div>
        )}
        {busy && <div className="bubble bubble-sahayak bubble-wait" aria-label={t('thinking')}><i /><i /><i /></div>}
        {myId && <MyRescue id={myId} />}
        {shelter && <ShelterCard shelter={shelter} />}
        <div ref={listEnd} />
      </main>

      <footer className="speak">
        {errorText && <p className="speak-error" role="status">{errorText}</p>}
        <button
          type="button"
          className={`loc loc-${geo.status}`}
          onClick={geo.start}
          disabled={geo.status !== 'idle'}
          aria-live="polite"
        >
          <i className="loc-dot" aria-hidden="true" />
          {geo.status === 'idle' && t('locOff')}
          {geo.status === 'asking' && t('locAsking')}
          {geo.status === 'ok' && geo.fix && (
            <>
              {t('locOk')} <span className="num">±{Math.round(geo.fix.accuracyM)} {t('metres')}</span>
            </>
          )}
          {geo.status === 'denied' && t('locDenied')}
          {geo.status === 'unavailable' && t('locUnavailable')}
        </button>
        {typing ? (
          <form className="typebox" onSubmit={onSubmit}>
            <label className="sr-only" htmlFor="report-text">{t('typePlaceholder')}</label>
            <input id="report-text" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t('typePlaceholder')} autoComplete="off" disabled={busy} />
            <button type="submit" className="btn btn-lamp" disabled={busy || !draft.trim()}>{t('send')}</button>
          </form>
        ) : (
          <button
            className={`holdbtn${mic.listening ? ' live' : ''}${busy ? ' busy' : ''}`}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              begin()
            }}
            onPointerUp={end}
            onPointerCancel={end}
            onKeyDown={(e) => {
              if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
                e.preventDefault()
                if (mic.listening) end()
                else begin()
              }
            }}
            onContextMenu={(e) => e.preventDefault()}
            disabled={busy}
            aria-pressed={mic.listening}
          >
            {mic.listening && <Breath />}
            <span className="holdbtn-lamp" aria-hidden="true">
              <PixelIcon name="mic" size={40} />
            </span>
            <span className="holdbtn-label">{micLabel}</span>
          </button>
        )}
        <div className="speak-links">
          {!forcedTyping ? (
            <button className="linkbtn" onClick={() => setTyping((v) => !v)}>
              {typing ? t('holdToSpeak') : t('typeInstead')}
            </button>
          ) : <span />}
          {(myId || turns.length > 0) && (
            <button className="linkbtn" onClick={startOver}>{t('newReport')}</button>
          )}
        </div>
      </footer>
    </div>
  )
}

function MyRescue({ id }: { id: string }) {
  const { lang, t, pick } = useLang()
  const state = useDemo(VIEWER)
  const now = useNow()
  const r = state.rescues.find((x) => x.id === id)
  if (!r) return null
  const st = rescueStatus(r, state, now)
  const claimer = state.volunteers.find((v) => v.id === r.claimedBy)
  const sh = state.shelters.find((s) => s.id === r.shelterId)
  return (
    <section className="paper my-rescue" aria-label={t('yourRescue')}>
      <StateBand state={st.state} right={st.state === 'waiting' ? fmtClock(st.msLeft) : r.id} />
      <div className="paper-body">
        <h2 className="paper-title">{rescueHeadline(r, lang)}</h2>
        <p className="paper-meta">
          {st.state === 'waiting' && st.alerted.length > 0 && `${st.alerted.map((v) => pick(v.name)).join(', ')} · ${t('alerted')}`}
          {st.state === 'claimed' && claimer && `${pick(claimer.name)} ${t('ev_claimed')}`}
          {st.state === 'closed' && r.outcome && `${t(`out_${r.outcome}`)}${r.outcome === 'shelter' && sh ? ` · ${pick(sh.name)}` : ''}`}
          {st.state === 'escalated' && t('ev_escalated')}
        </p>
        {st.state !== 'closed' && <RiskMeter r={r} now={now} />}
      </div>
    </section>
  )
}

function ShelterCard({ shelter }: { shelter: Shelter }) {
  const { t, pick } = useLang()
  const state = useDemo(VIEWER)
  const live = state.shelters.find((s) => s.id === shelter.id) ?? shelter
  return (
    <section className="paper">
      <div className="band band-closed">
        <span>{t('shelterFor')}</span>
        <span className="band-right sim-tag">{t('simulated')}</span>
      </div>
      <div className="paper-body">
        <h2 className="paper-title">{pick(live.name)}</h2>
        <p className="paper-meta">
          <span className="num">{live.free}</span> {t('bedsFree')}
        </p>
        <NavButton to={live.at} label={t('navToBed')} />
      </div>
    </section>
  )
}
