/** Shared words for the two theme mock pages. The facts match the real app; only the look differs. */
export const C = {
  name: { hi: 'सर्दी सहायक', en: 'Sardi Sahayak' },
  open: { hi: 'ऐप खोलें', en: 'Open the app' },
  other: { hi: 'English', en: 'हिंदी' },
  sub: {
    hi: 'दिल्ली की ठंडी रातों के लिए हिंदी वॉइस लाइन। ठंड में किसी को बाहर देखें तो बोलकर बताइए वो कहाँ हैं। कंबल वाला सबसे पास का स्वयंसेवक निकल पड़ता है।',
    en: 'A Hindi voice line for Delhi’s cold nights. See someone out in the cold, say where they are, and the nearest volunteer with a blanket sets off.',
  },
  steps: [
    { t: { hi: 'बोलकर बताइए', en: 'Say where' }, d: { hi: 'हिंदी में बोलिए या लिखिए। जगह, कितने लोग, कंबल है या नहीं।', en: 'Speak or type in Hindi: the place, how many people, whether they have a blanket.' } },
    { t: { hi: 'सबसे पास वाला निकले', en: 'The nearest one goes' }, d: { hi: 'कंबल वाले सबसे पास के स्वयंसेवक को अलर्ट जाता है। कोई न उठाए तो अगले को।', en: 'The nearest volunteer with a blanket is alerted. No answer, and it moves to the next.' } },
    { t: { hi: 'समय गिनता है', en: 'The clock counts' }, d: { hi: 'तापमान, हवा और व्यक्ति से अंदाज़ा कि ठंड कब खतरनाक होगी। सबसे कम समय वाला पहले।', en: 'Temperature, wind and who it is give an estimate of when the cold turns dangerous. Least time goes first.' } },
    { t: { hi: 'कंबल या बिस्तर', en: 'A blanket or a bed' }, d: { hi: 'स्वयंसेवक कंबल देता है या रैन बसेरे तक ले जाता है, और नतीजा दर्ज होता है।', en: 'The volunteer hands over a blanket or walks them to a night shelter, and the outcome is recorded.' } },
  ],
  card: {
    place: { hi: 'कश्मीरी गेट के पास 2 लोग', en: '2 people near Kashmere Gate' },
    state: { hi: 'रास्ते में', en: 'On the way' },
    who: { hi: 'ओजस · 1.6 km · ~20 मिनट पैदल', en: 'Ojas · 1.6 km · ~20 min walk' },
    risk: { hi: '~31 मिनट में ठंड खतरनाक', en: '~31 min to serious cold risk' },
    feels: { hi: 'महसूस 1.7°C · अंदाज़ा है, डॉक्टरी सलाह नहीं', en: 'Feels like 1.7°C · An estimate, not medical advice' },
  },
  demo: { hi: 'डेमो दृश्य', en: 'Demo scene' },
  foot: { hi: 'टीम हाजमोला · WeMakeDevs Winter Hacks with AWS', en: 'Team Hajmola · WeMakeDevs Winter Hacks with AWS' },
}
