import { findLandmark } from './places'
import type { Landmark, Who } from './types'

/**
 * Stand-in for the Strands agent on Bedrock. It reads the same fields the real agent's
 * extract tool returns (place, how many, who, blanket), so the screens don't change when
 * the backend arrives. Rule-based on purpose: it runs offline in the browser.
 */
export interface Extracted {
  landmark?: Landmark
  people: number
  /** How many of them are children (0 when none were mentioned). */
  children: number
  who: Who
  noBlanket: boolean
  /** Words that point to a medical emergency rather than just cold. */
  medical: boolean
  /** The reporter said they are hungry or have had nothing to eat. */
  hungry: boolean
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
const CHILD_WORDS = ['bachch', 'bacch', 'baccha', 'बच्च', 'child', 'kid']
// A grown-up with the children, named but not counted: "teen bachche aur unki maa" is 4 people.
const COMPANIONS = [
  'maa', 'mummy', 'mother', 'papa', 'pita', 'father', 'aurat', 'aadmi', 'mahila', 'parents',
  'माँ', 'मां', 'मम्मी', 'पापा', 'पिता', 'औरत', 'आदमी', 'महिला',
]

const EMERGENCY = [
  'behosh', 'बेहोश', 'unconscious', 'not moving', 'hil nahi', 'hil nahin', 'हिल नहीं', 'saans nahi', 'saans nahin', 'सांस नहीं', 'साँस नहीं',
  'not breathing', 'khoon', 'खून', 'bleeding', 'ambulance', 'एम्बुलेंस', 'एंबुलेंस', 'haalat kharab', 'halat kharab', 'हालत खराब', 'हालत ख़राब',
  'mar gaya', 'मर गया', 'dead', 'seizure', 'daura', 'दौरा', 'जवाब नहीं दे', 'jawab nahi de',
]

const HUNGRY = [
  'bhookh', 'bhook', 'bhukh', 'bhukhe', 'bhooke', 'भूख', 'भूखे', 'भूखा', 'भूखी', 'khana nahi', 'khana nahin', 'खाना नहीं', 'कुछ खाया नहीं',
  'kuch khaya nahi', 'khana chahiye', 'खाना चाहिए', 'hungry', 'no food', 'need food', 'nothing to eat',
]

export function extract(raw: string): Extracted {
  const t = ` ${raw.toLowerCase().replace(/[।,.!?]/g, ' ')} `
  const landmark = findLandmark(raw)

  const tokens = t.split(/\s+/).filter(Boolean)
  // Add up every counted group: "do bachche aur ek aadmi" is 3, with 2 of them children.
  let counted = 0
  let children = 0
  for (let i = 0; i < tokens.length - 1; i++) {
    const n = /^[1-9]$/.test(tokens[i]) ? Number(tokens[i]) : NUMBERS[tokens[i]]
    if (!n) continue
    // Allow one word in between ("do chhote bachche"), but not another number: in
    // "madad kar do, ek aadmi" the count belongs to "ek", and "do" is the verb.
    const ahead = tokens.slice(i + 1, i + 3)
    const stop = ahead.findIndex((w) => /^[1-9]$/.test(w) || w in NUMBERS)
    const person = (stop < 0 ? ahead : ahead.slice(0, stop)).find((w) => PERSON_WORDS.some((p) => w.startsWith(p)))
    if (!person) continue
    counted += n
    if (CHILD_WORDS.some((c) => person.startsWith(c))) children += n
    i += 1
  }
  const kids = children > 0 || has(t, CHILD_WORDS)
  const companion = tokens.some((w) => COMPANIONS.includes(w))
  let people = Math.max(1, counted)
  // Counted children plus a parent who was named but not counted.
  if (children > 0 && companion && children === counted) people += 1

  let who: Who = 'adult'
  if (has(t, ['buzurg', 'bujurg', 'बुज़ुर्ग', 'बुजुर्ग', 'बूढ़', 'budh', 'old ', 'elderly', 'dada', 'दादा', 'अम्मा', 'amma'])) who = 'elder'
  else if (kids) who = 'child'
  else if (has(t, ['parivar', 'परिवार', 'family', 'aurat aur', 'औरत और'])) who = 'family'
  // A family, or a child with a parent, is never one person.
  const group = has(t, ['parivar', 'परिवार', 'family']) || (kids && companion)
  if ((who === 'family' || group) && people < 2) people = 2
  if (kids && children === 0) children = who === 'child' && !group ? people : 1

  const noBlanket = has(t, ['kambal nahi', 'kambal nahin', 'कंबल नहीं', 'कम्बल नहीं', 'bina kambal', 'बिना कंबल', 'no blanket', 'without blanket'])
  const medical = has(t, EMERGENCY)

  const hungry = has(t, HUNGRY)

  return { landmark, people, children: Math.min(children, people), who, noBlanket, medical, hungry }
}

// Hindi nouns change for more than one (1 बच्चा, 3 बच्चे), and again before के लिए, के पास
// and the like (1 बच्चे के लिए, 3 बच्चों के लिए). Forms: [one, many, one before के, many before के].
type Forms = [string, string, string, string]
const HI: Record<'elder' | 'child' | 'adult' | 'big', Forms> = {
  elder: ['बुज़ुर्ग', 'बुज़ुर्ग', 'बुज़ुर्ग', 'बुज़ुर्गों'],
  child: ['बच्चा', 'बच्चे', 'बच्चे', 'बच्चों'],
  adult: ['व्यक्ति', 'लोग', 'व्यक्ति', 'लोगों'],
  big: ['बड़ा', 'बड़े', 'बड़े', 'बड़ों'],
}
const hi = (n: number, w: keyof typeof HI, before: boolean) => `${n} ${HI[w][(n === 1 ? 0 : 1) + (before ? 2 : 0)]}`

/** Who needs help, in words. `beforeKe`: the Hindi is followed by के लिए / के पास. */
export function describe(e: { people: number; who: Who; children?: number }, lang: 'hi' | 'en', beforeKe = false): string {
  const n = e.people
  const kids = e.children ?? 0
  // Children with grown-ups: say both, "3 बच्चे और 1 बड़ा".
  if (e.who === 'child' && kids > 0 && kids < n) {
    const big = n - kids
    if (lang === 'hi') return `${hi(kids, 'child', beforeKe)} और ${hi(big, 'big', beforeKe)}`
    return `${kids} ${kids === 1 ? 'child' : 'children'} and ${big} ${big === 1 ? 'adult' : 'adults'}`
  }
  if (lang === 'hi') return e.who === 'family' ? `${n} लोगों ${beforeKe ? 'के' : 'का'} परिवार` : hi(n, e.who, beforeKe)
  if (e.who === 'family') return `a family of ${n}`
  if (e.who === 'elder') return n === 1 ? '1 elderly person' : `${n} elderly people`
  if (e.who === 'child') return n === 1 ? '1 child' : `${n} children`
  return n === 1 ? '1 person' : `${n} people`
}
