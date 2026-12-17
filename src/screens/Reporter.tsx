import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { api } from '../api'
import { distanceKm, rescueStatus, walkMinutes } from '../api/escalation'
import { GeoMap } from '../components/GeoMap'
import type { Bilingual, DemoState, ReportResult, Rescue, Shelter } from '../api/types'
import { useDemo, useGeolocation, useNow, useSpeechInput, useWeather, speak, primeVoice, preloadSpeech, useSpeaking } from '../lib/hooks'
import { STRINGS, useLang } from '../lib/i18n'
import { textHash } from '../api/greetings'
import RECORDED from '../api/greeting-audio.json'
import { Breath, Skyline } from '../components/Winter'
import { NavButton, PixelIcon, RiskMeter, StateBand, TopBar, fmtClock, rescueHeadline } from '../components/ui'

type Turn = { who: 'you'; text: string } | { who: 'sahayak'; text: Bilingual; medical?: boolean }
const MY_KEY = 'sardi-sahayak:my-report'
const VIEWER = { kind: 'reporter' } as const
const NO_RESCUES: never[] = []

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
  const speaking = useSpeaking()
  const greetingText = STRINGS[mode === 'report' ? 'greetReport' : 'greetBed']
  const greeting = greetingText[lang]
  // The ready recording, if it was made from this exact text.
  const recKey = `${mode}-${lang}` as keyof typeof RECORDED
  const greetingFile = RECORDED[recKey] === textHash(greeting) ? `${import.meta.env.BASE_URL}voice/greet-${recKey}.mp3` : undefined

  // Fetch the greeting's audio ahead, so the call answers the moment it's tapped.
  useEffect(() => preloadSpeech(greeting, lang, greetingFile), [greeting, lang, greetingFile])

  // Sahayak answers as the screen opens, like a helpline picking up. Browsers allow that once
  // the person has tapped something on the site (the landing page's button, say); if not,
  // the call button below starts it.
  const autoGreeted = useRef(false)
  useEffect(() => {
    if (autoGreeted.current || turns.length > 0 || myId) return
    autoGreeted.current = true
    speak(greeting, lang, greetingFile, true).then((r) => {
      if (r === 'played') setTurns((x) => (x.length ? x : [{ who: 'sahayak', text: greetingText }]))
    })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  /** Like ringing a helpline: Sahayak answers and explains how this works. */
  function startCall() {
    primeVoice()
    setTurns([{ who: 'sahayak', text: greetingText }])
    speak(greeting, lang, greetingFile)
  }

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
    // GPS only when the caller turned it on; otherwise the place they name is used.
    const gps = geo.status === 'ok' || geo.status === 'asking' ? await geo.current(4000) : null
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
    primeVoice()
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
    primeVoice()
    send(draft)
    setDraft('')
  }
  function startOver() {
    sessionStorage.removeItem(MY_KEY)
    setMyId(null)
    setShelter(null)
    setTurns([])
  }

  // Stable objects, so the map keeps its marker (and the pulse keeps going) between renders.
  const fix = geo.status === 'ok' ? geo.fix : null
  const hereBeacon = useMemo(() => (fix ? { at: { lat: fix.lat, lng: fix.lng }, label: t('youAreHere'), accuracyM: fix.accuracyM } : undefined), [fix?.lat, fix?.lng, fix?.accuracyM, t]) // eslint-disable-line react-hooks/exhaustive-deps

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
        {/* As soon as the phone has a fix, show it: the reporter sees where help will come. */}
        {!myId && hereBeacon && (
          <div className="rep-map">
            <GeoMap compact rescues={NO_RESCUES} label={t('youAreHere')} beacon={hereBeacon} />
          </div>
        )}
        {turns.length === 0 && !myId && (
          <div className="talk-empty">
            <button type="button" className="btn call-start" onClick={startCall}>
              <span className="call-ring" aria-hidden="true">
                <PixelIcon name="phone" size={28} />
              </span>
              <span className="call-text">
                {t('callStart')}
                <span className="btn-sub">{t('callStartSub')}</span>
              </span>
            </button>
            <p className="talk-prompt">{t(mode === 'report' ? 'promptReport' : 'promptBed')}</p>
            <p className="talk-example">{t(mode === 'report' ? 'exampleReport' : 'exampleBed')}</p>
            <p className="talk-privacy">{t('privacy')}</p>
          </div>
        )}
        {turns.length === 0 && !myId && !geo.fix && <Skyline className="sky-talk" />}
        {turns.map((turn, i) =>
          turn.who === 'you' ? (
            <div key={i} className="bubble bubble-you">
              <span className="bubble-who">{t('you')}</span>
              <p>{turn.text}</p>
            </div>
          ) : (
            <div key={i} className="bubble-group">
            <div className="bubble bubble-sahayak">
              <span className="bubble-who">
                {t('sahayak')}
                {speaking && i === turns.length - 1 && (
                  <span className="voice-on">
                    <span className="voice-bars" aria-hidden="true"><i /><i /><i /></span>
                    {t('speakingNow')}
                  </span>
                )}
              </span>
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
          onClick={geo.status === 'idle' ? geo.start : geo.stop}
          disabled={geo.status === 'denied' || geo.status === 'unavailable'}
          aria-pressed={geo.status === 'ok' || geo.status === 'asking'}
          aria-live="polite"
        >
          <i className="loc-dot" aria-hidden="true" />
          {geo.status === 'idle' && t('locOff')}
          {geo.status === 'asking' && t('locAsking')}
          {geo.status === 'ok' && geo.fix && (
            <>
              {t('locOk')} <span className="num">±{Math.round(geo.fix.accuracyM)} {t('metres')}</span>
              <span className="loc-off">{t('locTurnOff')}</span>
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
  const state = useDemo(VIEWER)
  const now = useNow()
  const r = state.rescues.find((x) => x.id === id)
  return r ? <MyRescueCard r={r} state={state} now={now} /> : null
}

function MyRescueCard({ r, state, now }: { r: Rescue; state: DemoState; now: number }) {
  const { lang, t, pick } = useLang()
  const st = rescueStatus(r, state, now)
  const claimer = state.volunteers.find((v) => v.id === r.claimedBy)
  const sh = state.shelters.find((s) => s.id === r.shelterId)
  const spot = r.exact ?? r.area
  // Once someone has taken it: their phone's position, and how far they still have to walk.
  const coming = st.state === 'claimed' && claimer ? claimer : null
  const km = coming ? distanceKm(coming.at, spot) : 0
  const calm = st.state !== 'waiting' && st.state !== 'escalated'
  const helperName = coming ? `${pick(coming.name)} · ${t('onTheWay')}` : ''
  const beacon = useMemo(() => ({ at: spot, label: t('reportedSpot'), accuracyM: r.accuracyM, calm }), [spot.lat, spot.lng, r.accuracyM, calm, t]) // eslint-disable-line react-hooks/exhaustive-deps
  const helper = useMemo(() => (coming ? { at: coming.at, label: helperName } : undefined), [coming?.at.lat, coming?.at.lng, helperName]) // eslint-disable-line react-hooks/exhaustive-deps
  const route = useMemo(() => (helper ? [helper.at, spot] : undefined), [helper]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className="paper my-rescue" aria-label={t('yourRescue')}>
      <div className="rep-map rep-map-in">
        <GeoMap
          key={coming?.id ?? 'none'}
          compact
          rescues={NO_RESCUES}
          label={t('spotMap')}
          beacon={beacon}
          helper={helper}
          route={route}
        />
      </div>
      <StateBand state={st.state} right={st.state === 'waiting' ? fmtClock(st.msLeft) : r.id} />
      <div className="paper-body">
        <h2 className="paper-title">{rescueHeadline(r, lang)}</h2>
        <p className="paper-meta">
          {st.state === 'waiting' && st.alerted.length > 0 && `${st.alerted.map((v) => pick(v.name)).join(', ')} · ${t('alerted')}`}
          {st.state === 'claimed' && claimer && `${pick(claimer.name)} ${t('ev_claimed')} · ${km.toFixed(1)} ${t('km')} · ~${walkMinutes(km)} ${t('min')} ${t('walkAway')}`}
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
