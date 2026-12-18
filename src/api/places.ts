import { LANDMARKS } from './seed'
import type { Landmark } from './types'

/**
 * Finding the place in what a caller said, when the spelling or the speech recogniser gets it
 * a little wrong: "kashmiri get", "nijamudin", "a ims", "चाँदनी चौक". Names are compared after
 * folding the usual Hinglish spelling variants together, with a small edit distance allowed.
 */

/** Fold spelling variants: aa/a, ee/i, oo/u, z/j, w/v, ph/f, sh/s, kh/k, doubled letters… */
function foldLatin(w: string): string {
  let s = w
    .replace(/ph/g, 'f')
    .replace(/sh/g, 's')
    .replace(/q/g, 'k')
    .replace(/x/g, 'ks')
    .replace(/z/g, 'j')
    .replace(/w/g, 'v')
    .replace(/ee|ea/g, 'i')
    .replace(/oo|ou/g, 'u')
    .replace(/y$/g, 'i')
  // An h after a consonant is aspiration, often dropped or added when spelling Hindi.
  s = s.replace(/([^aeiouh])h/g, '$1')
  // Doubled letters, and doubled vowels such as "aa", count once.
  s = s.replace(/(.)\1+/g, '$1')
  return s
}

/** Fold Devanagari variants: nukta, chandrabindu, and the visarga-like marks. */
const foldDeva = (w: string) => w.replace(/़/g, '').replace(/ँ/g, 'ं')

export function normalise(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\p{Script=Devanagari}]+/gu, ' ')
    .split(' ')
    .filter(Boolean)
    .map((w) => (/[a-z]/.test(w) ? foldLatin(w) : foldDeva(w)))
    .join(' ')
}

/** Edit distance with swaps of neighbouring letters counted once. */
export function editDistance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  }
  return d[a.length][b.length]
}

/** How many mistakes a name of this length may carry and still count. Short names must be exact. */
const allowed = (len: number) => (len <= 3 ? 0 : len <= 5 ? 1 : len <= 9 ? 2 : 3)

const FOLDED = LANDMARKS.flatMap((lm) => lm.aliases.map((a) => ({ lm, words: normalise(a).split(' ').length, joined: normalise(a).replace(/ /g, '') })))

/** The known landmark the caller named, allowing small spelling and speech mistakes. */
export function findLandmark(text: string): Landmark | undefined {
  const tokens = normalise(text).split(' ').filter(Boolean)
  let best: { lm: Landmark; score: number } | undefined
  for (const { lm, words, joined } of FOLDED) {
    const limit = allowed(joined.length)
    for (let i = 0; i < tokens.length; i++) {
      // The name as said, and the name split or run together by the recogniser ("a ims", "kashmiregate").
      for (const k of new Set([words, words + 1, Math.max(1, words - 1)])) {
        if (i + k > tokens.length) continue
        const said = tokens.slice(i, i + k).join('')
        if (Math.abs(said.length - joined.length) > limit) continue
        const dist = editDistance(said, joined)
        if (dist > limit) continue
        const score = dist / joined.length
        if (!best || score < best.score) best = { lm, score }
      }
    }
  }
  return best?.lm
}

// Words that describe the people, the cold or the call, never the place. What is left after
// removing them is what gets searched on the map.
const FILLER = new Set(
  normalise(
    `ek do teen char chaar paanch panch 1 2 3 4 5 aadmi admi aurat mahila log logon bachcha bachche bachchon bacche baccha buzurg bujurg budha budhi
    ladka ladki insaan vyakti parivar maa papa pita mummy unki unka unke uski uska uske inki inka inke koi kuch sab
    so soya soye soyi sota soti sote raha rahi rahe hai hain tha thi the ho hua hui hue gaya gayi gaye pada padi pade baitha baithe baithi leta lete leti
    kambal kambalon razai rajai chadar bina nahi nahin na hai thand thandi thanda sardi bahut zyada jyada kaanp kaamp
    bhookh bhook bhukh bhooka bhooke bhookha bhookhe bhukhe khana khaana pani paani madad help please jaldi abhi turant
    ke ki ka ko se me mein par pe paas pass neeche niche nichay upar bahar andar samne saamne peeche piche taraf side wala wali wale
    aur ya bhi toh to hi lekin magar kyunki dekha dekhi dekhe maine humne main hum aap mujhe hume
    road sadak footpath fut path raste rasta gali kinare kone corner pul flyover bridge
    behosh khoon bimar beemar hilna hil saans kar karo kardo kijiye dijiye chahiye chaiye bhejo bhejiye dekho lagta laga lag
    a an the is are was near under outside inside at in on of with and or someone person people man men woman women child children old elderly
    family sleeping sleeping lying sitting blanket blankets no not cold freezing hungry food need needs there here
    एक दो तीन चार पाँच पांच आदमी औरत महिला लोग लोगों बच्चा बच्चे बच्चों बुज़ुर्ग बुजुर्ग बूढ़ा बूढ़ी लड़का लड़की इंसान व्यक्ति परिवार माँ मां पापा पिता उनकी उनका उनके कोई कुछ
    सो सोया सोए सोई रहा रही रहे है हैं था थी थे हो हुआ हुई पड़ा पड़ी पड़े बैठा बैठे बैठी लेटा लेटे लेटी
    कंबल कम्बल रज़ाई रजाई चादर बिना नहीं ना ठंड ठंडी ठंडा सर्दी बहुत ज़्यादा ज्यादा काँप
    भूख भूखा भूखे भूखी खाना पानी मदद जल्दी अभी तुरंत
    के की का को से में पर पे पास नीचे ऊपर बाहर अंदर सामने पीछे तरफ़ तरफ वाला वाली वाले और या भी तो ही लेकिन मगर देखा देखी देखे मैंने हमने मैं हम आप मुझे हमें
    सड़क फुटपाथ रास्ते रास्ता गली किनारे कोने पुल फ्लाईओवर बेहोश खून बीमार साँस सांस कर करो कीजिए दीजिए चाहिए भेजो भेजिए लगता लग`,
  ).split(' '),
)

/** The words that might name a place, or '' when nothing is left. */
export function placeWords(text: string): string {
  const kept = text
    .toLowerCase()
    .replace(/[^a-z0-9\p{Script=Devanagari}]+/gu, ' ')
    .split(' ')
    .filter((w) => w && !FILLER.has(normalise(w)))
  return kept.some((w) => w.length >= 3) ? kept.join(' ') : ''
}

// Kinds of place: a shared one ("nagar", "market") alone doesn't show the map found the right place.
const GENERIC = new Set(
  normalise(
    'nagar market gate metro station road marg chowk bagh mandir masjid gurudwara hospital park bazar bazaar colony vihar enclave mall school delhi new old india bharat dili dilli sector block phase ' +
      'नगर मार्केट गेट मेट्रो स्टेशन मार्ग चौक बाग मंदिर मस्जिद गुरुद्वारा अस्पताल पार्क बाज़ार बाजार कॉलोनी विहार दिल्ली नई पुरानी',
  ).split(' '),
)

/** Does a map result's name share a real word (not "nagar", "market") with what the caller said? */
export function resembles(said: string, title: string): boolean {
  const a = normalise(said).split(' ').filter((w) => w.length >= 3 && !GENERIC.has(w))
  const b = normalise(title).split(' ').filter((w) => w.length >= 3 && !GENERIC.has(w))
  return a.some((x) => b.some((y) => editDistance(x, y) <= allowed(Math.max(x.length, y.length)) || (x.length >= 4 && (y.startsWith(x) || x.startsWith(y)))))
}

