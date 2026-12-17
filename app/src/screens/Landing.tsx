import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { describe, extract } from '../api/agent'
import { riskWindow, urgencyFromWindow } from '../api/risk'
import type { Bilingual } from '../api/types'
import { Kohra } from '../components/Kohra'
import { MapScene } from '../components/MapScene'
import { Skyline } from '../components/Winter'
import { LangToggle, PixelIcon, RiskMeter, Urgency } from '../components/ui'
import { useWeather } from '../lib/hooks'
import { useLang } from '../lib/i18n'

/** Copy for this page only. Both languages are complete. */
const L = {
  nav: { hi: 'ऐप खोलें', en: 'Open the app' },
  tagline: { hi: 'दिल्ली की सबसे ठंडी रातों के लिए हिंदी वॉइस लाइन', en: "A Hindi voice line for Delhi's coldest nights" },
  lead: {
    hi: 'ठंड में किसी को बाहर सोते देखा? बोलकर बताइए वो कहाँ हैं। कंबल वाला सबसे पास का स्वयंसेवक निकल पड़ता है, और बचाव तब तक खुला रहता है जब तक कोई यह न बता दे कि वह कैसे खत्म हुआ।',
    en: 'See someone sleeping out in the cold? Say where they are, in Hindi or Hinglish. The nearest volunteer with a blanket sets out, and the rescue stays open until someone confirms how it ended.',
  },
  ctaApp: { hi: 'ऐप खोलें', en: 'Open the app' },
  ctaHow: { hi: 'एक बचाव कैसे चलता है', en: 'See how a rescue works' },
  mapLabel: { hi: 'एक बचाव के चार पड़ाव', en: 'The four stages of one rescue' },
  sceneAlt: {
    hi: 'नक्शे पर एक स्वयंसेवक कंबल लेकर चलता है, ठंड में बैठे एक व्यक्ति को कंबल ओढ़ाता है और उन्हें रैन बसेरे तक ले जाता है।',
    en: 'On the map, a volunteer carries a blanket along the road, wraps it around someone sitting out in the cold, and walks them to the night shelter.',
  },

  lv: [
    { hi: 'रिपोर्ट', en: 'Report' },
    { hi: 'भेजना', en: 'Dispatch' },
    { hi: 'आगे बढ़ाना', en: 'Escalate' },
    { hi: 'आश्रय', en: 'Shelter' },
  ] as Bilingual[],

  l1Title: { hi: 'आप बोलिए, सहायक समझता है', en: 'You speak, Sahayak understands' },
  l1Body: {
    hi: 'बटन दबाकर बोलिए, जैसे दोस्त से बोलते हैं। सहायक जगह, कितने लोग, कौन हैं और कंबल है या नहीं, यह समझकर हिंदी में जवाब देता है। आपका नाम या नंबर किसी स्वयंसेवक को नहीं दिखता।',
    en: "Hold the button and talk the way you would to a friend. Sahayak picks out the place, how many people, who they are and whether they have a blanket, then answers in Hindi. Volunteers never see your name or number.",
  },
  tryLabel: { hi: 'खुद आज़माइए: एक वाक्य लिखिए', en: 'Try it: type a sentence' },
  tryHint: { hi: 'यह वही पार्सर है जो ऐप में चलता है। कोई रिपोर्ट नहीं भेजी जाती।', en: 'This is the same parser the app runs. Nothing is reported.' },
  understood: { hi: 'सहायक ने समझा', en: 'Sahayak understood' },
  place: { hi: 'जगह', en: 'Place' },
  noPlace: { hi: 'जगह नहीं मिली: सहायक पूछेगा', en: 'No place found: Sahayak will ask' },
  people: { hi: 'कौन', en: 'Who' },
  blanket: { hi: 'कंबल', en: 'Blanket' },
  blanketNo: { hi: 'नहीं है', en: 'None' },
  blanketUnknown: { hi: 'नहीं बताया', en: 'Not said' },
  urgency: { hi: 'ज़रूरत', en: 'Urgency' },
  call112: { hi: 'यह गंभीर लगता है: पहले 112 पर कॉल करें', en: 'This sounds serious: call 112 first' },

  l2Title: { hi: 'सबसे पास का स्वयंसेवक, जिसके पास कंबल है', en: 'The nearest volunteer who has a blanket' },
  l2Body: {
    hi: 'जो ड्यूटी पर है, जिसके पास कंबल बचे हैं और जो किसी और बचाव पर नहीं है, उसे पहले खबर मिलती है। सटीक जगह तभी दिखती है जब कोई बचाव अपने नाम करता है, और एक बचाव सिर्फ़ एक ही व्यक्ति ले सकता है।',
    en: 'Whoever is on duty, has blankets left and is not already on a rescue is alerted first. The exact spot appears only after someone claims the rescue, and a rescue can be claimed exactly once.',
  },
  cardWaiting: { hi: 'इंतज़ार', en: 'Waiting' },
  cardAlert: { hi: 'आपको खबर दी जा रही है', en: 'You are being alerted' },
  cardHidden: { hi: 'सटीक जगह अपने नाम करने के बाद दिखेगी', en: 'Exact spot shows after you claim' },
  cardClaim: { hi: 'यह बचाव मेरा', en: "I'll take it" },
  sample: { hi: 'नमूना कार्ड', en: 'Sample card' },

  l3Title: { hi: 'कोई जवाब नहीं? अगला स्वयंसेवक', en: 'No answer? The next volunteer' },
  l3Body: {
    hi: '30 सेकंड में (असल में 15 मिनट) कोई न ले, तो अगले सबसे पास वाले को खबर जाती है। बहुत ज़रूरी मामलों में दो लोगों को एक साथ, दुगनी तेज़ी से। कोई न ले, तो समन्वयक को बताया जाता है।',
    en: 'If nobody claims it within 30 seconds (15 minutes in real use), the next nearest volunteer is alerted. Critical rescues alert two at once, twice as fast. If nobody claims it, the coordinator is told.',
  },
  coordinator: { hi: 'समन्वयक', en: 'Coordinator' },
  spedUp: { hi: 'तेज़ चलाया गया: 1 सेकंड = 1 मिनट, एक बुज़ुर्ग, 4°C, कंबल नहीं', en: 'Sped up: 1 second = 1 minute, for an elderly person at 4°C with no blanket' },
  riskTitle: { hi: 'गंभीर ठंड के खतरे तक कितना समय', en: 'How long until the cold turns dangerous' },
  riskBody: {
    hi: 'हर बचाव पर एक अनुमान: दिल्ली का अभी का तापमान और हवा, बुज़ुर्ग या बच्चा, और कंबल है या नहीं। कम समय वाले बचाव सूची में ऊपर आते हैं और उनकी खबर जल्दी आगे बढ़ती है। यह अनुमान है, चिकित्सा सलाह नहीं।',
    en: "Every rescue carries an estimate built from Delhi's current temperature and wind, whether the person is elderly or a child, and whether they have a blanket. Rescues with less time rise to the top and their alerts move faster. It is an estimate, not medical advice.",
  },

  l4Title: { hi: 'हर बचाव का एक अंत होता है', en: 'Every rescue ends somewhere' },
  l4Body: {
    hi: 'स्वयंसेवक बताता है कि क्या हुआ। आश्रय चाहिए तो सबसे पास का रैन बसेरा और रास्ता मिलता है। कोई जा न सके तो बचाव छोड़ सकता है, और कंबल वापस गिनती में आ जाता है।',
    en: "The volunteer records what happened. If a bed is needed, they get the nearest night shelter and directions to it. Anyone who can't go can release the rescue, and the blanket goes back into stock.",
  },
  outcomes: [
    { hi: 'कंबल दिया, वहीं रहे', en: 'Blanket given, stayed put' },
    { hi: 'आश्रय ले गए', en: 'Taken to shelter' },
    { hi: '112 / एम्बुलेंस को सौंपा', en: 'Handed to 112 / ambulance' },
    { hi: 'नहीं मिले', en: "Couldn't find them" },
    { hi: 'मदद से मना किया', en: 'Declined help' },
  ] as Bilingual[],
  shelterNote: {
    hi: 'रैन बसेरों की जगहें DUSIB सूची से हैं। डेमो में खाली बिस्तरों की गिनती नकली है।',
    en: 'Night shelter locations come from the DUSIB list. Free bed counts are simulated in the demo.',
  },

  awsTitle: { hi: 'AWS पर बन रहा है', en: 'Being built on AWS' },
  awsBody: {
    hi: 'बैकएंड इन सेवाओं पर बन रहा है। यह डेमो आपके ब्राउज़र में उसी इंटरफ़ेस वाले एक नकली API पर चलता है।',
    en: 'The backend is being built on these services. This demo runs on a stand-in API in your browser with the same interface.',
  },
  aws: [
    ['Amazon Transcribe', { hi: 'हिंदी बोली को लिखित शब्दों में', en: 'Hindi speech to text' }],
    ['Amazon Bedrock · Strands Agents', { hi: 'रिपोर्ट को समझना', en: 'Understanding the report' }],
    ['Amazon Polly', { hi: 'जवाब हिंदी में बोलकर', en: 'Speaking the reply in Hindi' }],
    ['AWS Step Functions', { hi: 'आगे बढ़ाने का टाइमर', en: 'The escalation timer' }],
    ['Amazon DynamoDB', { hi: 'बचाव सिर्फ़ एक बार लिया जा सके', en: 'A claim succeeds exactly once' }],
    ['AWS Lambda · API Gateway', { hi: 'API', en: 'The API' }],
    ['Amazon Location Service', { hi: 'नक्शा और दूरी', en: 'Maps and distances' }],
    ['AWS Amplify', { hi: 'होस्टिंग', en: 'Hosting' }],
  ] as [string, Bilingual][],

  startTitle: { hi: 'शुरू करें', en: 'Press start' },
  startBody: {
    hi: 'हर स्क्रीन अलग टैब या फ़ोन पर खोलिए। एक में रिपोर्ट कीजिए, दूसरे पर वह तुरंत दिखेगी।',
    en: 'Open each screen in its own tab or phone. Report on one and watch it appear on the other.',
  },
  screens: [
    { href: '#/', icon: 'mic', title: { hi: 'रिपोर्ट करने वाला', en: 'Reporter' }, sub: { hi: 'फ़ोन A: बोलकर बताइए', en: 'Phone A: speak a report' } },
    { href: '#/volunteer?v=ojas', icon: 'bundle', title: { hi: 'स्वयंसेवक', en: 'Volunteer' }, sub: { hi: 'फ़ोन B, C: नक्शा, अपने नाम करें, कंबल', en: 'Phones B, C: map, claim, blankets' } },
    { href: '#/control', icon: 'lamp', title: { hi: 'कंट्रोल रूम', en: 'Control room' }, sub: { hi: 'लैपटॉप: हर बचाव, डेमो रीसेट', en: 'Laptop: every rescue, demo reset' } },
  ] as { href: string; icon: 'mic' | 'bundle' | 'lamp'; title: Bilingual; sub: Bilingual }[],
  team: { hi: 'टीम हाजमोला · WeMakeDevs Winter Hacks with AWS', en: 'Team Hajmola · WeMakeDevs Winter Hacks with AWS' },
  demoNote: {
    hi: 'डेमो डेटा: स्वयंसेवक, कंबल और खाली बिस्तर नकली हैं।',
    en: 'Demo data: volunteers, blanket stock and free beds are simulated.',
  },
}

const EXAMPLES = [
  'ITO flyover ke neeche ek buzurg so rahe hain, kambal nahi hai',
  'Nizamuddin dargah ke paas teen chhote bachche baithe hain',
  'India Gate ke paas ek aadmi behosh pada hai',
]

// Hash routing owns location.hash, so in-page jumps scroll instead of linking.
const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

/* ---- Level-select map ---- */

// The rescue's road on a 320 x 240 board: right, down, left, down, right, down.
const ROAD = 'M48 40 H272 V96 H64 V152 V176 H256 V204'
const NODES = [
  { x: 48, y: 40 },
  { x: 272, y: 40 },
  { x: 64, y: 152 },
  { x: 256, y: 204 },
]
function usePrefersReducedMotion() {
  const [reduce, setReduce] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const q = matchMedia('(prefers-reduced-motion: reduce)')
    const on = () => setReduce(q.matches)
    q.addEventListener('change', on)
    return () => q.removeEventListener('change', on)
  }, [])
  return reduce
}

function LevelMap() {
  const { pick } = useLang()
  // Lamps up to this level are lit; the scene lights them as the volunteer walks.
  const [reached, setReached] = useState(4)
  return (
    <nav className="ld-map" aria-label={pick(L.mapLabel)}>
      <svg className="ld-map-road" viewBox="0 0 320 240" shapeRendering="crispEdges" aria-hidden="true">
        <defs>
          <pattern id="ld-grid" width="8" height="8" patternUnits="userSpaceOnUse">
            <rect width="1" height="1" className="ld-grid-dot" />
          </pattern>
        </defs>
        <rect width="320" height="240" fill="url(#ld-grid)" />
        <path d={ROAD} className="ld-road-base" />
        <path d={ROAD} className="ld-road-dash" />
        <MapScene road={ROAD} onReach={setReached} />
      </svg>
      {/* The frost on the map recedes lamp by lamp as the rescue reaches the person. */}
      <Kohra level={1 - reached / 4} depth={0.16} contained />
      <p className="sr-only">{pick(L.sceneAlt)}</p>
      <ol className="ld-nodes">
        {NODES.map((n, i) => (
          <li key={i} style={{ left: `${(n.x / 320) * 100}%`, top: `${(n.y / 240) * 100}%` }}>
            <button className={`ld-node ld-node-${i + 1}${i + 1 > reached ? ' dim' : ''}`} onClick={() => jump(`level-${i + 1}`)}>
              <span className="ld-node-lamp" aria-hidden="true">
                <PixelIcon name={i === 3 ? 'house' : 'lamp'} size={22} />
              </span>
              <span className="ld-node-label">
                <span className="num">{i + 1}</span> {pick(L.lv[i])}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  )
}

/* ---- Level 1: the real parser, live ---- */

function TryIt() {
  const { lang, pick, t } = useLang()
  const weather = useWeather()
  const [text, setText] = useState(EXAMPLES[0])
  const [now] = useState(() => Date.now())
  const e = useMemo(() => extract(text), [text])
  const risk = riskWindow({ tempC: weather.c, windKmh: weather.windKmh, who: e.who, noBlanket: e.noBlanket, medical: e.medical })
  const urgency = urgencyFromWindow(risk.windowMin, e.medical)
  return (
    <div className="ld-try">
      <label className="ld-try-label" htmlFor="ld-try-input">
        {pick(L.tryLabel)}
      </label>
      <textarea id="ld-try-input" className="ld-try-input" rows={2} value={text} onChange={(ev) => setText(ev.target.value)} />
      <div className="ld-chips">
        {EXAMPLES.map((x) => (
          <button key={x} className={`ld-chip${x === text ? ' on' : ''}`} onClick={() => setText(x)}>
            {x}
          </button>
        ))}
      </div>
      <p className="ld-try-hint">{pick(L.tryHint)}</p>

      <section className="paper ld-paper" aria-live="polite" aria-label={pick(L.understood)}>
        <div className="paper-body">
          <h3 className="ld-paper-title">{pick(L.understood)}</h3>
          {e.medical && <p className="ld-112">{pick(L.call112)}</p>}
          <dl className="ld-facts">
            <div>
              <dt>{pick(L.place)}</dt>
              <dd>{e.landmark ? pick(e.landmark.name) : pick(L.noPlace)}</dd>
            </div>
            <div>
              <dt>{pick(L.people)}</dt>
              <dd>{describe(e, lang)}</dd>
            </div>
            <div>
              <dt>{pick(L.blanket)}</dt>
              <dd>{e.noBlanket ? pick(L.blanketNo) : pick(L.blanketUnknown)}</dd>
            </div>
            <div>
              <dt>{pick(L.urgency)}</dt>
              <dd>
                <Urgency level={urgency} />
              </dd>
            </div>
          </dl>
          <RiskMeter r={{ createdAt: now, windowMin: risk.windowMin, medical: e.medical, feelsC: risk.feelsC }} now={now} />
          <p className="ld-weather num">
            {weather.c}°C · {t('wind')} {weather.windKmh} km/h · {weather.live ? t('tempSource') : weather.demo ? t('coldNight') : t('tempDemo')}
          </p>
        </div>
      </section>
    </div>
  )
}

/* ---- Level 2: a sample volunteer card ---- */

function SampleCard() {
  const { lang, pick } = useLang()
  return (
    <figure className="ld-figure">
      <div className="paper ld-paper" aria-hidden="true">
        <div className="band band-waiting">
          <span>{pick(L.cardWaiting)}</span>
          <span className="num">R-104</span>
        </div>
        <div className="alert-strip">{pick(L.cardAlert)}</div>
        <div className="paper-body">
          <p className="paper-title">{lang === 'hi' ? '1 बुज़ुर्ग, ITO फ्लाईओवर के पास' : '1 elderly person near ITO flyover'}</p>
          <p className="paper-meta num">0.4 km · ~6 min</p>
          <p className="paper-note">{pick(L.cardHidden)}</p>
          <span className="btn btn-claim ld-fake-btn">{pick(L.cardClaim)}</span>
        </div>
      </div>
      <figcaption className="ld-caption">{pick(L.sample)}</figcaption>
    </figure>
  )
}

/* ---- Level 3: the alert chain, with a chase light ---- */

function Chain() {
  const { pick } = useLang()
  const reduce = usePrefersReducedMotion()
  const [step, setStep] = useState(0)
  useEffect(() => {
    if (reduce) return
    const id = setInterval(() => setStep((s) => (s + 1) % 4), 1400)
    return () => clearInterval(id)
  }, [reduce])
  const people = [
    { name: { hi: 'ओजस', en: 'Ojas' }, at: '0:00' },
    { name: { hi: 'यश', en: 'Yash' }, at: '0:30' },
    { name: { hi: 'विशाखा', en: 'Vishakha' }, at: '1:00' },
    { name: L.coordinator, at: '1:30' },
  ]
  return (
    <ol className="ld-chain" aria-label={pick(L.l3Title)}>
      {people.map((p, i) => (
        <li key={i} className={`${!reduce && i === step ? 'lit' : ''}${i === 3 ? ' coord' : ''}`}>
          <span className="ld-chain-time num">{p.at}</span>
          <span className="ld-chain-name">{pick(p.name)}</span>
        </li>
      ))}
    </ol>
  )
}

/** The danger meter running fast, so the frost can be watched taking over the bar. */
function FastMeter() {
  const { pick } = useLang()
  const reduce = usePrefersReducedMotion()
  const r = useMemo(() => {
    const k = riskWindow({ tempC: 4, windKmh: 12, who: 'elder', noBlanket: true, medical: false })
    return { createdAt: 0, windowMin: k.windowMin, medical: false, feelsC: k.feelsC }
  }, [])
  const [elapsed, setElapsed] = useState(reduce ? r.windowMin * 0.6 : 0)
  useEffect(() => {
    if (reduce) return
    const id = setInterval(() => setElapsed((e) => (e + 1) % (r.windowMin + 4)), 1000)
    return () => clearInterval(id)
  }, [reduce, r.windowMin])
  return (
    <figure className="ld-figure">
      <RiskMeter r={r} now={elapsed * 60_000} />
      <figcaption className="ld-caption">{pick(L.spedUp)}</figcaption>
    </figure>
  )
}

function Level({ n, title, body, children }: { n: number; title: Bilingual; body: Bilingual; children: ReactNode }) {
  const { pick } = useLang()
  return (
    <section id={`level-${n}`} className={`ld-level ld-level-${n}`} aria-labelledby={`level-${n}-title`}>
      <div className="ld-level-text">
        <p className="ld-level-num num" aria-hidden="true">
          {n}
        </p>
        <h2 id={`level-${n}-title`} className="ld-h2">
          <span className="sr-only">{n}. </span>
          {pick(title)}
        </h2>
        <p className="ld-body">{pick(body)}</p>
      </div>
      <div className="ld-level-demo">{children}</div>
    </section>
  )
}

export function Landing() {
  const { pick } = useLang()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])
  return (
    <div className="ld">
      <header className="ld-nav">
        <a className="brand" href="#/about">
          <span className="brand-hi">सर्दी सहायक</span>
          <span className="brand-en">SARDI SAHAYAK</span>
        </a>
        <LangToggle />
        <a className="btn btn-lamp ld-nav-cta" href="#/">
          {pick(L.nav)}
        </a>
      </header>

      <main>
        <section className="ld-hero">
          <div className="ld-hero-text">
            <h1 className="ld-wordmark">सर्दी सहायक</h1>
            <p className="ld-tagline">{pick(L.tagline)}</p>
            <p className="ld-lead">{pick(L.lead)}</p>
            <div className="ld-ctas">
              <a className="btn btn-lamp ld-cta" href="#/">
                <PixelIcon name="mic" size={18} />
                {pick(L.ctaApp)}
              </a>
              <button className="btn btn-ghost ld-cta-ghost" onClick={() => jump('level-1')}>
                {pick(L.ctaHow)}
              </button>
            </div>
          </div>
          <LevelMap />
          <Skyline className="ld-skyline" />
        </section>

        <Level n={1} title={L.l1Title} body={L.l1Body}>
          <TryIt />
        </Level>
        <Level n={2} title={L.l2Title} body={L.l2Body}>
          <SampleCard />
        </Level>
        <Level n={3} title={L.l3Title} body={L.l3Body}>
          <Chain />
          <div className="ld-risk">
            <h3 className="ld-h3">{pick(L.riskTitle)}</h3>
            <p className="ld-body">{pick(L.riskBody)}</p>
          </div>
          <FastMeter />
        </Level>
        <Level n={4} title={L.l4Title} body={L.l4Body}>
          <ul className="ld-outcomes">
            {L.outcomes.map((o, i) => (
              <li key={i}>
                <PixelIcon name="check" size={14} />
                {pick(o)}
              </li>
            ))}
          </ul>
          <p className="ld-note">{pick(L.shelterNote)}</p>
        </Level>

        <section className="ld-aws" aria-labelledby="ld-aws-title">
          <h2 id="ld-aws-title" className="ld-h2">
            {pick(L.awsTitle)}
          </h2>
          <p className="ld-body">{pick(L.awsBody)}</p>
          <dl className="ld-aws-list">
            {L.aws.map(([name, job]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{pick(job)}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="ld-start" aria-labelledby="ld-start-title">
          <h2 id="ld-start-title" className="ld-start-title num">
            {pick(L.startTitle)}
          </h2>
          <p className="ld-body">{pick(L.startBody)}</p>
          <ul className="ld-screens">
            {L.screens.map((s) => (
              <li key={s.href}>
                <a className="ld-screen" href={s.href}>
                  <PixelIcon name={s.icon} size={28} />
                  <span className="ld-screen-title">{pick(s.title)}</span>
                  <span className="ld-screen-sub">{pick(s.sub)}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="ld-foot">
        <Skyline className="ld-skyline-foot" />
        <p>{pick(L.team)}</p>
        <p className="ld-note">{pick(L.demoNote)}</p>
      </footer>
    </div>
  )
}
