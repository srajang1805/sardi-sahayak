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
  /** Words that point to a medical emergency rather than just cold. */
  medical: boolean
}

const has = (t: string, words: string[]) => words.some((w) => t.includes(w))

const NUMBERS: Record<string, number> = {
  ek: 1, एक: 1, one: 1, a: 1,
  do: 2, दो: 2, two: 2,
  teen: 3, तीन: 3, three: 3,
  char: 4, chaar: 4, चार: 4, four: 4,
  paanch: 5, panch: 5, पांच: 5, पाँच: 5, five: 5,
}
// A number only counts people when a person word follows it, so "madad kar do" stays 1.
const PERSON_WORDS = [
  'log', 'aadmi', 'admi', 'aurat', 'mahila', 'bachch', 'bacch', 'buzurg', 'bujurg', 'budh', 'ladk', 'insaan', 'vyakti', 'parivar',
  'लोग', 'आदमी', 'औरत', 'महिला', 'बच्च', 'बुज़ुर्ग', 'बुजुर्ग', 'बूढ़', 'लड़क', 'इंसान', 'व्यक्ति', 'परिवार',
  'people', 'person', 'men', 'man', 'women', 'woman', 'kid', 'child', 'elder', 'old', 'famil',
]
const EMERGENCY = [
  'behosh', 'बेहोश', 'unconscious', 'not moving', 'hil nahi', 'hil nahin', 'हिल नहीं', 'saans nahi', 'saans nahin', 'सांस नहीं', 'साँस नहीं',
  'not breathing', 'khoon', 'खून', 'bleeding', 'ambulance', 'एम्बुलेंस', 'एंबुलेंस', 'haalat kharab', 'halat kharab', 'हालत खराब', 'हालत ख़राब',
  'mar gaya', 'मर गया', 'dead', 'seizure', 'daura', 'दौरा', 'जवाब नहीं दे', 'jawab nahi de',
]

export function extract(raw: string): Extracted {
  const t = ` ${raw.toLowerCase().replace(/[।,.!?]/g, ' ')} `
  const landmark = LANDMARKS.find((l) => l.aliases.some((a) => t.includes(a.toLowerCase())))

  const tokens = t.split(/\s+/).filter(Boolean)
  let people = 1
  for (let i = 0; i < tokens.length - 1; i++) {
    const n = /^[1-9]$/.test(tokens[i]) ? Number(tokens[i]) : NUMBERS[tokens[i]]
    // Allow one word in between: "do chhote bachche", "teen bujurg log".
    const next = tokens.slice(i + 1, i + 3)
    if (n && next.some((w) => PERSON_WORDS.some((p) => w.startsWith(p)))) {
      people = Math.max(people, n)
      break
    }
  }

  let who: Who = 'adult'
  if (has(t, ['buzurg', 'bujurg', 'बुज़ुर्ग', 'बुजुर्ग', 'बूढ़', 'budh', 'old ', 'elderly', 'dada', 'दादा', 'अम्मा', 'amma'])) who = 'elder'
  else if (has(t, ['bachch', 'baccha', 'बच्च', 'child', 'kid'])) who = 'child'
  else if (has(t, ['parivar', 'परिवार', 'family', 'aurat aur', 'औरत और'])) who = 'family'
  if (who === 'family' && people < 2) people = 2

  const noBlanket = has(t, ['kambal nahi', 'kambal nahin', 'कंबल नहीं', 'कम्बल नहीं', 'bina kambal', 'बिना कंबल', 'no blanket', 'without blanket'])
  const medical = has(t, EMERGENCY)

  return { landmark, people, who, noBlanket, medical }
}

export function urgencyOf(e: Extracted, tempC: number): Urgency {
  if (e.medical) return 3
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
