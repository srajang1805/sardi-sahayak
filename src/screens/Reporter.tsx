import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { api } from '../api'
import { distanceKm, rescueStatus, walkMinutes } from '../api/escalation'
import { GeoMap } from '../components/LazyGeoMap'
import type { Bilingual, DemoState, Lang, ReportResult, Rescue, Shelter } from '../api/types'
import { useDemo, useGeolocation, useNow, useSpeechInput, useWeather, speak, primeVoice, preloadSpeech, useSpeaking } from '../lib/hooks'
import { STRINGS, useLang } from '../lib/i18n'
import { ASK_LANG, textHash } from '../api/greetings'
import RECORDED from '../api/greeting-audio.json'
import { Breath, Skyline } from '../components/Winter'
import { CameraButton, FoodPanel } from '../components/Care'
import { NavButton, PixelIcon, RiskMeter, StateBand, TopBar, fmtClock, rescueHeadline } from '../components/ui'

type Turn = { who: 'you'; text: string; photo?: string } | { who: 'sahayak'; text: Bilingual; medical?: boolean; greeting?: boolean; ask?: boolean }
/** A line Sahayak speaks, in one language, from its recording when there is one. */
type Line = { text: string; lang: Lang; file?: string }
type Mode = 'report' | 'bed'
/** The call, one step at a time: say what you saw, send a photo, answer about food, then follow the help. */
type Step = 'speak' | 'photo' | 'food' | 'done'
type FoodChoice = 'mine' | 'volunteer' | 'none'
const MY_STEP = 'sardi-sahayak:my-report-step'
const MY_KEY = 'sardi-sahayak:my-report'
/** The rescue's reporter key: lets this phone add a photo and offer food. */
const MY_RKEY = 'sardi-sahayak:my-report-key'
const VIEWER = { kind: 'reporter' } as const
const NO_RESCUES: never[] = []
const CONNECT_MAX_MS = 6000

export function Reporter() {
  const { lang, setLang, t, pick } = useLang()
  const temp = useWeather()
  const mic = useSpeechInput(lang)
  const geo = useGeolocation()
  const [mode, setMode] = useState<Mode>('report')
  const [turns, setTurns] = useState<Turn[]>([])
  const [busy, setBusy] = useState(false)
  const [typingChoice, setTyping] = useState(false)
  const [draft, setDraft] = useState('')
  const [myId, setMyId] = useState<string | null>(() => sessionStorage.getItem(MY_KEY))
  const [shelter, setShelter] = useState<Shelter | null>(null)
  const [step, setStepState] = useState<Step>(() => (sessionStorage.getItem(MY_STEP) as Step) || (sessionStorage.getItem(MY_KEY) ? 'done' : 'speak'))
  const setStep = (x: Step) => {
    sessionStorage.setItem(MY_STEP, x)
    setStepState(x)
  }
  const [photoStatus, setPhotoStatus] = useState<'sending' | 'sent' | 'failed' | null>(null)
  /** The reporter said the person is hungry: the food question changes. */
  const [hungry, setHungry] = useState(false)
  const listEnd = useRef<HTMLDivElement>(null)
  const held = useRef(false)
  const speaking = useSpeaking()
  // Sahayak's greeting for each kind of call, and its ready recording if it matches the text.
  const greetingFor = (m: Mode, l: Lang = lang) => {
    const text = STRINGS[m === 'report' ? 'greetReport' : 'greetBed']
    const key = `${m}-${l}` as keyof typeof RECORDED
    const file = RECORDED[key] === textHash(text[l]) ? `${import.meta.env.BASE_URL}voice/greet-${key}.mp3` : undefined
    return { text, line: { text: text[l], lang: l, file } as Line }
  }
  /** Every call opens by asking, in English, which language to talk in. */
  const askLine: Line = {
    text: ASK_LANG,
    lang: 'en',
    file: RECORDED.ask === textHash(ASK_LANG) ? `${import.meta.env.BASE_URL}voice/ask-lang.mp3` : undefined,
  }
  const [asking, setAsking] = useState(() => !myId)
  // Browsers won't play sound before the person has touched the page. When the opening line
  // is refused, it waits for the first touch anywhere.
  const [waiting, setWaiting] = useState<Line | null>(null)
  function voice(line: Line, auto = false) {
    if (!auto) primeVoice()
    speak(line.text, line.lang, line.file, auto).then((r) => setWaiting(r === 'blocked' ? line : null))
  }

  // Fetch both greetings' audio ahead, so the one chosen plays the moment it's allowed.
  useEffect(() => {
    for (const l of ['hi', 'en'] as const) {
      const g = greetingFor(mode, l)
      preloadSpeech(g.line.text, l, g.line.file)
    }
  }, [mode]) // eslint-disable-line react-hooks/exhaustive-deps

  /** Sahayak picks up: the greeting shows and plays. `auto`: nobody tapped for it. */
  function greet(m: Mode, auto = false, l: Lang = lang) {
    const g = greetingFor(m, l)
    setTurns([{ who: 'sahayak', text: g.text, greeting: true }])
    voice(g.line, auto)
  }
  function ask() {
    setTurns([{ who: 'sahayak', text: STRINGS.askLang, ask: true }])
    voice(askLine, true)
  }
  /** The caller picked a language: talk in it from here on. */
  function chooseLang(l: Lang) {
    setLang(l)
    setAsking(false)
    setWaiting(null)
    greet(mode, false, l)
  }

  // Like ringing a helpline: Sahayak answers as soon as the screen opens.
  // Until its audio has loaded, a "connecting" screen shows, so text and voice start together.
  // A slow network gets CONNECT_MAX_MS, then the screen opens and the voice follows when it can.
  const greeted = useRef(false)
  const [connecting, setConnecting] = useState(() => !myId)
  useEffect(() => {
    if (greeted.current || myId) return
    greeted.current = true
    Promise.race([preloadSpeech(askLine.text, 'en', askLine.file), new Promise((r) => setTimeout(r, CONNECT_MAX_MS))]).then(() => {
      setConnecting(false)
      ask()
    })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Refused: the first touch anywhere plays it, unless that touch starts the caller talking.
  useEffect(() => {
    if (!waiting) return
    const line = waiting
    const onTouch = (e: Event) => {
      setWaiting(null)
      if ((e.target as Element).closest?.('.holdbtn, .typebox, .greet-play, .lang-pick')) return
      voice(line)
    }
    const kinds = ['click', 'touchend', 'keydown'] as const
    kinds.forEach((k) => document.addEventListener(k, onTouch, { capture: true, once: true }))
    return () => kinds.forEach((k) => document.removeEventListener(k, onTouch, { capture: true }))
  }, [waiting]) // eslint-disable-line react-hooks/exhaustive-deps

  function chooseMode(m: Mode) {
    setMode(m)
    // Still on the greeting: switch to the other kind of call's greeting and play it.
    if (turns.length <= 1 && !myId && (turns.length === 0 || (turns[0].who === 'sahayak' && turns[0].greeting))) greet(m)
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
    // When this person already has a photo, the food question is part of the same reply.
    const next: Step | null = res.rescue && mode === 'report' ? (!res.rescue.photoAt ? 'photo' : !res.rescue.food?.by ? 'food' : 'done') : null
    const reply = next === 'food' ? join(res.reply, foodQuestion(!!res.rescue?.food)) : next === 'done' ? join(res.reply, STRINGS.saidGoodbye) : res.reply
    setTurns((x) => [...x, { who: 'sahayak', text: reply, medical: res.medical }])
    speak(reply[lang], lang)
    if (res.rescue) {
      sessionStorage.setItem(MY_KEY, res.rescue.id)
      if (res.key) sessionStorage.setItem(MY_RKEY, res.key)
      setMyId(res.rescue.id)
      setShelter(null)
      setHungry(!!res.rescue.food)
      if (next) setStep(next)
    }
    if (res.shelter) setShelter(res.shelter)
  }

  /** Sahayak says something: shown and spoken. */
  function say(text: Bilingual) {
    setTurns((x) => [...x, { who: 'sahayak', text }])
    speak(text[lang], lang)
  }
  const join = (a: Bilingual, b: Bilingual): Bilingual => ({ hi: `${a.hi} ${b.hi}`.trim(), en: `${a.en} ${b.en}`.trim() })
  const foodQuestion = (h: boolean) => (h ? STRINGS.saidFoodQHungry : STRINGS.saidFoodQ)

  function askFood(h: boolean, before: Bilingual = { hi: '', en: '' }) {
    setStep('food')
    say(join(before, foodQuestion(h)))
  }

  // Load the next lines' voice while the caller is busy, so Sahayak answers without a pause.
  useEffect(() => {
    const lines =
      step === 'photo'
        ? [join(STRINGS.saidPhotoThanks, foodQuestion(hungry)), join(STRINGS.saidPhotoSkipped, foodQuestion(hungry))]
        : step === 'food'
          ? [STRINGS.saidFoodMine, STRINGS.saidFoodVolunteer, STRINGS.saidFoodNone].map((l) => join(l, STRINGS.saidGoodbye))
          : []
    lines.forEach((l) => preloadSpeech(l[lang], lang))
  }, [step, hungry, lang]) // eslint-disable-line react-hooks/exhaustive-deps

  async function onPhoto(jpeg: string) {
    const key = sessionStorage.getItem(MY_RKEY)
    if (!myId || !key) return
    setTurns((x) => [...x, { who: 'you', text: '', photo: `data:image/jpeg;base64,${jpeg}` }])
    setPhotoStatus('sending')
    const ok = await api.addPhoto(myId, key, jpeg)
    setPhotoStatus(ok ? 'sent' : 'failed')
    if (ok) askFood(hungry, STRINGS.saidPhotoThanks)
  }
  function skipPhoto() {
    primeVoice()
    setTurns((x) => [...x, { who: 'you', text: t('photoSkip') }])
    askFood(hungry, STRINGS.saidPhotoSkipped)
  }
  async function chooseFood(c: FoodChoice) {
    primeVoice()
    const key = sessionStorage.getItem(MY_RKEY)
    const label = c === 'mine' ? t('foodIHave') : c === 'volunteer' ? t('foodChoiceVolunteer') : t('foodChoiceNone')
    setTurns((x) => [...x, { who: 'you', text: label }])
    setStep('done')
    if (myId && key && c === 'mine') await api.food(myId, 'offer', { kind: 'reporter', key })
    if (myId && key && c === 'volunteer') await api.food(myId, 'ask', { kind: 'reporter', key })
    // One closing line: what happens next, then thanks and the offer to report someone else.
    say(join(c === 'mine' ? STRINGS.saidFoodMine : c === 'volunteer' ? STRINGS.saidFoodVolunteer : STRINGS.saidFoodNone, STRINGS.saidGoodbye))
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
    sessionStorage.removeItem(MY_RKEY)
    sessionStorage.removeItem(MY_STEP)
    setStepState('speak')
    setPhotoStatus(null)
    setHungry(false)
    setMyId(null)
    setShelter(null)
    greet(mode)
  }

  // Stable objects, so the map keeps its marker (and the pulse keeps going) between renders.
  const fix = geo.status === 'ok' ? geo.fix : null
  const hereBeacon = useMemo(() => (fix ? { at: { lat: fix.lat, lng: fix.lng }, label: t('youAreHere'), accuracyM: fix.accuracyM } : undefined), [fix?.lat, fix?.lng, fix?.accuracyM, t]) // eslint-disable-line react-hooks/exhaustive-deps

  if (connecting) {
    return (
      <div className="screen reporter">
        <TopBar />
        <div className="connecting" role="status" aria-live="polite">
          <span className="connecting-lamp" aria-hidden="true">
            <PixelIcon name="lamp" size={40} />
          </span>
          <p className="connecting-title">{t('connecting')}</p>
          <p className="connecting-sub">{t('connectingSub')}</p>
        </div>
      </div>
    )
  }

  const micLabel = busy ? t('thinking') : mic.listening ? t('listening') : t('holdToSpeak')
  const errorText = mic.error === 'unsupported' ? t('noMic') : mic.error === 'denied' ? t('micDenied') : mic.error === 'nothing' ? t('heardNothing') : null

  return (
    <div className="screen reporter">
      <TopBar />
      <div className="seg" role="tablist" aria-label={t('appName')}>
        {(['report', 'bed'] as const).map((m) => (
          <button key={m} role="tab" aria-selected={mode === m} className={mode === m ? 'on' : ''} onClick={() => chooseMode(m)}>
            <PixelIcon name={m === 'report' ? 'lamp' : 'house'} size={14} />
            {t(m === 'report' ? 'modeReport' : 'modeBed')}
          </button>
        ))}
      </div>

      <main className="talk" aria-live="polite">
        {/* As soon as the phone has a fix, show it: the reporter sees where help will come. */}
        {!myId && hereBeacon && (
          <div className="rep-map">
            <GeoMap compact labelled rescues={NO_RESCUES} label={t('youAreHere')} beacon={hereBeacon} />
          </div>
        )}
        {turns.length === 0 && !myId && !geo.fix && <Skyline className="sky-talk" />}
        {turns.map((turn, i) =>
          turn.who === 'you' ? (
            turn.photo ? (
              <figure key={i} className="bubble bubble-you bubble-photo">
                <span className="bubble-who">{t('you')}</span>
                <img src={turn.photo} alt={t('photoAlt')} />
                <figcaption>
                  {photoStatus === 'sending' && t('photoSending')}
                  {photoStatus === 'sent' && (
                    <>
                      <PixelIcon name="check" size={12} /> {t('photoSent')}
                    </>
                  )}
                  {photoStatus === 'failed' && t('photoFailed')}
                </figcaption>
              </figure>
            ) : (
              <div key={i} className="bubble bubble-you">
                <span className="bubble-who">{t('you')}</span>
                <p>{turn.text}</p>
              </div>
            )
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
              {(turn.greeting || turn.ask) && waiting && i === 0 && (
                <button
                  type="button"
                  className="greet-play"
                  onClick={() => {
                    const line = waiting
                    setWaiting(null)
                    voice(line)
                  }}
                >
                  {t('greetListen')}
                  <span>{t('greetTapHint')}</span>
                </button>
              )}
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
        {myId && (step === 'done' || mode === 'bed') && <MyRescue id={myId} />}
        {shelter && <ShelterCard shelter={shelter} />}
        <div ref={listEnd} />
      </main>

      <footer className="speak">
        {errorText && <p className="speak-error" role="status">{errorText}</p>}
        {asking && (
          <div className="step-panel lang-pick" key="lang" role="group" aria-label={t('askLangLabel')}>
            <button type="button" className="btn btn-lamp care-btn" lang="hi" onClick={() => chooseLang('hi')}>हिंदी</button>
            <button type="button" className="btn btn-claim care-btn" lang="en" onClick={() => chooseLang('en')}>English</button>
          </div>
        )}
        {!asking && (step === 'speak' || mode === 'bed') && (
          <div className="step-panel" key="speak">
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
          </div>
        )}
        {step === 'photo' && mode === 'report' && (
          <div className="step-panel" key="photo">
            <p className="step-label">
              {t('step')} 2/3 · {t('photoTitle')}
            </p>
            <CameraButton
              big
              onPhoto={onPhoto}
              busy={photoStatus === 'sending'}
              label={photoStatus === 'failed' ? t('photoRetake') : t('photoTake')}
              sub={t('photoTakeSub')}
            />
            <button type="button" className="linkbtn step-skip" onClick={skipPhoto} disabled={photoStatus === 'sending'}>
              {t('photoSkip')}
            </button>
          </div>
        )}
        {step === 'food' && mode === 'report' && (
          <div className="step-panel" key="food">
            <p className="step-label">
              {t('step')} 3/3 · {t('foodTitle')}
            </p>
            <button type="button" className="btn btn-food care-btn" onClick={() => chooseFood('mine')}>
              <PixelIcon name="bowl" size={18} />
              <span>
                {t('foodIHave')}
                <span className="btn-sub">{t('foodIHaveSub')}</span>
              </span>
            </button>
            <button type="button" className="btn btn-claim care-btn" onClick={() => chooseFood('volunteer')}>
              <PixelIcon name="bundle" size={18} />
              <span>
                {t('foodChoiceVolunteer')}
                <span className="btn-sub">{t('foodChoiceVolunteerSub')}</span>
              </span>
            </button>
            <button type="button" className="btn btn-ghost-night care-btn" onClick={() => chooseFood('none')}>
              {t('foodChoiceNone')}
            </button>
          </div>
        )}
        {step === 'done' && mode === 'report' && myId && (
          <div className="step-panel" key="done">
            <button type="button" className="btn btn-claim care-btn" onClick={startOver}>
              <PixelIcon name="mic" />
              <span>
                {t('anotherTitle')}
                <span className="btn-sub">{t('anotherSub')}</span>
              </span>
            </button>
          </div>
        )}
        <div className="speak-links">
          {!asking && !forcedTyping && (step === 'speak' || mode === 'bed') ? (
            <button className="linkbtn" onClick={() => setTyping((v) => !v)}>
              {typing ? t('holdToSpeak') : t('typeInstead')}
            </button>
          ) : <span />}
          {!asking && (myId || turns.length > 0) && !(step === 'done' && mode === 'report' && myId) && (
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
  const rkey = sessionStorage.getItem(MY_RKEY)
  return r ? <MyRescueCard r={r} state={state} now={now} rkey={rkey} /> : null
}

function MyRescueCard({ r, state, now, rkey }: { r: Rescue; state: DemoState; now: number; rkey: string | null }) {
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
          labelled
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
        {rkey && <FoodPanel r={r} actor={{ kind: 'reporter', key: rkey }} state={state} />}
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
