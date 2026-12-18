import { GeoPlacesClient, SearchTextCommand } from '@aws-sdk/client-geo-places'
import type { FoundPlace } from '../src/api/core'
import { placeWords, resembles } from '../src/api/places'

/**
 * Amazon Location Service, for places that aren't on the app's landmark list: "Lajpat Nagar",
 * "सरोजिनी नगर मार्केट", "Okhla mandi", even misspelled. Only the words that might name a place
 * are searched, only inside Delhi, and a result counts only if its name resembles those words,
 * so "ek aadmi so raha hai" never turns into some shop on the map.
 */
const geo = new GeoPlacesClient({ region: 'ap-southeast-2' })
/** Delhi NCT, roughly: west, south, east, north. */
const DELHI_BOX = [76.83, 28.4, 77.35, 28.89]
const cache = new Map<string, FoundPlace | null>()

/** "KAROL BAGH METRO STATION" → "Karol Bagh Metro Station" */
const tidy = (s: string) => (s === s.toUpperCase() && /[A-Z]/.test(s) ? s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : s)

/** "लाजपत नगर (Lajpat Nagar), दिल्ली, भारत" → { hi: 'लाजपत नगर', en: 'Lajpat Nagar' } */
function nameOf(title: string): { hi: string; en: string } {
  const named = rawName(title)
  return { hi: tidy(named.hi), en: tidy(named.en) }
}
function rawName(title: string): { hi: string; en: string } {
  const first = title.split(',')[0].trim()
  const m = first.match(/^(.*?)\s*\(([^)]*)\)\s*$/)
  if (!m) return { hi: first, en: first }
  const [a, b] = [m[1].trim(), m[2].trim()]
  const deva = (s: string) => /[ऀ-ॿ]/.test(s)
  if (deva(b) && !deva(a)) return { en: a, hi: b }
  if (deva(a) && !deva(b)) return { en: b, hi: a }
  return { hi: a, en: a }
}

export async function searchDelhi(text: string): Promise<FoundPlace | null> {
  const words = placeWords(text)
  if (!words) return null
  if (cache.has(words)) return cache.get(words)!
  let found: FoundPlace | null = null
  try {
    const out = await geo.send(
      // Asked in Hindi, the result carries both names: "लाजपत नगर (Lajpat Nagar)".
      new SearchTextCommand({ QueryText: words, MaxResults: 3, Language: 'hi', Filter: { IncludeCountries: ['IND'], BoundingBox: DELHI_BOX } }),
      { abortSignal: AbortSignal.timeout(2500) },
    )
    const hit = out.ResultItems?.find((r) => r.Title && r.Position && resembles(words, r.Title))
    if (hit?.Title && hit.Position) found = { name: nameOf(hit.Title), at: { lat: hit.Position[1], lng: hit.Position[0] } }
  } catch (err) {
    console.warn('place search failed', err)
    return null // not cached: try again next time
  }
  if (cache.size > 500) cache.clear()
  cache.set(words, found)
  return found
}
