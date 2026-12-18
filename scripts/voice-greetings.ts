// Records Sahayak's greetings with Amazon Polly (Kiara, generative) into public/voice/, so a
// call answers at once. Run after editing src/api/greetings.ts: npm run voice:greetings
import { writeFileSync } from 'node:fs'
import { PollyClient, SynthesizeSpeechCommand } from '@aws-sdk/client-polly'
import { ASK_LANG, GREETINGS, textHash } from '../src/api/greetings'

const polly = new PollyClient({ region: 'ap-southeast-2' })
const made: Record<string, string> = {}

const ask = await polly.send(
  new SynthesizeSpeechCommand({ Engine: 'generative', VoiceId: 'Kiara', LanguageCode: 'en-IN', OutputFormat: 'mp3', Text: ASK_LANG }),
)
const askAudio = await ask.AudioStream!.transformToByteArray()
writeFileSync('public/voice/ask-lang.mp3', askAudio)
made.ask = textHash(ASK_LANG)
console.log('ask-lang.mp3', askAudio.length, 'bytes')

for (const mode of ['report', 'bed'] as const) {
  for (const lang of ['hi', 'en'] as const) {
    const text = GREETINGS[mode][lang]
    const out = await polly.send(
      new SynthesizeSpeechCommand({
        Engine: 'generative',
        VoiceId: 'Kiara',
        LanguageCode: lang === 'hi' ? 'hi-IN' : 'en-IN',
        OutputFormat: 'mp3',
        Text: text,
      }),
    )
    const audio = await out.AudioStream!.transformToByteArray()
    writeFileSync(`public/voice/greet-${mode}-${lang}.mp3`, audio)
    made[`${mode}-${lang}`] = textHash(text)
    console.log(`greet-${mode}-${lang}.mp3`, audio.length, 'bytes')
  }
}
writeFileSync('src/api/greeting-audio.json', JSON.stringify(made, null, 2) + '\n')
