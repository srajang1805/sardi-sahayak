import type { Bilingual } from './types'

/**
 * What Sahayak says when someone rings, for each kind of call. The recordings in
 * public/voice/ are made from these texts by `npm run voice:greetings`; GREETING_AUDIO
 * records which text each was made from, so an edited greeting is spoken live until re-recorded.
 */
export const GREETINGS: Record<'report' | 'bed', Bilingual> = {
  report: {
    hi: 'नमस्ते, आप सर्दी सहायक से बात कर रहे हैं, दिल्ली की ठंडी रातों की हेल्पलाइन। अगर आपने किसी को ठंड में बाहर सोते देखा है, तो नीचे का बटन दबाकर रखिए और बताइए: वो कहाँ हैं, कितने लोग हैं, और क्या उनके पास कंबल है। अगर आप उनके पास ही हैं, तो "सही जगह भेजें" बटन दबाकर उनकी सही GPS जगह भी भेज सकते हैं। हम पास के स्वयंसेवक को तुरंत खबर देंगे। आपका नाम या नंबर किसी को नहीं दिखेगा। अगर किसी की हालत गंभीर है, तो पहले 112 पर कॉल कीजिए।',
    en: "Hello, you've reached Sardi Sahayak, the helpline for Delhi's cold nights. If you've seen someone sleeping out in the cold, hold the button below and tell me where they are, how many people there are, and whether they have a blanket. If you're right next to them, you can also tap 'Send exact location' to share their exact GPS spot. We'll alert the nearest volunteer right away. Nobody sees your name or number. If someone is seriously unwell, call 112 first.",
  },
  bed: {
    hi: 'नमस्ते, आप सर्दी सहायक से बात कर रहे हैं, दिल्ली की ठंडी रातों की हेल्पलाइन। अगर आपको आज रात सोने की जगह चाहिए, तो नीचे का बटन दबाकर रखिए और बताइए कि आप अभी कहाँ हैं। हम आपको सबसे पास का रैन बसेरा और वहाँ तक का रास्ता बताएँगे।',
    en: "Hello, you've reached Sardi Sahayak, the helpline for Delhi's cold nights. If you need somewhere to sleep tonight, hold the button below and tell me where you are right now. We'll tell you the nearest night shelter and how to get there.",
  },
}

/** The first thing Sahayak says on every call, always in English: which language to talk in. */
export const ASK_LANG = 'Hello, this is Sardi Sahayak. Would you like to talk in Hindi or English?'

/** A short fingerprint of a text (FNV-1a), to tell whether a recording still matches it. */
export function textHash(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16)
}
