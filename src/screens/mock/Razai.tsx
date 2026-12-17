import { useMemo, useState } from 'react'
import { describe, extract } from '../../api/agent'
import { fmtWindow, riskWindow, urgencyFromWindow } from '../../api/risk'
import { useWeather } from '../../lib/hooks'
import { useLang } from '../../lib/i18n'
import { C } from './copy'
import { RescueScene } from './RescueScene'
import './razai.css'

/**
 * Theme mock: razai and block print. Indigo, madder and turmeric on unbleached cotton.
 * The hero is a quilt of four patches, one per step. A running stitch sews them together
 * in order; when it reaches the last patch, the person's patch turns from cold indigo to
 * warm madder: covered.
 */

/** A hand-block "buti": one small flower, repeated as a border. */
function Buti({ id, color, accent }: { id: string; color: string; accent: string }) {
  return (
    <pattern id={id} width="28" height="28" patternUnits="userSpaceOnUse">
      <g transform="translate(14 14)">
        {[0, 60, 120, 180, 240, 300].map((a) => (
          <ellipse key={a} rx="2.6" ry="5.6" cy="-5.6" fill={color} transform={`rotate(${a})`} />
        ))}
        <circle r="2.4" fill={accent} />
      </g>
      <circle cx="0" cy="0" r="1.4" fill={color} />
      <circle cx="28" cy="0" r="1.4" fill={color} />
      <circle cx="0" cy="28" r="1.4" fill={color} />
      <circle cx="28" cy="28" r="1.4" fill={color} />
    </pattern>
  )
}

function BlockBorder({ className = '' }: { className?: string }) {
  return (
    <svg className={`rz-border ${className}`} aria-hidden="true" preserveAspectRatio="none">
      <defs>
        <Buti id="rz-buti" color="#b13a2b" accent="#1f2d5c" />
      </defs>
      <rect width="100%" height="100%" fill="url(#rz-buti)" />
    </svg>
  )
}

const EXAMPLES = [
  'ITO flyover ke neeche ek buzurg so rahe hain, kambal nahi hai',
  'Nizamuddin dargah ke paas teen chhote bachche baithe hain',
  'India Gate ke paas ek aadmi behosh pada hai',
]

const T = {
  title: { hi: 'खुद आज़माइए', en: 'Try it yourself' },
  label: { hi: 'जैसे किसी दोस्त से कहेंगे, वैसे एक वाक्य लिखिए', en: 'Type a sentence the way you would say it to a friend' },
  hint: { hi: 'यह वही पार्सर और जोखिम का अंदाज़ा है जो ऐप में चलता है। कोई रिपोर्ट नहीं भेजी जाती।', en: 'This is the same parser and risk estimate the app runs. Nothing is reported.' },
  understood: { hi: 'सहायक ने समझा', en: 'Sahayak understood' },
  place: { hi: 'जगह', en: 'Place' },
  noPlace: { hi: 'जगह नहीं मिली: सहायक पूछेगा', en: 'No place found: Sahayak will ask' },
  who: { hi: 'कौन', en: 'Who' },
  blanket: { hi: 'कंबल', en: 'Blanket' },
  none: { hi: 'नहीं है', en: 'None' },
  notSaid: { hi: 'नहीं बताया', en: 'Not said' },
  urgency: { hi: 'ज़रूरत', en: 'Urgency' },
  u: [{ hi: 'मदद चाहिए', en: 'Needs help' }, { hi: 'ज़रूरी', en: 'Urgent' }, { hi: 'बहुत ज़रूरी', en: 'Critical' }],
  call112: { hi: 'यह गंभीर लगता है: पहले 112 पर कॉल करें', en: 'This sounds serious: call 112 first' },
  danger: { hi: 'में ठंड खतरनाक', en: 'to serious cold risk' },
  dangerNow: { hi: 'अभी: पहले 112', en: 'Now: 112 first' },
  feels: { hi: 'महसूस', en: 'Feels like' },
  wind: { hi: 'हवा', en: 'wind' },
  live: { hi: 'दिल्ली, अभी (Open-Meteo)', en: 'Delhi, now (Open-Meteo)' },
  demoT: { hi: 'डेमो तापमान', en: 'demo temperature' },
  note: { hi: 'अंदाज़ा है, डॉक्टरी सलाह नहीं', en: 'An estimate, not medical advice' },
}

/** The real parser and time-to-danger model, on cotton. Nothing is sent anywhere. */
function TryIt() {
  const { lang, pick } = useLang()
  const weather = useWeather()
  const [text, setText] = useState(EXAMPLES[0])
  const e = useMemo(() => extract(text), [text])
  const risk = riskWindow({ tempC: weather.c, windKmh: weather.windKmh, who: e.who, noBlanket: e.noBlanket, medical: e.medical })
  const urgency = urgencyFromWindow(risk.windowMin, e.medical)
  // Cells show the window against the longest possible one (8 hours).
  const cells = e.medical ? 0 : Math.max(1, Math.round((risk.windowMin / 480) * 12))
  return (
    <section className="rz-try" aria-labelledby="rz-try-h">
      <div className="rz-try-in">
        <h2 id="rz-try-h">{pick(T.title)}</h2>
        <label className="rz-try-label" htmlFor="rz-try-input">{pick(T.label)}</label>
        <textarea id="rz-try-input" className="rz-try-input" rows={2} value={text} onChange={(ev) => setText(ev.target.value)} />
        <div className="rz-chips">
          {EXAMPLES.map((x) => (
            <button key={x} className={`rz-chip${x === text ? ' on' : ''}`} onClick={() => setText(x)} aria-pressed={x === text}>
              {x}
            </button>
          ))}
        </div>
        <p className="rz-try-hint">{pick(T.hint)}</p>
      </div>

      <article className="rz-card rz-heard" aria-live="polite" aria-label={pick(T.understood)}>
        <BlockBorder className="rz-border-card" />
        <div className="rz-card-body">
          <h3>{pick(T.understood)}</h3>
          {e.medical && <p className="rz-112">{pick(T.call112)}</p>}
          <dl className="rz-facts">
            <div>
              <dt>{pick(T.place)}</dt>
              <dd>{e.landmark ? pick(e.landmark.name) : pick(T.noPlace)}</dd>
            </div>
            <div>
              <dt>{pick(T.who)}</dt>
              <dd>{describe(e, lang)}</dd>
            </div>
            <div>
              <dt>{pick(T.blanket)}</dt>
              <dd>{e.noBlanket ? pick(T.none) : pick(T.notSaid)}</dd>
            </div>
            <div>
              <dt>{pick(T.urgency)}</dt>
              <dd className={`rz-u rz-u${urgency}`}>{pick(T.u[urgency - 1])}</dd>
            </div>
          </dl>
          <div className="rz-risk">
            <b>{e.medical ? pick(T.dangerNow) : `~${fmtWindow(risk.windowMin, lang)} ${pick(T.danger)}`}</b>
            <div className="rz-cells" aria-hidden="true">
              {Array.from({ length: 12 }, (_, i) => <i key={i} className={i < cells ? 'left' : ''} />)}
            </div>
            <small className="num">
              {weather.c}°C · {pick(T.wind)} {weather.windKmh} km/h · {pick(T.feels)} {risk.feelsC}°C · {weather.live ? pick(T.live) : pick(T.demoT)} · {pick(T.note)}
            </small>
          </div>
        </div>
      </article>
    </section>
  )
}

export function Razai() {
  const { lang, setLang, pick } = useLang()

  return (
    <div className="rz">
      <BlockBorder className="rz-border-top" />
      <header className="rz-top">
        <a className="rz-word" href="#/about">
          <b>{pick(C.name)}</b>
          <span>Sardi Sahayak</span>
        </a>
        <button className="rz-lang" onClick={() => setLang(lang === 'hi' ? 'en' : 'hi')}>{pick(C.other)}</button>
        <a className="rz-cta rz-cta-sm" href="#/report">{pick(C.open)}</a>
      </header>

      <section className="rz-hero">
        <div className="rz-copy">
          <h1>{lang === 'hi' ? 'हर रात, एक और कंबल।' : 'Every night, one more blanket.'}</h1>
          <p>{pick(C.sub)}</p>
          <div className="rz-actions">
            <a className="rz-cta" href="#/report">{pick(C.open)}</a>
            <a className="rz-link" href="#/control">{lang === 'hi' ? 'कंट्रोल रूम देखें' : 'See the control room'}</a>
          </div>
        </div>

        <RescueScene />
      </section>

      <TryIt />

      <section className="rz-sample" aria-label={lang === 'hi' ? 'एक बचाव' : 'One rescue'}>
        <article className="rz-card">
          <BlockBorder className="rz-border-card" />
          <div className="rz-card-body">
            <span className="rz-stamp">{pick(C.card.state)}</span>
            <p className="rz-id num">R-102</p>
            <h2>{pick(C.card.place)}</h2>
            <p className="rz-who">{pick(C.card.who)}</p>
            <div className="rz-risk">
              <b>{pick(C.card.risk)}</b>
              <div className="rz-cells" role="img" aria-label={pick(C.card.risk)}>
                {Array.from({ length: 12 }, (_, i) => <i key={i} className={i < 7 ? 'left' : ''} />)}
              </div>
              <small>{pick(C.card.feels)}</small>
            </div>
          </div>
        </article>
        <ol className="rz-steps">
          {C.steps.map((st, i) => (
            <li key={i}>
              <span className="rz-n num">{i + 1}</span>
              <div>
                <h3>{pick(st.t)}</h3>
                <p>{pick(st.d)}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
      <footer className="rz-foot">{pick(C.foot)}</footer>
      <BlockBorder className="rz-border-bottom" />
    </div>
  )
}
