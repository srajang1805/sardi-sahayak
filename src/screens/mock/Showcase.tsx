import { useEffect, useRef, useState } from 'react'
import { findLandmark } from '../../api/places'
import { fmtWindow, riskWindow } from '../../api/risk'
import { seedState } from '../../api/seed'
import type { Who } from '../../api/types'
import { PixelIcon } from '../../components/ui'
import { useWeather } from '../../lib/hooks'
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
    hi: 'एक रिपोर्ट का रास्ता, ऊपर से नीचे। सब एक Amplify ऐप में: साइट, API और डेटाबेस साथ।',
    en: 'The path one report takes, top to bottom. All one Amplify app: the site, the API and the database together.',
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
  const thread = useRef<HTMLElement>(null)
  const [at, setAt] = useState(0)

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
      // The thread follows every frame without a React render; the step changes only four times.
      if (thread.current) thread.current.style.transform = `scaleY(${p})`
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
            <i className="rz-chapters-thread" aria-hidden="true" ref={thread} />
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

/* ---- What runs underneath: four working pieces of the app, each showing itself ---- */

const MISSPELT = ['kashmiri get', 'nijamudin', 'chandni chok', 'indya gate', 'conaught place']

const U = {
  placesH: { hi: 'जगह, स्पेलिंग ग़लत हो तब भी', en: 'Places, even misspelled' },
  placesP: { hi: 'सूची से बाहर की जगहें Amazon Location Service पर ढूँढी जाती हैं, सिर्फ़ दिल्ली के भीतर।', en: 'Places off the list are looked up with Amazon Location Service, inside Delhi only.' },
  coldH: { hi: 'ठंड के खतरे तक का समय', en: 'Time to serious cold' },
  coldP: { hi: 'आज रात', en: 'Tonight at' },
  coldNote: { hi: 'अंदाज़ा है, डॉक्टरी सलाह नहीं', en: 'An estimate, not medical advice' },
  rows: [
    { who: 'elder', noBlanket: true, t: { hi: 'बुज़ुर्ग, कंबल नहीं', en: 'Elderly, no blanket' } },
    { who: 'adult', noBlanket: true, t: { hi: 'बड़े, कंबल नहीं', en: 'Adult, no blanket' } },
    { who: 'adult', noBlanket: false, t: { hi: 'बड़े, कंबल है', en: 'Adult, has a blanket' } },
  ] as { who: Who; noBlanket: boolean; t: B }[],
  onceH: { hi: 'कोई दो बार न जाए', en: 'Nobody goes twice' },
  onceP: { hi: 'जो पहले "मदद करने निकलें" दबाए, बचाव उसका। बाकी सबको यही दिखता है:', en: 'Whoever taps "I\'ll go" first takes the rescue. Everyone else sees:' },
  taken: { hi: 'पहले ही ले लिया:', en: 'Already claimed by' },
  stamped: { hi: 'लिया', en: 'Taken' },
  food: { hi: 'कोई और पहले से खाना ला रहे हैं', en: 'Someone else is already bringing food' },
  bedH: { hi: 'आज रात का बिस्तर', en: 'A bed for tonight' },
  bedP: { hi: '"मुझे आज रात जगह चाहिए" कहें: सबसे पास का रैन बसेरा जिसमें जगह हो, और वहाँ तक रास्ता।', en: 'Say "I need a place tonight": the nearest night shelter with space, and the way there.' },
  beds: { hi: 'खाली', en: 'free' },
  sim: { hi: 'सिम्युलेटेड', en: 'Simulated' },
}

function Places() {
  const { pick } = useLang()
  const found = MISSPELT.map((said) => ({ said, lm: findLandmark(said) })).filter((x) => x.lm).slice(0, 4)
  return (
    <li className="rz-patch tone-indigo span-7">
      <h3>{pick(U.placesH)}</h3>
      <ul className="rz-spell">
        {found.map(({ said, lm }) => (
          <li key={said}>
            <s>{said}</s>
            <PixelIcon name="back" size={14} className="rz-spell-arrow" />
            <b>{pick(lm!.name)}</b>
          </li>
        ))}
      </ul>
      <p>{pick(U.placesP)}</p>
    </li>
  )
}

function Cold() {
  const { lang, pick } = useLang()
  const w = useWeather()
  return (
    <li className="rz-patch tone-madder span-5">
      <h3>{pick(U.coldH)}</h3>
      <ul className="rz-bars">
        {U.rows.map((r) => {
          const min = riskWindow({ tempC: w.c, windKmh: w.windKmh, who: r.who, noBlanket: r.noBlanket, medical: false }).windowMin
          return (
            <li key={r.t.en}>
              <span>{pick(r.t)}</span>
              <i style={{ inlineSize: `${Math.max(6, (min / 480) * 100)}%` }} />
              <b className="num">~{fmtWindow(min, lang)}</b>
            </li>
          )
        })}
      </ul>
      <p className="num">
        {pick(U.coldP)} {w.c}°C · {pick(U.coldNote)}
      </p>
    </li>
  )
}

function Once() {
  const { pick } = useLang()
  const [ojas, yash] = seedState(0).volunteers
  return (
    <li className="rz-patch tone-turmeric span-5">
      <h3>{pick(U.onceH)}</h3>
      <p>{pick(U.onceP)}</p>
      <div className="rz-claims">
        <div className="rz-claim is-mine">
          <b>{pick(ojas.name)}</b>
          <span className="rz-claim-stamp">{pick(U.stamped)}</span>
        </div>
        <div className="rz-claim">
          <b>{pick(yash.name)}</b>
          <span>
            {pick(U.taken)} {pick(ojas.name)}
          </span>
        </div>
        <div className="rz-claim">
          <PixelIcon name="bowl" size={14} />
          <span>{pick(U.food)}</span>
        </div>
      </div>
    </li>
  )
}

function Beds() {
  const { pick } = useLang()
  const shelters = [...seedState(0).shelters].sort((a, b) => b.free - a.free)
  return (
    <li className="rz-patch tone-cotton span-7">
      <h3>
        {pick(U.bedH)} <span className="rz-sim">{pick(U.sim)}</span>
      </h3>
      <p>{pick(U.bedP)}</p>
      <ul className="rz-beds">
        {shelters.map((x) => (
          <li key={x.id}>
            <span>{pick(x.name)}</span>
            <i aria-hidden="true">
              <i style={{ inlineSize: `${(x.free / x.capacity) * 100}%` }} />
            </i>
            <b className="num">
              {x.free} {pick(U.beds)}
            </b>
          </li>
        ))}
      </ul>
    </li>
  )
}

function Underneath() {
  const { pick } = useLang()
  return (
    <section className="rz-feat" aria-labelledby="rz-feat-h">
      <h2 id="rz-feat-h">{pick(S.underH)}</h2>
      <ul className="rz-quilt">
        <Places />
        <Cold />
        <Once />
        <Beds />
      </ul>
    </section>
  )
}

/* ---- AWS: the path one report takes, drawn ---- */

const ARCH = {
  phone: { name: { hi: 'फ़ोन का ब्राउज़र', en: 'The phone\'s browser' }, does: { hi: 'आवाज़, फ़ोटो, GPS', en: 'Voice, photo, GPS' } },
  amplify: { name: 'AWS Amplify Gen 3', does: { hi: 'साइट, CDN और API सर्वर। preview और production अलग, push होते ही deploy।', en: 'The site, CDN and API server. Preview and production apart; a push deploys.' } },
  out: [
    { name: 'Amplify Postgres', does: { hi: 'बचाव, स्वयंसेवक, स्टॉक, फ़ोटो। हर बदलाव लॉक के साथ।', en: 'Rescues, volunteers, stock, photos. Every change under a lock.' } },
    { name: 'Amazon Polly', does: { hi: 'Kiara की आवाज़, हिंदी और अंग्रेज़ी।', en: "Kiara's voice, Hindi and English." } },
    { name: 'Amazon Location Service', does: { hi: 'सूची से बाहर की जगहें, दिल्ली के भीतर।', en: 'Places off the list, inside Delhi.' } },
  ],
  iam: { hi: 'AWS IAM: सर्वर को सिर्फ़ यही तीन पहुँच', en: 'AWS IAM: the server reaches only these three' },
  logs: { name: 'Amazon CloudWatch', does: { hi: 'सर्वर और access logs', en: 'Server and access logs' } },
}

function Aws() {
  const { pick } = useLang()
  const ref = useRef<HTMLDivElement>(null)
  // The stitches carry a report down the path a few times when the drawing comes into view.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        el.classList.add('is-flowing')
        io.disconnect()
      }
    }, { threshold: 0.4 })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <section className="rz-aws" aria-labelledby="rz-aws-h">
      <div className="rz-aws-in">
        <div className="rz-aws-copy">
          <h2 id="rz-aws-h">{pick(S.awsH)}</h2>
          <p>{pick(S.awsP)}</p>
        </div>
        <div className="rz-arch" ref={ref}>
          <div className="rz-node is-phone">
            <b>{pick(ARCH.phone.name)}</b>
            <span>{pick(ARCH.phone.does)}</span>
          </div>
          <i className="rz-wire" aria-hidden="true" />
          <div className="rz-amp-row">
            <div className="rz-node is-amplify">
              <b>{ARCH.amplify.name}</b>
              <span>{pick(ARCH.amplify.does)}</span>
            </div>
            <div className="rz-node is-logs">
              <b>{ARCH.logs.name}</b>
              <span>{pick(ARCH.logs.does)}</span>
            </div>
          </div>
          <i className="rz-wire" aria-hidden="true" />
          <div className="rz-iam">
            <span className="rz-iam-label">{pick(ARCH.iam)}</span>
            <div className="rz-fan">
              {ARCH.out.map((n) => (
                <div key={n.name} className="rz-node">
                  <b>{n.name}</b>
                  <span>{pick(n.does)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ---- Why it works this way: each choice beside the piece of the app it shaped ---- */

const D = {
  voice: { t: { hi: 'आवाज़ पहले, हिंदी पहले', en: 'Voice first, Hindi first' }, d: { hi: 'ठिठुरते हाथों से टाइप करना मुश्किल है। एक बटन दबाइए और बोलिए; जवाब भी सुनाई देता है।', en: 'Typing with numb hands is hard. Hold one button and speak; the answer is spoken back.' } },
  one: { t: { hi: 'एक समय पर एक काम', en: 'One thing at a time' }, d: { hi: 'स्वयंसेवक को हर पल एक ही कदम दिखता है, और एक ही बड़ा बटन।', en: 'A volunteer sees one step at a time, and one big button.' } },
  night: { t: { hi: 'रात के लिए बना', en: 'Made for the night' }, d: { hi: 'ऐप गहरे नील पर, बड़े अक्षरों में। यह पेज रज़ाई के रंगों में: जो हम पहुँचाते हैं।', en: 'The app is deep indigo with large type. This page wears a quilt\'s colours: what we deliver.' } },
  data: { t: { hi: 'जानकारी कम, सच्ची', en: 'Little data, honest data' }, d: { hi: 'जो असली नहीं, उस पर "सिम्युलेटेड" लिखा है।', en: 'Anything not real yet says "simulated".' } },
  name: { hi: 'नाम', en: 'Name' },
  phone: { hi: 'फ़ोन नंबर', en: 'Phone number' },
  photo: { hi: 'फ़ोटो', en: 'Photo' },
  notTaken: { hi: 'नहीं लिया जाता', en: 'Never asked' },
  deleted: { hi: 'बचाव पूरा होते ही मिटती है', en: 'Deleted when the rescue closes' },
  swatches: [
    { c: 'var(--rz-indigo)', n: { hi: 'नील', en: 'Indigo' } },
    { c: 'var(--rz-madder)', n: { hi: 'मजीठ', en: 'Madder' } },
    { c: 'var(--rz-turmeric)', n: { hi: 'हल्दी', en: 'Turmeric' } },
    { c: 'var(--rz-cotton)', n: { hi: 'सूती', en: 'Cotton' } },
  ],
}

function Design() {
  const { pick, t } = useLang()
  return (
    <section className="rz-design" aria-labelledby="rz-design-h">
      <h2 id="rz-design-h">{pick(S.designH)}</h2>
      <div className="rz-design-cols">
        <div className="rz-why">
          <div className="rz-why-show" aria-hidden="true">
            <span className="rz-mic">
              <PixelIcon name="mic" size={26} />
            </span>
            <b>{t('holdToSpeak')}</b>
          </div>
          <h3>{pick(D.voice.t)}</h3>
          <p>{pick(D.voice.d)}</p>
        </div>
        <div className="rz-why">
          <div className="rz-why-show" aria-hidden="true">
            <ol className="rz-vsteps">
              <li className="is-on"><span className="num">1</span>{t('vstep1')}</li>
              <li><span className="num">2</span>{t('vstep2')}</li>
              <li><span className="num">3</span>{t('vstep3')}</li>
            </ol>
          </div>
          <h3>{pick(D.one.t)}</h3>
          <p>{pick(D.one.d)}</p>
        </div>
        <div className="rz-why">
          <div className="rz-why-show is-cotton">
            <ul className="rz-swatches">
              {D.swatches.map((x) => (
                <li key={x.n.en}>
                  <i style={{ background: x.c }} />
                  {pick(x.n)}
                </li>
              ))}
            </ul>
          </div>
          <h3>{pick(D.night.t)}</h3>
          <p>{pick(D.night.d)}</p>
        </div>
        <div className="rz-why">
          <div className="rz-why-show">
            <dl className="rz-privacy">
              <div><dt>{pick(D.name)}</dt><dd>{pick(D.notTaken)}</dd></div>
              <div><dt>{pick(D.phone)}</dt><dd>{pick(D.notTaken)}</dd></div>
              <div><dt>{pick(D.photo)}</dt><dd>{pick(D.deleted)}</dd></div>
            </dl>
          </div>
          <h3>{pick(D.data.t)}</h3>
          <p>{pick(D.data.d)}</p>
        </div>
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

/** The team, sewn on like a quilt's maker's label. */
function Team() {
  const { pick } = useLang()
  return (
    <section className="rz-team" aria-labelledby="rz-team-h">
      <div className="rz-label">
        <h2 id="rz-team-h">{pick(S.teamH)}</h2>
        <ul>
          {TEAM.map((m) => (
            <li key={m.n.en}>
              {pick(m.n)}
              {m.lead && <span>{pick(S.lead)}</span>}
            </li>
          ))}
        </ul>
        <p>{pick(S.teamP)}</p>
      </div>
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
