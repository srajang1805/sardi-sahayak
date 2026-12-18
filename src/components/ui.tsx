import type { ReactNode } from 'react'
import { describe } from '../api/agent'
import { landmarkById } from '../api'
import type { LatLng, Pickup, Rescue, RescueState } from '../api/types'
import { fmtWindow, minutesLeft, riskWindow } from '../api/risk'
import { useLang } from '../lib/i18n'
import { useWeather } from '../lib/hooks'
import { distanceKm } from '../api/escalation'

/** Pixel icons drawn on a 12-cell grid; one stroke weight across the app. */
const ICONS = {
  lamp: ['4,0,4,1', '3,1,6,1', '2,2,8,1', '2,3,1,7', '9,3,1,7', '5,4,2,4', '2,10,8,1', '3,11,6,1'],
  mic: ['4,0,4,1', '3,1,6,6', '2,5,1,3', '9,5,1,3', '3,8,6,1', '5,9,2,2', '3,11,6,1'],
  house: ['5,0,2,1', '3,1,6,1', '1,2,10,1', '0,3,12,1', '1,4,10,8', '5,8,2,4'],
  bundle: ['1,2,10,3', '0,5,12,3', '1,8,10,3', '5,2,2,9'],
  back: ['5,1,2,2', '3,3,2,2', '1,5,10,2', '3,7,2,2', '5,9,2,2'],
  pin: ['3,0,6,1', '2,1,8,1', '1,2,3,5', '8,2,3,5', '4,2,4,1', '4,5,4,2', '2,7,8,1', '3,8,6,1', '4,9,4,1', '5,10,2,2'],
  camera: ['4,1,4,2', '0,3,12,1', '0,4,1,7', '11,4,1,7', '0,10,12,1', '4,5,4,1', '4,8,4,1', '4,6,1,2', '7,6,1,2', '9,5,1,1'],
  bowl: ['3,1,1,2', '6,0,1,3', '9,1,1,2', '0,4,12,1', '1,5,10,2', '2,7,8,2', '3,9,6,1', '4,10,4,2'],
  speaker: ['0,4,3,4', '3,3,1,6', '4,2,1,8', '5,1,1,10', '8,4,1,4', '10,2,1,8'],
  check: ['10,2,2,2', '8,4,2,2', '6,6,2,2', '4,8,2,2', '2,6,2,2', '0,4,2,2'],
} as const

export function PixelIcon({ name, size = 16, className }: { name: keyof typeof ICONS; size?: number; className?: string }) {
  return (
    <svg className={`picon ${className ?? ''}`} width={size} height={size} viewBox="0 0 12 12" aria-hidden="true" shapeRendering="crispEdges">
      {ICONS[name].map((r, i) => {
        const [x, y, w, h] = r.split(',').map(Number)
        return <rect key={i} x={x} y={y} width={w} height={h} fill="currentColor" />
      })}
    </svg>
  )
}

export function LangToggle() {
  const { lang, setLang, t } = useLang()
  return (
    <button className="lang-toggle" onClick={() => setLang(lang === 'hi' ? 'en' : 'hi')} aria-label={t('switchTo')} title={t('switchTo')}>
      <span className={lang === 'hi' ? 'on' : ''}>हिं</span>
      <span className={lang === 'en' ? 'on' : ''}>EN</span>
    </button>
  )
}

export function TopBar({ children, title }: { children?: ReactNode; title?: string }) {
  const { t } = useLang()
  const temp = useWeather()
  return (
    <header className="topbar">
      <a className="brand" href="#/">
        <span className="brand-hi">सर्दी सहायक</span>
        <span className="brand-en">SARDI SAHAYAK{title ? ` · ${title}` : ''}</span>
      </a>
      {children}
      <div className="temp" title={temp.live ? `Open-Meteo · ${t('tempSource')}` : temp.demo ? t('coldNight') : t('tempDemo')}>
        <PixelIcon name="lamp" size={14} />
        <span className="num">{temp.c}°C</span>
        <span className="temp-src">{temp.live ? t('tempSource') : temp.demo ? t('coldNight') : t('tempDemo')}</span>
      </div>
      <LangToggle />
    </header>
  )
}

export const fmtClock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

export function useAgo() {
  const { lang } = useLang()
  return (ms: number) => {
    const m = Math.floor(ms / 60000)
    if (m < 1) return lang === 'hi' ? 'अभी' : 'just now'
    if (m < 60) return lang === 'hi' ? `${m} मिनट पहले` : `${m} min ago`
    const h = Math.floor(m / 60)
    return lang === 'hi' ? `${h} घंटे पहले` : `${h} h ago`
  }
}

export function StateBand({ state, right }: { state: RescueState; right?: ReactNode }) {
  const { t } = useLang()
  return (
    <div className={`band band-${state}`}>
      <span>{t(`st_${state}`)}</span>
      {right && <span className="band-right num">{right}</span>}
    </div>
  )
}

export function Urgency({ level }: { level: 1 | 2 | 3 }) {
  const { t } = useLang()
  return (
    <span className={`urgency u${level}`}>
      <span className="urgency-dots" aria-hidden="true">
        {[1, 2, 3].map((i) => (
          <i key={i} className={i <= level ? 'on' : ''} />
        ))}
      </span>
      {t(`u${level}`)}
    </span>
  )
}

/** Where a rescue is, by name: the place found on the map, or the landmark. */
export function placeLabel(r: Pick<Rescue, 'landmarkId' | 'placeName'>, lang: 'hi' | 'en') {
  return r.placeName?.[lang] ?? landmarkById(r.landmarkId)?.name[lang] ?? '—'
}

export function rescueHeadline(r: Pick<Rescue, 'landmarkId' | 'placeName' | 'people' | 'who'> & { nearKm?: number }, lang: 'hi' | 'en') {
  const place = placeLabel(r, lang)
  // A GPS report away from every known landmark: say how far, rather than "near".
  const km = r.nearKm ?? 0
  if (km > 1) {
    const d = km.toFixed(1)
    return lang === 'hi' ? `${place} से ${d} कि.मी., ${describe(r, 'hi')}` : `${describe(r, 'en')}, ${d} km from ${place}`.replace(/^./, (c) => c.toUpperCase())
  }
  return lang === 'hi' ? `${place} के पास, ${describe(r, 'hi')}` : `${describe(r, 'en')} near ${place}`.replace(/^./, (c) => c.toUpperCase())
}

export function StockStrip({ pickup, flash }: { pickup: Pickup; flash?: boolean }) {
  const { t, pick } = useLang()
  return (
    <div className={`stock${flash ? ' stock-flash' : ''}`} aria-label={`${t('blankets')}: ${pickup.stock} / ${pickup.capacity}`}>
      <div className="stock-label">
        <PixelIcon name="bundle" size={14} />
        <span>
          {t('blankets')} · {pick(pickup.name)}
        </span>
      </div>
      <div className="stock-cells" aria-hidden="true">
        {Array.from({ length: pickup.capacity }, (_, i) => (
          <i key={i} className={i < pickup.stock ? 'full' : 'empty'} />
        ))}
      </div>
      <span className="stock-num num">{pickup.stock}</span>
    </div>
  )
}

/**
 * Google Maps directions to a point. On a phone this opens the Google Maps app straight
 * into turn-by-turn navigation (dir_action=navigate); on a laptop it opens the route.
 * Under 1.5 km it walks, otherwise it drives.
 */
export function googleNavUrl(to: LatLng, from?: LatLng) {
  const p = new URLSearchParams({ api: '1', destination: `${to.lat.toFixed(6)},${to.lng.toFixed(6)}`, dir_action: 'navigate' })
  if (from) {
    const km = distanceKm(from, to)
    p.set('travelmode', km < 1.5 ? 'walking' : 'driving')
  }
  return `https://www.google.com/maps/dir/?${p}`
}

export const googleViewUrl = (at: LatLng) => `https://www.google.com/maps/search/?api=1&query=${at.lat.toFixed(6)},${at.lng.toFixed(6)}`

export function NavButton({ to, from, label, variant = 'primary', sub }: { to: LatLng; from?: LatLng; label: string; variant?: 'primary' | 'ghost'; sub?: ReactNode }) {
  const { t } = useLang()
  return (
    <a className={`btn btn-nav btn-nav-${variant}`} href={googleNavUrl(to, from)} target="_blank" rel="noreferrer">
      <PixelIcon name="pin" size={16} />
      <span className="btn-nav-text">
        {label}
        <span className="btn-sub">{sub ?? t('inGoogleMaps')}</span>
      </span>
    </a>
  )
}

/**
 * Time-to-danger meter: twelve pixel cells that drain as the estimated window runs out.
 * The number drives the order of rescues; the label keeps it honest as an estimate.
 */
export function RiskMeter({ r, now, compact, slim }: { r: Pick<Rescue, 'createdAt' | 'windowMin' | 'medical' | 'feelsC'>; now: number; compact?: boolean; slim?: boolean }) {
  const { lang, t } = useLang()
  const weather = useWeather()
  const left = minutesLeft(r, now)
  const frac = r.medical || r.windowMin <= 0 ? 0 : Math.max(0, Math.min(1, left / r.windowMin))
  const level = r.medical || left <= 0 ? 'out' : frac < 0.34 ? 'low' : 'ok'
  const text = r.medical ? t('dangerNow') : left <= 0 ? t('dangerPassed') : `~${fmtWindow(left, lang)} ${t('dangerIn')}`
  if (compact) return <span className={`risk-compact risk-${level} num`}>{r.medical ? '112' : left <= 0 ? '!' : fmtWindow(left, lang)}</span>
  const toSunrise = (weather.sunrise - now) / 60_000
  return (
    <div className={`risk risk-${level}`} role="group" aria-label={text}>
      <div className="risk-head">
        <span className="risk-text">{text}</span>
      </div>
      <div className="risk-cells" aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => (
          <i key={i} className={i < Math.ceil(frac * 12) ? 'on' : ''} />
        ))}
      </div>
      {slim ? <p className="risk-sub">{t('riskNote')}</p> : <p className="risk-sub">
        {t('feelsLike')} <span className="num">{r.feelsC}°C</span>
        {/* Only at night: in the daytime the next sunrise is tomorrow and the number misleads. */}
        {toSunrise > 0 && toSunrise < 14 * 60 && (
          <>
            {' · '}
            {t('sunriseIn')} <span className="num">{fmtWindow(toSunrise, lang)}</span>
          </>
        )}
        {' · '}
        {t('riskNote')}
      </p>}
    </div>
  )
}

/** The working behind the number, for the control room and the pitch. */
export function RiskBreakdown({ r }: { r: Pick<Rescue, 'tempC' | 'windKmh' | 'who' | 'noBlanket' | 'medical' | 'windowMin'> }) {
  const { lang, t } = useLang()
  const k = riskWindow({ tempC: r.tempC, windKmh: r.windKmh, who: r.who, noBlanket: r.noBlanket, medical: r.medical })
  return (
    <details className="risk-why">
      <summary>{t('riskModel')}</summary>
      <ol>
        <li>
          <span className="num">{r.tempC}°C</span>, {t('wind')} <span className="num">{r.windKmh} km/h</span> → {t('feelsLike')} <span className="num">{k.feelsC}°C</span>
        </li>
        <li>
          {t('baseWindow')}: <span className="num">{fmtWindow(k.baseMin, lang)}</span>
        </li>
        {k.factors.map((f) => (
          <li key={f.key}>
            {t(f.key)} <span className="num">×{f.x}</span>
          </li>
        ))}
        <li className="risk-why-total">
          {r.medical ? t('medicalNoWindow') : <>{t('windowTotal')}: <span className="num">{fmtWindow(r.windowMin, lang)}</span></>}
        </li>
      </ol>
      <p>{t('riskNote')}</p>
    </details>
  )
}

export function SimNote() {
  const { t } = useLang()
  return <p className="sim-note">{t('demoData')}</p>
}
