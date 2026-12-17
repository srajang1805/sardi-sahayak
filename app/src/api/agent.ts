import { LANDMARKS } from './seed'
import type { Bilingual, Landmark, Urgency, Who } from './types'

/**
 * Stand-in for the Strands agent on Bedrock. It reads the same fields the real agent's
 * extract tool returns (place, how many, who, blanket), so the screens don't change when
 * the backend arrives. Rule-based on purpose: it runs offline in the browser.
 */
export interface Extracted {
  landmark?: Landmark
  people: number
  who: Who
  noBlanket: boolean
  needsBed: boolean
}

const has = (t: string, words: string[]) => words.some((w) => t.includes(w))

const NUMBER_WORDS: [string[], number][] = [
  [['ek ', 'एक', 'one '], 1],
  [['do ', 'दो', 'two '], 2],
  [['teen', 'तीन', 'three'], 3],
  [['char ', 'चार', 'four'], 4],
  [['paanch', 'पांच', 'पाँच', 'five'], 5],
]

export function extract(raw: string): Extracted {
  const t = ` ${raw.toLowerCase().replace(/[।,.!?]/g, ' ')} `
  const landmark = LANDMARKS.find((l) => l.aliases.some((a) => t.includes(a.toLowerCase())))

  let people = 1
  const digit = t.match(/\b([1-9])\b/)
  if (digit) people = Number(digit[1])
  else {
    for (const [words, n] of NUMBER_WORDS) {
      if (has(t, words)) {
        people = n
        break
      }
    }
  }

  let who: Who = 'adult'
  if (has(t, ['buzurg', 'bujurg', 'बुज़ुर्ग', 'बुजुर्ग', 'बूढ़', 'budh', 'old ', 'elderly', 'dada', 'दादा', 'अम्मा', 'amma'])) who = 'elder'
  else if (has(t, ['bachch', 'baccha', 'बच्च', 'child', 'kid'])) who = 'child'
  else if (has(t, ['parivar', 'परिवार', 'family', 'aurat aur', 'औरत और'])) who = 'family'
  if (who === 'family' && people < 2) people = 2

  const noBlanket = has(t, ['kambal nahi', 'kambal nahin', 'कंबल नहीं', 'कम्बल नहीं', 'bina kambal', 'बिना कंबल', 'no blanket', 'without blanket'])
  const needsBed = has(t, ['mujhe', 'मुझे', 'rehne', 'रहने', 'sone ki jagah', 'सोने की जगह', 'रैन बसेरा', 'rain basera', 'i need', 'bed'])

  return { landmark, people, who, noBlanket, needsBed }
}

export function urgencyOf(e: Extracted, tempC: number): Urgency {
  // One point each for a vulnerable person, no blanket, and a night under 5 °C.
  let score = 0
  if (e.who === 'elder' || e.who === 'child' || e.who === 'family') score++
  if (e.noBlanket) score++
  if (tempC < 5) score++
  return Math.max(1, score) as Urgency
}

const WHO_TEXT: Record<Who, Bilingual> = {
  elder: { hi: 'बुज़ुर्ग', en: 'elderly' },
  child: { hi: 'बच्चा', en: 'child' },
  adult: { hi: 'व्यक्ति', en: 'person' },
  family: { hi: 'परिवार', en: 'family' },
}

export function describe(e: { people: number; who: Who }, lang: 'hi' | 'en'): string {
  const w = WHO_TEXT[e.who][lang]
  if (lang === 'hi') return `${e.people} ${w}`
  const n = e.people
  if (e.who === 'family') return `a family of ${n}`
  if (e.who === 'elder') return n === 1 ? '1 elderly person' : `${n} elderly people`
  if (e.who === 'child') return n === 1 ? '1 child' : `${n} children`
  return n === 1 ? '1 person' : `${n} people`
}
