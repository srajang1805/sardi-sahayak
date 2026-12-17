import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { api } from '../api'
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

/** Current temperature in central Delhi from Open-Meteo (free, no key). Falls back to a labelled demo value. */
export function useTemperature() {
  const [temp, setTemp] = useState<{ c: number; live: boolean }>({ c: 4, live: false })
  useEffect(() => {
    let alive = true
    const ctl = new AbortController()
    fetch('https://api.open-meteo.com/v1/forecast?latitude=28.63&longitude=77.22&current=temperature_2m', { signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((j) => {
        const c = j?.current?.temperature_2m
        if (alive && typeof c === 'number') setTemp({ c: Math.round(c), live: true })
      })
      .catch(() => {})
    return () => {
      alive = false
      ctl.abort()
    }
  }, [])
  return temp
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

export function speak(text: string, lang: Lang) {
  if (!('speechSynthesis' in window)) return
  window.speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = lang === 'hi' ? 'hi-IN' : 'en-IN'
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang === u.lang)
  if (voice) u.voice = voice
  u.rate = 0.95
  window.speechSynthesis.speak(u)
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

  return { status, fix, start, current }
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
