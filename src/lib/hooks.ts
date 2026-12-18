import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { api, useMock } from '../api'
import type { GpsFix, Lang, Viewer } from '../api/types'

/** Live demo state for a viewer, re-read whenever any tab changes it. */
export function useDemo(viewer: Viewer) {
  const key = JSON.stringify(viewer)
  const cache = useRef<{ raw: string; value: ReturnType<typeof api.snapshot> } | null>(null)
  const get = useCallback(() => {
    const value = api.snapshot(viewer)
    const raw = JSON.stringify(value)
    if (cache.current?.raw !== raw) cache.current = { raw, value }
    return cache.current.value
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return useSyncExternalStore(api.subscribe, get)
}

/** A clock for countdowns. */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(id)
  }, [ms])
  return now
}

export interface Weather {
  c: number
  windKmh: number
  /** Next sunrise in Delhi, epoch ms. */
  sunrise: number
  live: boolean
  /** The control room switched on the labelled demo cold night. */
  demo?: boolean
}

/** Rough Delhi winter sunrise (07:10 IST) for when the forecast can't be fetched. */
function fallbackSunrise(now = Date.now()) {
  const d = new Date(now)
  const ist = new Date(d.getTime() + 5.5 * 3600_000)
  let t = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate(), 7, 10) - 5.5 * 3600_000
  if (t <= now) t += 24 * 3600_000
  return t
}

const DEMO_WEATHER: Weather = { c: 4, windKmh: 9, sunrise: fallbackSunrise(), live: false }
let weatherPromise: Promise<Weather> | null = null
const WEATHER_VIEWER = { kind: 'reporter' } as const

/** One shared request: temperature, wind and sunrise for central Delhi from Open-Meteo (free, no key). */
function fetchWeather(): Promise<Weather> {
  weatherPromise ??= fetch(
    'https://api.open-meteo.com/v1/forecast?latitude=28.63&longitude=77.22&current=temperature_2m,wind_speed_10m&daily=sunrise&timezone=Asia%2FKolkata&forecast_days=2',
  )
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((j) => {
      const c = j?.current?.temperature_2m
      const w = j?.current?.wind_speed_10m
      if (typeof c !== 'number') throw new Error('no temperature')
      const now = Date.now()
      // Sunrise comes back as local IST time without an offset.
      const rises = ((j?.daily?.sunrise ?? []) as string[]).map((x) => Date.parse(`${x}:00+05:30`)).filter((x) => x > now)
      return { c: Math.round(c), windKmh: typeof w === 'number' ? Math.round(w) : DEMO_WEATHER.windKmh, sunrise: rises[0] ?? fallbackSunrise(now), live: true }
    })
    .catch(() => {
      weatherPromise = null
      return DEMO_WEATHER
    })
  return weatherPromise
}

/** Live Delhi weather, or a labelled demo value when offline. */
export function useWeather(): Weather {
  const coldNight = useDemo(WEATHER_VIEWER).coldNight
  const [w, setW] = useState<Weather>(DEMO_WEATHER)
  useEffect(() => {
    let alive = true
    fetchWeather().then((x) => alive && setW(x))
    return () => {
      alive = false
    }
  }, [])
  return coldNight ? { c: 4, windKmh: 12, sunrise: w.sunrise, live: false, demo: true } : w
}

// ---- Voice: the browser's speech engines stand in for Amazon Transcribe and Polly ----

type SR = {
  lang: string
  interimResults: boolean
  continuous: boolean
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}

const SpeechRecognitionCtor: (new () => SR) | undefined =
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition

export type MicError = 'unsupported' | 'denied' | 'nothing' | null

export function useSpeechInput(lang: Lang) {
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [error, setError] = useState<MicError>(SpeechRecognitionCtor ? null : 'unsupported')
  const rec = useRef<SR | null>(null)
  const finalText = useRef('')
  const resolveRef = useRef<((t: string) => void) | null>(null)

  const start = useCallback(() => {
    if (!SpeechRecognitionCtor) {
      setError('unsupported')
      return
    }
    setError(null)
    finalText.current = ''
    setInterim('')
    const r = new SpeechRecognitionCtor()
    // Hindi recognition also catches Hinglish well; en-IN when the UI is in English.
    r.lang = lang === 'hi' ? 'hi-IN' : 'en-IN'
    r.interimResults = true
    r.continuous = true
    r.onresult = (e) => {
      let text = ''
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript
      finalText.current = text
      setInterim(text)
    }
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') setError('denied')
    }
    r.onend = () => {
      setListening(false)
      const text = finalText.current.trim()
      if (!text) setError((prev) => prev ?? 'nothing')
      resolveRef.current?.(text)
      resolveRef.current = null
    }
    rec.current = r
    r.start()
    setListening(true)
  }, [lang])

  /** Stops listening and resolves with the final transcript. */
  const stop = useCallback(
    () =>
      new Promise<string>((resolve) => {
        if (!rec.current) return resolve('')
        resolveRef.current = resolve
        rec.current.stop()
        rec.current = null
      }),
    [],
  )

  return { supported: !!SpeechRecognitionCtor, listening, interim, error, setError, start, stop }
}

// Whether Sahayak is speaking right now, for the "speaking" mark on the reply.
let speakingNow = false
const speakingListeners = new Set<() => void>()
function setSpeaking(v: boolean) {
  if (speakingNow === v) return
  speakingNow = v
  speakingListeners.forEach((l) => l())
}
export function useSpeaking() {
  return useSyncExternalStore(
    (l) => {
      speakingListeners.add(l)
      return () => speakingListeners.delete(l)
    },
    () => speakingNow,
  )
}

function speakOnPhone(text: string, lang: Lang) {
  if (!('speechSynthesis' in window)) return
  window.speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = lang === 'hi' ? 'hi-IN' : 'en-IN'
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang === u.lang)
  if (voice) u.voice = voice
  u.rate = 0.95
  u.onend = u.onerror = () => setSpeaking(false)
  setSpeaking(true)
  window.speechSynthesis.speak(u)
}

// One audio element for every reply. Phones only let a page play sound it started during a
// tap, so primeVoice() plays a silent clip on the press and the reply reuses the element.
const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA='
let player: HTMLAudioElement | null = null
let playing: string | null = null
/** Bumped by every new line and every stop: only the latest line may play, so two never overlap. */
let turn = 0

function getPlayer() {
  if (!player) {
    player = new Audio()
    player.onended = player.onpause = () => setSpeaking(false)
    player.onplaying = () => setSpeaking(player?.src !== SILENCE)
  }
  return player
}

export function primeVoice() {
  stopVoice()
  if (useMock) return
  const p = getPlayer()
  p.src = SILENCE
  p.play().catch(() => {})
}

function halt() {
  window.speechSynthesis?.cancel()
  player?.pause()
  setSpeaking(false)
}

/** Stop speaking now, and drop any line still on its way. */
export function stopVoice() {
  turn += 1
  halt()
}

// Clips fetched ahead (the greeting), so the call starts without a pause.
const ready = new Map<string, Promise<Blob>>()
function clip(text: string, lang: Lang, file?: string): Promise<Blob> {
  const key = `${lang}:${text}`
  let p = ready.get(key)
  if (!p) {
    const req = file
      ? fetch(file)
      : fetch('/api/speak', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ text, lang }),
        })
    p = req.then((res) => {
      if (!res.ok) throw new Error(`speak ${res.status}`)
      return res.blob()
    })
    p.catch(() => ready.delete(key))
    if (ready.size > 20) ready.clear()
    ready.set(key, p)
  }
  return p
}

/** Fetches a line's audio now so it can play at once later. Settles when it's ready (or failed). */
export function preloadSpeech(text: string, lang: Lang, file?: string): Promise<void> {
  if (useMock) return Promise.resolve()
  return clip(text, lang, file).then(
    () => {},
    () => {},
  )
}

/**
 * Speaks a line in Sahayak's voice (Polly), from a ready recording (`file`) when there is
 * one; the phone's own voice if neither works.
 *
 * `auto`: nobody tapped just now (the greeting when the screen opens). The browser may refuse
 * sound then; the result is 'blocked' and nothing is spoken, so the screen can offer a button.
 */
export async function speak(text: string, lang: Lang, file?: string, auto = false): Promise<'played' | 'blocked'> {
  if (useMock) {
    speakOnPhone(text, lang)
    return 'played'
  }
  const mine = ++turn
  try {
    const blob = await clip(text, lang, file)
    // A newer line (or a stop) came while this one was loading: it is dropped, not played over.
    if (mine !== turn) return 'played'
    halt()
    const url = URL.createObjectURL(blob)
    const p = getPlayer()
    const old = playing
    playing = url
    p.src = url
    if (old) URL.revokeObjectURL(old)
    await p.play()
    return 'played'
  } catch (err) {
    if (auto && err instanceof DOMException && err.name === 'NotAllowedError') return 'blocked'
    // Cut off by a newer line: that line is speaking, so stay quiet. The phone's own voice is
    // only for when Sahayak's voice really can't play.
    if (mine !== turn || (err instanceof DOMException && err.name === 'AbortError')) return 'played'
    speakOnPhone(text, lang)
    return 'played'
  }
}

// ---- Location: the reporter's phone GPS pins the exact spot ----

export type GeoStatus = 'idle' | 'asking' | 'ok' | 'denied' | 'unavailable'

/**
 * Watches the phone's position after the reporter allows it. Needs a secure context
 * (https or localhost): on Amplify that is automatic.
 */
export function useGeolocation() {
  const [status, setStatus] = useState<GeoStatus>(() => ('geolocation' in navigator && window.isSecureContext ? 'idle' : 'unavailable'))
  const [fix, setFix] = useState<GpsFix | null>(null)
  const watchId = useRef<number | null>(null)
  const latest = useRef<GpsFix | null>(null)
  const waiters = useRef<((f: GpsFix | null) => void)[]>([])

  const settle = (f: GpsFix | null) => {
    waiters.current.forEach((w) => w(f))
    waiters.current = []
  }

  const start = useCallback(() => {
    if (watchId.current !== null || !('geolocation' in navigator) || !window.isSecureContext) return
    setStatus('asking')
    watchId.current = navigator.geolocation.watchPosition(
      (p) => {
        const f = { lat: p.coords.latitude, lng: p.coords.longitude, accuracyM: p.coords.accuracy }
        // Keep the better fix while the phone settles.
        if (!latest.current || f.accuracyM <= latest.current.accuracyM * 1.5) {
          latest.current = f
          setFix(f)
        }
        setStatus('ok')
        settle(latest.current)
      },
      (err) => {
        setStatus(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable')
        if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current)
        watchId.current = null
        settle(null)
      },
      { enableHighAccuracy: true, maximumAge: 15_000, timeout: 20_000 },
    )
  }, [])

  /** Turns GPS off again and forgets the fix: location is the caller's choice. */
  const stop = useCallback(() => {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current)
    watchId.current = null
    latest.current = null
    setFix(null)
    setStatus('idle')
    settle(null)
  }, [])

  useEffect(() => () => {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current)
  }, [])

  /** The current fix, waiting up to `ms` for a first one. Null if there is none. */
  const current = useCallback(
    (ms = 4000) =>
      latest.current
        ? Promise.resolve(latest.current)
        : new Promise<GpsFix | null>((resolve) => {
            waiters.current.push(resolve)
            setTimeout(() => resolve(latest.current), ms)
          }),
    [],
  )

  return { status, fix, start, stop, current }
}

// ---- Alerts: a volunteer must hear a rescue, not just see it ----

let audioCtx: AudioContext | null = null

/**
 * Sound needs one tap to unlock on phones, and notifications need permission; both are
 * asked for from the same tap. ring() plays a three-note square-wave chirp, vibrates, and
 * posts a system notification when the tab is in the background.
 */
export function useAlerts() {
  const [enabled, setEnabled] = useState(() => audioCtx?.state === 'running')

  const enable = useCallback(async () => {
    try {
      audioCtx ??= new AudioContext()
      await audioCtx.resume()
    } catch {
      /* no audio on this device */
    }
    if ('Notification' in window && Notification.permission === 'default') {
      try {
        await Notification.requestPermission()
      } catch {
        /* ignored */
      }
    }
    setEnabled(true)
  }, [])

  const ring = useCallback((title: string, body: string) => {
    if (audioCtx && audioCtx.state === 'running') {
      const t0 = audioCtx.currentTime
      ;[880, 660, 990].forEach((f, i) => {
        const o = audioCtx!.createOscillator()
        const g = audioCtx!.createGain()
        o.type = 'square'
        o.frequency.value = f
        g.gain.setValueAtTime(0.08, t0 + i * 0.16)
        g.gain.exponentialRampToValueAtTime(0.001, t0 + i * 0.16 + 0.14)
        o.connect(g).connect(audioCtx!.destination)
        o.start(t0 + i * 0.16)
        o.stop(t0 + i * 0.16 + 0.15)
      })
    }
    navigator.vibrate?.([200, 100, 200, 100, 300])
    if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(title, { body, tag: 'sardi-sahayak-rescue', icon: '/icon-192.png' })
      } catch {
        /* some mobile browsers only allow notifications from a service worker */
      }
    }
  }, [])

  return { enabled, enable, ring }
}
