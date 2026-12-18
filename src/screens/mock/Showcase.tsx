import { useEffect, useRef, useState } from 'react'
import { PixelIcon } from '../../components/ui'
import { useLang } from '../../lib/i18n'

/**
 * The landing page's product story, on the same cotton. One moment moves with the scroll: the
 * story section holds on screen while one device frame walks through a call, morphing from the
 * passerby's phone to the volunteer's phone to the control room's laptop. Everything else stands
 * still. Every claim here matches the shipped app; simulated data is called simulated.
 */

type B = { hi: string; en: string }
type Device = 'reporter' | 'volunteer' | 'control'

const STEPS: { src: string; device: Device; w: number; h: number; t: B; d: B }[] = [
  {
    src: '/shots/report-1-greeting.webp',
    device: 'reporter',
    w: 780,
    h: 1688,
    t: { hi: 'बोलकर बताइए', en: 'Say what you saw' },
    d: {
      hi: 'बटन दबाकर रखिए और हिंदी या हिंग्लिश में बोलिए। सहायक जगह, लोग और कंबल समझकर Kiara की आवाज़ में जवाब देता है।',
      en: "Hold the button and speak Hindi or Hinglish. Sahayak picks out the place, the people and the blanket, and answers in Kiara's voice.",
    },
  },
  {
    src: '/shots/report-3-food.webp',
    device: 'reporter',
    w: 780,
    h: 1688,
    t: { hi: 'एक फ़ोटो, और खाना', en: 'A photo, and food' },
    d: {
      hi: 'उनसे पूछकर एक फ़ोटो, ताकि स्वयंसेवक पहचान सकें। फिर एक टैप: खाना आप देंगे, स्वयंसेवक लाएगा, या ज़रूरत नहीं।',
      en: 'With their consent, one photo so a volunteer can recognise them. Then one tap: you give food, a volunteer brings it, or none is needed.',
    },
  },
  {
    src: '/shots/volunteer-1-alert.webp',
    device: 'volunteer',
    w: 780,
    h: 1688,
    t: { hi: 'सबसे पास वाला निकलता है', en: 'The nearest volunteer sets off' },
    d: {
      hi: 'फ़ोटो सबसे ऊपर, ठंड के खतरे तक का समय, और एक बटन। "सुनें" दबाएँ तो सहायक पूरी बात पढ़कर सुनाता है।',
      en: 'The photo first, the time to serious cold, and one button. Tap "Listen" and Sahayak reads out the details.',
    },
  },
  {
    src: '/shots/control.webp',
    device: 'control',
    w: 1440,
    h: 900,
    t: { hi: 'कंट्रोल रूम सब देखता है', en: 'The control room sees it all' },
    d: {
      hi: 'सबसे कम समय वाला सबसे ऊपर। कोई न उठाए तो अगले स्वयंसेवक को खबर, और हर कदम टाइमलाइन में।',
      en: 'Least time left goes first. If nobody takes it, the next volunteer is alerted, and every step lands on a timeline.',
    },
  },
]

const S = {
  storyH: { hi: 'एक कॉल, कंबल तक', en: 'One call, all the way to a blanket' },
  storyP: { hi: 'असली स्क्रीन, डेमो डेटा के साथ। फ़ोटो की जगह एक सादी प्रोफ़ाइल तस्वीर।', en: 'The real screens, with demo data. A plain profile picture stands in for the photo.' },
  device: { reporter: { hi: 'राहगीर का फ़ोन', en: "Passerby's phone" }, volunteer: { hi: 'स्वयंसेवक का फ़ोन', en: "Volunteer's phone" }, control: { hi: 'कंट्रोल रूम', en: 'Control room' } } as Record<Device, B>,
  underH: { hi: 'पीछे क्या चलता है', en: 'What runs underneath' },
  awsH: { hi: 'AWS पर बना', en: 'Built on AWS' },
  awsP: {
    hi: 'एक Amplify ऐप: साइट, API और डेटाबेस साथ में। GitHub पर push होते ही production पर।',
    en: 'One Amplify app: the site, the API and the database together. A push to GitHub deploys production.',
  },
  designH: { hi: 'यह ऐसा क्यों है', en: 'Why it works this way' },
  teamH: { hi: 'टीम हाजमोला', en: 'Team Hajmola' },
  teamP: { hi: 'WeMakeDevs Winter Hacks with AWS, दिसंबर 2026 के लिए बनाया।', en: 'Made for WeMakeDevs Winter Hacks with AWS, December 2026.' },
  lead: { hi: 'टीम लीड', en: 'Team lead' },
}

/** The pinned story runs on any screen tall enough, without reduced motion; otherwise it stands. */
const LIVE_QUERY = '(min-height: 600px) and (prefers-reduced-motion: no-preference)'

function useLive() {
  const [live, setLive] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(LIVE_QUERY).matches)
  useEffect(() => {
    const mq = matchMedia(LIVE_QUERY)
    const sync = () => setLive(mq.matches)
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])
  return live
}

function Screen({ s, alt, className = '' }: { s: (typeof STEPS)[number]; alt: string; className?: string }) {
  return <img className={`rz-screen ${className}`} src={s.src} width={s.w} height={s.h} alt={alt} loading="lazy" decoding="async" />
}

/** One call, told by one device frame that holds on screen while the steps go by. */
function Story() {
  const { pick } = useLang()
  const live = useLive()
  const ref = useRef<HTMLElement>(null)
  const [at, setAt] = useState(0)
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    if (!live) return
    let raf = 0
    const tick = () => {
      raf = 0
      const el = ref.current
      if (!el) return
      const r = el.getBoundingClientRect()
      const span = r.height - innerHeight
      const p = span > 0 ? Math.min(1, Math.max(0, -r.top / span)) : 0
      setProgress(p)
      setAt(Math.min(STEPS.length - 1, Math.floor(p * STEPS.length)))
    }
    const on = () => {
      if (!raf) raf = requestAnimationFrame(tick)
    }
    tick()
    addEventListener('scroll', on, { passive: true })
    addEventListener('resize', on)
    return () => {
      cancelAnimationFrame(raf)
      removeEventListener('scroll', on)
      removeEventListener('resize', on)
    }
  }, [live])

  // A step's title is a button: it scrolls to the middle of that step's stretch.
  const goTo = (i: number) => {
    const el = ref.current
    if (!el) return
    const span = el.offsetHeight - innerHeight
    const top = el.getBoundingClientRect().top + scrollY
    scrollTo({ top: top + ((i + 0.5) / STEPS.length) * span, behavior: 'smooth' })
  }

  const head = (
    <div className="rz-story-head">
      <h2 id="rz-story-h">{pick(S.storyH)}</h2>
      <p>{pick(S.storyP)}</p>
    </div>
  )

  if (!live) {
    return (
      <section className="rz-story is-still" aria-labelledby="rz-story-h">
        {head}
        <ol className="rz-chapters">
          {STEPS.map((s, i) => (
            <li key={s.src} className={`rz-chapter dev-${s.device}`}>
              <span className="rz-chapter-n num">{i + 1}</span>
              <h3>{pick(s.t)}</h3>
              <p>{pick(s.d)}</p>
              <div className={`rz-device dev-${s.device}`}>
                <Screen s={s} alt={pick(s.t)} className="is-on" />
              </div>
            </li>
          ))}
        </ol>
      </section>
    )
  }

  const cur = STEPS[at]
  return (
    <section className="rz-story is-live" ref={ref} aria-labelledby="rz-story-h" style={{ height: `${100 + STEPS.length * 55}svh` }}>
      <div className="rz-stage">
        <div className="rz-stage-text">
          {head}
          <ol className="rz-chapters">
            <i className="rz-chapters-thread" aria-hidden="true" style={{ transform: `scaleY(${progress})` }} />
            {STEPS.map((s, i) => (
              <li key={s.src} className={`rz-chapter${i === at ? ' is-on' : ''}${i < at ? ' is-past' : ''}`} aria-current={i === at ? 'step' : undefined}>
                <button type="button" className="rz-chapter-btn" onClick={() => goTo(i)}>
                  <span className="rz-chapter-n num">{i + 1}</span>
                  <h3>{pick(s.t)}</h3>
                </button>
                <div className="rz-chapter-body">
                  <p>{pick(s.d)}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <figure className="rz-stage-visual" aria-live="polite">
          <div className={`rz-device dev-${cur.device}`}>
            {STEPS.map((s, i) => (
              <Screen key={s.src} s={s} alt={i === at ? pick(s.t) : ''} className={i === at ? 'is-on' : i < at ? 'is-past' : ''} />
            ))}
          </div>
          <span className="rz-device-name">{pick(S.device[cur.device])}</span>
        </figure>
      </div>
    </section>
  )
}

const UNDER: { icon: Parameters<typeof PixelIcon>[0]['name']; tone: 'indigo' | 'cotton' | 'madder' | 'turmeric'; span: 2 | 3 | 4; t: B; d: B }[] = [
  {
    icon: 'pin',
    tone: 'indigo',
    span: 4,
    t: { hi: 'जगह, स्पेलिंग ग़लत हो तब भी', en: 'Places, even misspelled' },
    d: {
      hi: '"kashmiri get" या "nijamudin" भी समझ आता है। बाकी जगहें Amazon Location Service पर, सिर्फ़ दिल्ली में।',
      en: '"kashmiri get" or "nijamudin" still lands. Any other place is looked up with Amazon Location Service, inside Delhi.',
    },
  },
  {
    icon: 'lamp',
    tone: 'madder',
    span: 2,
    t: { hi: 'ठंड के खतरे तक का समय', en: 'Time to serious cold' },
    d: { hi: 'तापमान, हवा, उम्र और कंबल से अंदाज़ा। डॉक्टरी सलाह नहीं।', en: 'From temperature, wind, age and blanket. An estimate, not medical advice.' },
  },
  {
    icon: 'bundle',
    tone: 'turmeric',
    span: 2,
    t: { hi: 'कोई दो बार न जाए', en: 'Nobody goes twice' },
    d: { hi: 'एक बचाव एक ही स्वयंसेवक ले सकता है, खाना भी एक ही लाता है।', en: 'One rescue, one volunteer; one person brings the food.' },
  },
  {
    icon: 'house',
    tone: 'cotton',
    span: 4,
    t: { hi: 'आज रात का बिस्तर', en: 'A bed for tonight' },
    d: {
      hi: '"मुझे आज रात जगह चाहिए": सबसे पास का रैन बसेरा जिसमें जगह हो, और वहाँ तक रास्ता। बिस्तरों की गिनती अभी सिम्युलेटेड है।',
      en: '"I need a place tonight": the nearest night shelter with space, and the way there. Bed counts are simulated for now.',
    },
  },
]

function Underneath() {
  const { pick } = useLang()
  return (
    <section className="rz-feat" aria-labelledby="rz-feat-h">
      <h2 id="rz-feat-h">{pick(S.underH)}</h2>
      <ul className="rz-quilt">
        {UNDER.map((f) => (
          <li key={f.t.en} className={`rz-patch tone-${f.tone} span-${f.span}`}>
            <PixelIcon name={f.icon} size={22} />
            <h3>{pick(f.t)}</h3>
            <p>{pick(f.d)}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}

const AWS: { name: string; does: B }[] = [
  { name: 'AWS Amplify (Gen 3)', does: { hi: 'साइट, CDN और API सर्वर; preview और production अलग।', en: 'The site, its CDN and the API server; preview and production apart.' } },
  { name: 'Amplify Postgres', does: { hi: 'बचाव, स्वयंसेवक, स्टॉक और फ़ोटो। हर बदलाव लॉक के साथ।', en: 'Rescues, volunteers, stock and photos. Every change under a lock.' } },
  { name: 'Amazon Polly', does: { hi: 'Kiara की आवाज़, हिंदी और अंग्रेज़ी में।', en: "Kiara's voice, in Hindi and English." } },
  { name: 'Amazon Location Service', does: { hi: 'सूची से बाहर की जगहें, दिल्ली की सीमा में।', en: 'Places off the list, inside Delhi.' } },
  { name: 'AWS IAM', does: { hi: 'सिर्फ़ ज़रूरी अनुमति: आवाज़ और जगह की खोज।', en: 'Only what is needed: speech and place search.' } },
  { name: 'Amazon CloudWatch', does: { hi: 'सर्वर और access logs।', en: 'Server and access logs.' } },
]

function Aws() {
  const { pick, lang } = useLang()
  const flow: B[] = [
    { hi: 'फ़ोन', en: 'Phone' },
    { hi: 'Amplify: साइट + API', en: 'Amplify: site + API' },
    { hi: 'Postgres · Polly · Location', en: 'Postgres · Polly · Location' },
  ]
  return (
    <section className="rz-aws" aria-labelledby="rz-aws-h">
      <div className="rz-aws-in">
        <div className="rz-aws-copy">
          <h2 id="rz-aws-h">{pick(S.awsH)}</h2>
          <p>{pick(S.awsP)}</p>
          <ol className="rz-flow" aria-label={lang === 'hi' ? 'एक रिपोर्ट का रास्ता' : 'The path of one report'}>
            {flow.map((f) => (
              <li key={f.en}>{pick(f)}</li>
            ))}
          </ol>
        </div>
        <dl className="rz-aws-list">
          {AWS.map((a) => (
            <div key={a.name}>
              <dt>{a.name}</dt>
              <dd>{pick(a.does)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}

const DESIGN: { t: B; d: B }[] = [
  {
    t: { hi: 'आवाज़ पहले, हिंदी पहले', en: 'Voice first, Hindi first' },
    d: { hi: 'ठिठुरते हाथों से टाइप करना मुश्किल है, इसलिए एक बटन और बोलिए। जवाब भी सुनाई देता है।', en: 'Typing with numb hands is hard, so it is one button and your voice. The answer is spoken back.' },
  },
  {
    t: { hi: 'एक समय पर एक काम', en: 'One thing at a time' },
    d: { hi: 'हर कदम पर एक बड़ा बटन: बोलिए, फ़ोटो, खाना। स्वयंसेवक के लिए: खबर, रास्ते में, पूरा।', en: 'One big button a step: speak, photo, food. For volunteers: alert, on the way, done.' },
  },
  {
    t: { hi: 'रात के लिए बना', en: 'Made for the night' },
    d: { hi: 'गहरा नीला परदा, बड़े अक्षर, लैंप जैसे पीले बटन। यह पेज रज़ाई जैसा है: जो हम पहुँचाते हैं।', en: 'A deep indigo screen, large type, lamp-yellow buttons. This page is a quilt: the thing we deliver.' },
  },
  {
    t: { hi: 'जानकारी कम, सच्ची', en: 'Little data, honest data' },
    d: { hi: 'नाम या नंबर नहीं लिया जाता, फ़ोटो बचाव पूरा होते ही मिटती है, और जो आँकड़ा असली नहीं उस पर "सिम्युलेटेड" लिखा है।', en: 'No name or number is taken, the photo is deleted when the rescue closes, and anything not real yet says "simulated".' },
  },
]

function Design() {
  const { pick } = useLang()
  return (
    <section className="rz-design" aria-labelledby="rz-design-h">
      <h2 id="rz-design-h">{pick(S.designH)}</h2>
      <div className="rz-design-cols">
        {DESIGN.map((x) => (
          <div key={x.t.en} className="rz-why">
            <h3>{pick(x.t)}</h3>
            <p>{pick(x.d)}</p>
          </div>
        ))}
      </div>
    </section>
  )
}

const TEAM: { n: B; lead?: boolean }[] = [
  { n: { hi: 'सृजन गुप्ता', en: 'Srajan Gupta' }, lead: true },
  { n: { hi: 'यश कुमार', en: 'Yash Kumar' } },
  { n: { hi: 'ओजस कसाना', en: 'Ojas Kasana' } },
  { n: { hi: 'विशाखा कुमारी', en: 'Vishakha Kumari' } },
]

function Team() {
  const { pick } = useLang()
  return (
    <section className="rz-team" aria-labelledby="rz-team-h">
      <h2 id="rz-team-h">{pick(S.teamH)}</h2>
      <p>{pick(S.teamP)}</p>
      <ul>
        {TEAM.map((m) => (
          <li key={m.n.en}>
            <b>{pick(m.n)}</b>
            {m.lead && <span>{pick(S.lead)}</span>}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** The call's story, right after the hero. */
export function StorySection() {
  return <Story />
}

/** What runs underneath, AWS, the design choices and the team, after the try-it panel. */
export function Details() {
  return (
    <>
      <Underneath />
      <Aws />
      <Design />
      <Team />
    </>
  )
}
