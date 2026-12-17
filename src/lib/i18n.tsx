import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { GREETINGS } from '../api/greetings'
import type { Bilingual, Lang } from '../api/types'

export const STRINGS = {
  appName: { hi: 'सर्दी सहायक', en: 'Sardi Sahayak' },
  switchTo: { hi: 'English में देखें', en: 'हिंदी में देखें' },
  tempSource: { hi: 'दिल्ली, अभी', en: 'Delhi, now' },
  coldNight: { hi: 'डेमो ठंडी रात', en: 'Demo cold night' },
  pinTitle: { hi: 'कंट्रोल रूम का PIN', en: 'Control room PIN' },
  pinBody: { hi: 'सटीक जगहें सिर्फ़ कोऑर्डिनेटर देख सकते हैं। अपना PIN डालिए।', en: 'Exact locations are for coordinators only. Enter your PIN.' },
  pinGo: { hi: 'खोलें', en: 'Open' },
  pinWrong: { hi: 'PIN सही नहीं है।', en: 'That PIN is not right.' },
  kohraNote: {
    hi: 'किनारों पर कोहरा: सबसे ज़रूरी बचाव का समय जितना कम बचा, उतना गहरा। कंबल या बिस्तर पहुँचते ही पिघलता है।',
    en: 'Frost on the edges: the less time the most urgent rescue has left, the deeper it reaches. It melts when a blanket or a bed arrives.',
  },
  coldNightLabel: { hi: 'डेमो ठंडी रात (4°C, हवा 12 km/h)', en: 'Demo cold night (4°C, wind 12 km/h)' },
  tempDemo: { hi: 'डेमो तापमान', en: 'demo temperature' },

  // reporter
  modeReport: { hi: 'किसी को ठंड में देखा', en: 'I saw someone in the cold' },
  modeBed: { hi: 'मुझे आज रात जगह चाहिए', en: 'I need a bed tonight' },
  holdToSpeak: { hi: 'दबाकर रखें और बोलें', en: 'Hold and speak' },
  listening: { hi: 'सुन रहे हैं… छोड़ें तो भेजें', en: 'Listening… release to send' },
  thinking: { hi: 'समझ रहे हैं…', en: 'Understanding…' },
  promptReport: { hi: 'बताइए कहाँ, कितने लोग, और क्या उनके पास कंबल है।', en: 'Say where, how many people, and whether they have a blanket.' },
  promptBed: { hi: 'बताइए आप अभी कहाँ हैं।', en: 'Say where you are right now.' },
  exampleReport: { hi: 'जैसे: "ITO फ्लाईओवर के नीचे एक बुज़ुर्ग सो रहे हैं, कंबल नहीं है"', en: 'For example: "ITO flyover ke neeche ek buzurg so rahe hain, kambal nahi hai"' },
  exampleBed: { hi: 'जैसे: "मैं निज़ामुद्दीन में हूँ, मुझे सोने की जगह चाहिए"', en: 'For example: "Main Nizamuddin mein hoon, mujhe sone ki jagah chahiye"' },
  connecting: { hi: 'सहायक से जोड़ रहे हैं…', en: 'Connecting you to Sahayak…' },
  connectingSub: { hi: 'आवाज़ तैयार हो रही है', en: 'Getting the voice ready' },
  greetListen: { hi: 'सुनें', en: 'Listen' },
  greetTapHint: { hi: 'आवाज़ के लिए स्क्रीन पर कहीं भी छुएँ', en: 'Touch anywhere on the screen to hear this' },
  speakingNow: { hi: 'बोल रहे हैं', en: 'speaking' },
  greetReport: GREETINGS.report,
  greetBed: GREETINGS.bed,
  typeInstead: { hi: 'बोल नहीं सकते? लिखें', en: "Can't speak? Type instead" },
  typePlaceholder: { hi: 'यहाँ लिखें…', en: 'Type here…' },
  send: { hi: 'भेजें', en: 'Send' },
  you: { hi: 'आप', en: 'You' },
  youAreHere: { hi: 'आप यहाँ हैं', en: 'You are here' },
  reportedSpot: { hi: 'आपकी बताई जगह', en: 'The spot you reported' },
  spotMap: { hi: 'बताई गई जगह का नक्शा', en: 'Map of the reported spot' },
  onTheWay: { hi: 'रास्ते में', en: 'on the way' },
  walkAway: { hi: 'पैदल', en: 'walk' },
  sahayak: { hi: 'सहायक', en: 'Sahayak' },
  noMic: { hi: 'इस ब्राउज़र में आवाज़ नहीं चलती, कृपया लिखें।', en: "Voice isn't available in this browser, so please type." },
  micDenied: { hi: 'माइक की अनुमति नहीं मिली। लिखकर भेजें या अनुमति दें।', en: 'Microphone permission was denied. Type instead, or allow the mic.' },
  heardNothing: { hi: 'कुछ सुनाई नहीं दिया। फिर से दबाकर बोलें।', en: "Didn't hear anything. Hold the button and try again." },
  yourRescue: { hi: 'आपकी रिपोर्ट', en: 'Your report' },
  newReport: { hi: 'नई रिपोर्ट', en: 'New report' },
  locOff: { hi: 'सही जगह भेजें (GPS)', en: 'Send exact location (GPS)' },
  locTurnOff: { hi: 'बंद करें', en: 'Turn off' },
  locAsking: { hi: 'GPS ढूँढ रहे हैं…', en: 'Finding GPS…' },
  locOk: { hi: 'GPS चालू', en: 'GPS on' },
  locDenied: { hi: 'GPS की अनुमति नहीं, जगह का नाम बोलें', en: 'GPS not allowed, so say a landmark' },
  locUnavailable: { hi: 'GPS नहीं मिला, जगह का नाम बोलें', en: 'No GPS here, so say a landmark' },
  gpsTag: { hi: 'GPS', en: 'GPS' },
  landmarkTag: { hi: 'जगह के नाम से अनुमान', en: 'Estimated from landmark' },
  navToPerson: { hi: 'उन तक रास्ता', en: 'Navigate to them' },
  navToShelter: { hi: 'रैन बसेरे तक रास्ता', en: 'Navigate to shelter' },
  navToBed: { hi: 'वहाँ तक रास्ता', en: 'Navigate there' },
  inGoogleMaps: { hi: 'Google Maps', en: 'Google Maps' },
  metres: { hi: 'मी.', en: 'm' },
  privacy: { hi: 'आपका नाम या नंबर स्वयंसेवकों को नहीं दिखता।', en: 'Volunteers never see your name or number.' },

  // states
  st_waiting: { hi: 'इंतज़ार', en: 'Waiting' },
  st_claimed: { hi: 'रास्ते में', en: 'On the way' },
  st_closed: { hi: 'पूरा हुआ', en: 'Closed' },
  st_escalated: { hi: 'कोऑर्डिनेटर को भेजा', en: 'Sent to coordinator' },
  u1: { hi: 'मदद चाहिए', en: 'Needs help' },
  u2: { hi: 'ज़रूरी', en: 'Urgent' },
  u3: { hi: 'बहुत ज़रूरी', en: 'Critical' },
  noBlanket: { hi: 'कंबल नहीं', en: 'No blanket' },
  alerted: { hi: 'खबर दी गई', en: 'Alerted' },
  nextIn: { hi: 'अगले को', en: 'Next in' },

  // volunteer
  whoAreYou: { hi: 'आप कौन हैं?', en: 'Who are you?' },
  pickVolunteer: { hi: 'डेमो स्वयंसेवक चुनें', en: 'Pick a demo volunteer' },
  newRescue: { hi: 'नया बचाव', en: 'New rescue' },
  nearArea: { hi: 'के आसपास', en: 'area' },
  exactAfterClaim: { hi: 'सही जगह लेने के बाद दिखेगी', en: 'Exact spot shows after you claim' },
  claim: { hi: 'यह बचाव मेरा', en: "I'll take it" },
  claimSub: { hi: 'Claim', en: 'Claim' },
  claiming: { hi: 'ले रहे हैं…', en: 'Claiming…' },
  takenBy: { hi: 'पहले ही ले लिया:', en: 'Already claimed by' },
  noStock: { hi: 'आपके पॉइंट पर कंबल ख़त्म हैं', en: 'No blankets left at your point' },
  goneNow: { hi: 'यह बचाव अब खुला नहीं है', en: 'This rescue is no longer open' },
  yourJob: { hi: 'आपका बचाव', en: 'Your rescue' },
  takeBlanket: { hi: 'कंबल लेकर जाएँ', en: 'Take a blanket and go' },
  shelterFor: { hi: 'पास का रैन बसेरा', en: 'Nearest night shelter' },
  bedsFree: { hi: 'बिस्तर खाली', en: 'beds free' },
  stamped: { hi: 'लिया', en: 'Taken' },
  blankets: { hi: 'कंबल', en: 'Blankets' },
  allQuiet: { hi: 'अभी कोई खुला बचाव नहीं। नई रिपोर्ट आते ही यहाँ लैंप जलेगा।', en: 'No open rescues. A lamp lights up here as soon as a report comes in.' },
  openRescues: { hi: 'खुले बचाव', en: 'Open rescues' },
  done: { hi: 'पूरे हुए', en: 'Done' },
  km: { hi: 'कि.मी.', en: 'km' },
  min: { hi: 'मिनट', en: 'min' },
  ago: { hi: 'पहले', en: 'ago' },
  switchVolunteer: { hi: 'बदलें', en: 'Switch' },

  // outcomes, release, duty, alerts
  howEnded: { hi: 'कैसे पूरा हुआ?', en: 'How did it end?' },
  out_blanket: { hi: 'कंबल दिया, वहीं रुके', en: 'Blanket given, stayed put' },
  out_shelter: { hi: 'रैन बसेरे पहुँचाया', en: 'Taken to shelter' },
  out_medical: { hi: '112 / एम्बुलेंस को सौंपा', en: 'Handed to 112 / ambulance' },
  'out_not-found': { hi: 'नहीं मिले', en: "Couldn't find them" },
  out_declined: { hi: 'मदद से मना किया', en: 'Declined help' },
  release: { hi: 'नहीं जा सकते? छोड़ें', en: "Can't go? Release it" },
  releaseHint: { hi: 'कंबल वापस गिना जाएगा और अगले स्वयंसेवक को खबर जाएगी।', en: 'Your blanket is counted back and the next volunteer is alerted.' },
  overdue: { hi: 'देर हो रही है', en: 'Overdue' },
  overdueHint: { hi: 'देर हो रही है। नहीं जा पा रहे तो छोड़ दें ताकि कोई और जा सके।', en: "Running late. If you can't make it, release it so someone else can go." },
  busy: { hi: 'पहले अपना मौजूदा बचाव पूरा करें', en: 'Finish your current rescue first' },
  medicalTag: { hi: '112 ज़रूरी', en: '112 advised' },
  call112: { hi: '112 पर कॉल करें', en: 'Call 112' },
  call112Sub: { hi: 'हालत गंभीर लगे तो पहले एम्बुलेंस', en: 'If it looks serious, ambulance first' },
  reportsN: { hi: 'रिपोर्ट', en: 'reports' },
  onDuty: { hi: 'ड्यूटी पर', en: 'On duty' },
  offDuty: { hi: 'ड्यूटी से बाहर', en: 'Off duty' },
  dutyHintOff: { hi: 'आपको खबर नहीं भेजी जाएगी।', en: "You won't be alerted." },
  alertsEnable: { hi: 'अलर्ट की आवाज़ चालू करें', en: 'Turn on alert sound' },
  alertsOn: { hi: 'अलर्ट चालू', en: 'Alerts on' },
  posDemo: { hi: 'डेमो जगह', en: 'Demo position' },
  alertingYou: { hi: 'आपको खबर दी गई है', en: 'You are being alerted' },
  alsoAlerted: { hi: 'साथ में', en: 'Also alerted' },
  notifTitle: { hi: 'नया बचाव', en: 'New rescue' },

  // time to danger
  dangerIn: { hi: 'गंभीर ठंड के खतरे तक', en: 'to serious cold risk' },
  dangerPassed: { hi: 'अनुमानित समय निकल गया: तुरंत पहुँचें', en: 'Estimated window has passed: go now' },
  dangerNow: { hi: 'अभी: पहले 112', en: 'Now: call 112 first' },
  riskNote: { hi: 'अनुमान है, चिकित्सा सलाह नहीं', en: 'An estimate, not medical advice' },
  feelsLike: { hi: 'महसूस', en: 'Feels like' },
  wind: { hi: 'हवा', en: 'wind' },
  sunriseIn: { hi: 'सूर्योदय में', en: 'Sunrise in' },
  riskModel: { hi: 'अनुमान कैसे बना', en: 'How this estimate was made' },
  baseWindow: { hi: 'तापमान से आधार समय', en: 'Base window from feels-like temperature' },
  who_elder: { hi: 'बुज़ुर्ग', en: 'Elderly' },
  who_child: { hi: 'बच्चा', en: 'Child' },
  who_family: { hi: 'परिवार', en: 'Family' },
  factor_noBlanket: { hi: 'कंबल नहीं', en: 'No blanket' },
  medicalNoWindow: { hi: 'चिकित्सा आपात: कोई इंतज़ार नहीं', en: 'Medical emergency: no waiting window' },
  windowTotal: { hi: 'कुल समय', en: 'Window' },

  // control
  ev_report: { hi: 'एक और रिपोर्ट जुड़ी', en: 'Another report merged' },
  ev_assigned: { hi: 'को कोऑर्डिनेटर ने सौंपा', en: 'assigned by coordinator' },
  ev_released: { hi: 'ने छोड़ा', en: 'released it' },
  ev_releasedCtl: { hi: 'कोऑर्डिनेटर ने दावा हटाया', en: 'Coordinator released the claim' },
  ev_closed: { hi: 'बंद', en: 'Closed' },
  ev_overdue: { hi: 'समय पर पूरा नहीं हुआ', en: 'Not closed in time' },
  actions: { hi: 'कार्रवाई', en: 'Actions' },
  assignTo: { hi: 'स्वयंसेवक को सौंपें', en: 'Assign a volunteer' },
  assign: { hi: 'सौंपें', en: 'Assign' },
  closeAs: { hi: 'नतीजा दर्ज कर बंद करें', en: 'Close with outcome' },
  closeBtn: { hi: 'बंद करें', en: 'Close' },
  releaseCtl: { hi: 'दावा हटाएँ', en: 'Release claim' },
  'why_off-duty': { hi: 'ड्यूटी से बाहर', en: 'off duty' },
  'why_no-stock': { hi: 'कंबल नहीं', en: 'no blankets' },
  why_busy: { hi: 'दूसरे बचाव पर', en: 'on another rescue' },
  why_released: { hi: 'छोड़ चुके', en: 'released it' },
  by_control: { hi: 'कोऑर्डिनेटर', en: 'coordinator' },

  // control
  controlTitle: { hi: 'कंट्रोल रूम', en: 'Control room' },
  timeline: { hi: 'क्या हुआ', en: 'What happened' },
  ev_created: { hi: 'रिपोर्ट आई', en: 'Report received' },
  ev_alert: { hi: 'को खबर दी', en: 'alerted' },
  ev_timeout: { hi: 'जवाब नहीं', en: 'no answer' },
  ev_claimed: { hi: 'ने लिया', en: 'claimed' },
  ev_escalated: { hi: 'किसी ने नहीं लिया, कोऑर्डिनेटर को ईमेल', en: 'Nobody claimed, coordinator emailed' },
  stockTitle: { hi: 'कंबल स्टॉक', en: 'Blanket stock' },
  sheltersTitle: { hi: 'रैन बसेरे', en: 'Night shelters' },
  demoControls: { hi: 'डेमो', en: 'Demo' },
  stepLabel: { hi: 'अगले स्वयंसेवक तक इंतज़ार', en: 'Wait before next volunteer' },
  step30: { hi: '30 सेकंड (डेमो)', en: '30 s (demo)' },
  step15m: { hi: '15 मिनट (असली)', en: '15 min (real)' },
  reset: { hi: 'डेमो रीसेट करें', en: 'Reset demo' },
  resetConfirm: { hi: 'सब बचाव और स्टॉक शुरुआत जैसे हो जाएँगे। पक्का?', en: 'All rescues and stock go back to the start. Sure?' },
  resetYes: { hi: 'हाँ, रीसेट करें', en: 'Yes, reset' },
  cancel: { hi: 'रहने दें', en: 'Cancel' },
  openScreens: { hi: 'स्क्रीन खोलें', en: 'Open screens' },
  reporterScreen: { hi: 'रिपोर्टर (फ़ोन A)', en: 'Reporter (Phone A)' },
  volunteerScreen: { hi: 'स्वयंसेवक (फ़ोन B, C)', en: 'Volunteer (Phones B, C)' },
  simulated: { hi: 'सिम्युलेटेड', en: 'SIMULATED' },
  demoData: { hi: 'डेमो डेटा: स्वयंसेवक, स्टॉक और खाली बिस्तर सिम्युलेटेड हैं। रैन बसेरों की जगहें सैंपल हैं।', en: 'Demo data: volunteers, stock and free beds are simulated. Shelter locations are samples.' },
  mapNote: { hi: 'सांकेतिक नक्शा', en: 'Schematic map' },
  people: { hi: 'लोग', en: 'people' },
  heard: { hi: 'सुना गया', en: 'Heard' },
} satisfies Record<string, Bilingual>

export type StringKey = keyof typeof STRINGS

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (k: StringKey) => string; pick: (b: Bilingual) => string }
const LangContext = createContext<Ctx | null>(null)
const LANG_KEY = 'sardi-sahayak:lang'

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem(LANG_KEY) as Lang) || 'hi')
  useEffect(() => {
    localStorage.setItem(LANG_KEY, lang)
    document.documentElement.lang = lang
  }, [lang])
  const value: Ctx = { lang, setLang, t: (k) => STRINGS[k][lang], pick: (b) => b[lang] }
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useLang() {
  const c = useContext(LangContext)
  if (!c) throw new Error('useLang outside LangProvider')
  return c
}
