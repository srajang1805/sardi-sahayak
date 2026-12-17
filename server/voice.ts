import { PollyClient, SynthesizeSpeechCommand } from '@aws-sdk/client-polly'

/**
 * Sahayak's spoken replies: Amazon Polly's Kiara (generative), who speaks Hindi and Indian
 * English most like a person on a helpline. Kajal on the neural engine is the fallback.
 * Replies repeat a lot ("मदद भेज रहे हैं…"), so recent clips are kept in memory.
 */

const REGION = process.env.POLLY_REGION ?? 'ap-southeast-2'
const polly = new PollyClient({ region: REGION })

const cache = new Map<string, Uint8Array>()
const CACHE_MAX = 200

export async function speech(text: string, lang: 'hi' | 'en'): Promise<Uint8Array> {
  const key = `${lang}:${text}`
  const hit = cache.get(key)
  if (hit) return hit
  const say = (engine: 'generative' | 'neural') =>
    polly.send(
      new SynthesizeSpeechCommand({
        Engine: engine,
        VoiceId: engine === 'generative' ? 'Kiara' : 'Kajal',
        LanguageCode: lang === 'hi' ? 'hi-IN' : 'en-IN',
        OutputFormat: 'mp3',
        Text: text,
      }),
    )
  const out = await say('generative').catch((err) => {
    console.warn('generative voice failed, using neural', err)
    return say('neural')
  })
  if (!out.AudioStream) throw new Error('Polly returned no audio')
  const audio = await out.AudioStream.transformToByteArray()
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!)
  cache.set(key, audio)
  return audio
}

/**
 * Every Polly call is billed to the account and the site is public, so each caller gets a
 * small allowance: LIMIT clips a minute, counted per address in this server instance.
 */
const LIMIT = 20
const calls = new Map<string, number[]>()

export function allowed(who: string, now = Date.now()): boolean {
  const recent = (calls.get(who) ?? []).filter((t) => now - t < 60_000)
  if (recent.length >= LIMIT) {
    calls.set(who, recent)
    return false
  }
  recent.push(now)
  calls.set(who, recent)
  if (calls.size > 5000) calls.clear()
  return true
}
