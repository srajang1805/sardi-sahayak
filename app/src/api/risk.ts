import type { Urgency, Who } from './types'

/**
 * Time-to-danger: a priority estimate of how long someone can stay out tonight before the
 * cold becomes seriously risky. It is a triage heuristic for ordering rescues, NOT a
 * medical prediction, and the screens say so.
 *
 * 1. Feels-like temperature from air temperature and wind (the 2001 wind-chill index used
 *    by Environment Canada and the US NWS, applied only at or below 10 °C with wind of
 *    4.8 km/h or more).
 * 2. A base window that doubles for every 4 °C warmer: 1 hour at 2 °C, 2 hours at 6 °C,
 *    4 hours at 10 °C, clamped to between 30 minutes and 8 hours.
 * 3. Shortened for the people most at risk: elderly or a child ×0.6, a family ×0.75,
 *    no blanket ×0.6. A medical emergency has no window at all: 112 comes first.
 * 4. Never below 10 minutes, so the number stays meaningful.
 */

export interface RiskInput {
  tempC: number
  windKmh: number
  who: Who
  noBlanket: boolean
  medical: boolean
}

export type RiskFactor = { key: 'who_elder' | 'who_child' | 'who_family' | 'factor_noBlanket'; x: number }

export interface Risk {
  feelsC: number
  baseMin: number
  factors: RiskFactor[]
  /** Minutes from the report until serious cold risk; 0 for a medical emergency. */
  windowMin: number
}

export function windChill(tempC: number, windKmh: number) {
  if (tempC > 10 || windKmh < 4.8) return tempC
  const p = windKmh ** 0.16
  return 13.12 + 0.6215 * tempC - 11.37 * p + 0.3965 * tempC * p
}

const WHO_FACTOR: Partial<Record<Who, RiskFactor>> = {
  elder: { key: 'who_elder', x: 0.6 },
  child: { key: 'who_child', x: 0.6 },
  family: { key: 'who_family', x: 0.75 },
}

export function riskWindow(i: RiskInput): Risk {
  const feelsC = Math.round(windChill(i.tempC, i.windKmh) * 10) / 10
  const baseMin = Math.round(Math.min(480, Math.max(30, 60 * 2 ** ((feelsC - 2) / 4))))
  const factors: RiskFactor[] = []
  const who = WHO_FACTOR[i.who]
  if (who) factors.push(who)
  if (i.noBlanket) factors.push({ key: 'factor_noBlanket', x: 0.6 })
  if (i.medical) return { feelsC, baseMin, factors, windowMin: 0 }
  const windowMin = Math.max(10, Math.round(factors.reduce((m, f) => m * f.x, baseMin)))
  return { feelsC, baseMin, factors, windowMin }
}

/** Minutes left of the window, counted from the report. Negative once it has passed. */
export const minutesLeft = (r: { createdAt: number; windowMin: number }, now = Date.now()) =>
  r.windowMin - (now - r.createdAt) / 60_000

/** Urgency follows the window: under an hour is critical, under three hours urgent. */
export function urgencyFromWindow(windowMin: number, medical: boolean): Urgency {
  if (medical || windowMin <= 60) return 3
  if (windowMin <= 180) return 2
  return 1
}

/** "38 min", "2 h 10 min" */
export function fmtWindow(min: number, lang: 'hi' | 'en') {
  const m = Math.max(0, Math.round(min))
  const h = Math.floor(m / 60)
  const r = m % 60
  if (lang === 'hi') return h ? `${h} घं ${r} मि` : `${r} मिनट`
  return h ? `${h} h ${r} min` : `${r} min`
}
