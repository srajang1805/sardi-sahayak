import { useEffect, useMemo, useState } from 'react'
import { describe, extract } from '../../api/agent'
import { fmtWindow, riskWindow, urgencyFromWindow } from '../../api/risk'
import { useWeather } from '../../lib/hooks'
import { PixelIcon } from '../../components/ui'
import { useLang } from '../../lib/i18n'
import { prefetchReporter } from '../../lib/screens'
import { C } from './copy'
import { RescueScene } from './RescueScene'
import { Details, StorySection } from './Showcase'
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
  lede: {
    hi: 'एक वाक्य लिखिए, जैसे किसी दोस्त से कहेंगे। साथ में वही खबर बनती है जो सबसे पास के स्वयंसेवक के फ़ोन पर जाएगी।',
    en: 'Write a sentence the way you would tell a friend. Beside it is the alert the nearest volunteer\'s phone would get.',
  },
  label: { hi: 'आपका वाक्य', en: 'Your sentence' },
  orTry: { hi: 'या इनमें से एक:', en: 'Or one of these:' },
  hint: { hi: 'वही पार्सर और जोखिम का अंदाज़ा जो ऐप में चलता है। कुछ भेजा नहीं जाता।', en: 'The same parser and risk estimate the app runs. Nothing is sent.' },
  band: { hi: 'स्वयंसेवक के फ़ोन पर', en: "On a volunteer's phone" },
  fresh: { hi: 'नई खबर', en: 'New alert' },
  near: { hi: 'के पास', en: 'near' },
  noPlace: { hi: 'जगह नहीं मिली: सहायक पूछेगा', en: 'No place yet: Sahayak will ask' },
  noBlanket: { hi: 'कंबल नहीं है', en: 'No blanket' },
  blanketNotSaid: { hi: 'कंबल के बारे में नहीं बताया', en: 'Blanket not mentioned' },
  u: [{ hi: 'मदद चाहिए', en: 'Needs help' }, { hi: 'ज़रूरी', en: 'Urgent' }, { hi: 'बहुत ज़रूरी', en: 'Critical' }],
  call112: { hi: 'यह गंभीर लगता है: पहले 112 पर कॉल करें', en: 'This sounds serious: call 112 first' },
  danger: { hi: 'गंभीर ठंड के खतरे तक', en: 'to serious cold' },
  dangerNow: { hi: 'अभी: पहले 112', en: 'Now: 112 first' },
  feels: { hi: 'महसूस', en: 'feels like' },
  wind: { hi: 'हवा', en: 'wind' },
  live: { hi: 'दिल्ली, अभी (Open-Meteo)', en: 'Delhi, now (Open-Meteo)' },
  demoT: { hi: 'डेमो तापमान', en: 'demo temperature' },
  note: { hi: 'अंदाज़ा है, डॉक्टरी सलाह नहीं', en: 'An estimate, not medical advice' },
}

/** The real parser and time-to-danger model, turning a sentence into a volunteer's alert. Nothing is sent. */
function TryIt() {
  const { lang, pick } = useLang()
  const weather = useWeather()
  const [text, setText] = useState(EXAMPLES[0])
  const e = useMemo(() => extract(text), [text])
  const risk = riskWindow({ tempC: weather.c, windKmh: weather.windKmh, who: e.who, noBlanket: e.noBlanket, medical: e.medical })
  const urgency = urgencyFromWindow(risk.windowMin, e.medical)
  // Cells show the window against the longest possible one (8 hours).
  const cells = e.medical ? 0 : Math.max(1, Math.round((risk.windowMin / 480) * 12))
  const who = describe(e, lang)
  const place = e.landmark ? pick(e.landmark.name) : null
  const headline = place ? (lang === 'hi' ? `${place} ${pick(T.near)}, ${who}` : `${who} ${pick(T.near)} ${place}`) : who
  // The alert is re-stamped whenever what Sahayak understood changes, not on every keystroke.
  const stamp = [headline, e.noBlanket, e.medical, urgency].join('|')
  return (
    <section className="rz-try" aria-labelledby="rz-try-h">
      <div className="rz-try-in">
        <div className="rz-try-say">
          <h2 id="rz-try-h">{pick(T.title)}</h2>
          <p className="rz-try-lede">{pick(T.lede)}</p>
          <label className="rz-try-label" htmlFor="rz-try-input">
            {pick(T.label)}
          </label>
          <textarea id="rz-try-input" className="rz-try-input" rows={3} value={text} onChange={(ev) => setText(ev.target.value)} spellCheck={false} />
          <p className="rz-try-or">{pick(T.orTry)}</p>
          <div className="rz-chips">
            {EXAMPLES.map((x) => (
              <button key={x} className={`rz-chip${x === text ? ' on' : ''}`} onClick={() => setText(x)} aria-pressed={x === text}>
                {x}
              </button>
            ))}
          </div>
          <p className="rz-try-hint">{pick(T.hint)}</p>
        </div>

        <article className="rz-alert" aria-live="polite" aria-label={pick(T.band)}>
          <header className="rz-alert-band">
            <span>{pick(T.fresh)}</span>
            <span>{pick(T.band)}</span>
          </header>
          <div className="rz-alert-body" key={stamp}>
            {e.medical && <p className="rz-112">{pick(T.call112)}</p>}
            <h3>{headline}</h3>
            <ul className="rz-alert-facts">
              <li className={place ? '' : 'is-missing'}>
                <PixelIcon name="pin" size={18} />
                {place ?? pick(T.noPlace)}
              </li>
              <li>
                <PixelIcon name="bundle" size={18} />
                {e.noBlanket ? pick(T.noBlanket) : pick(T.blanketNotSaid)}
              </li>
              <li className={`rz-u rz-u${urgency}`}>
                <PixelIcon name="lamp" size={18} />
                {pick(T.u[urgency - 1])}
              </li>
            </ul>
            <div className="rz-risk">
              <b>{e.medical ? pick(T.dangerNow) : `~${fmtWindow(risk.windowMin, lang)}`}</b>
              {!e.medical && <span>{pick(T.danger)}</span>}
              <div className="rz-cells" aria-hidden="true">
                {Array.from({ length: 12 }, (_, i) => (
                  <i key={i} className={i < cells ? 'left' : ''} />
                ))}
              </div>
              <small className="num">
                {weather.c}°C · {pick(T.wind)} {weather.windKmh} km/h · {pick(T.feels)} {risk.feelsC}°C · {weather.live ? pick(T.live) : pick(T.demoT)} · {pick(T.note)}
              </small>
            </div>
          </div>
        </article>
      </div>
    </section>
  )
}

export function Razai() {
  const { lang, setLang, pick } = useLang()
  useEffect(prefetchReporter, [])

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
            <a className="rz-link" href="#/volunteer">{lang === 'hi' ? 'स्वयंसेवक की स्क्रीन' : 'Volunteer screen'}</a>
            <a className="rz-link" href="#/control">{lang === 'hi' ? 'कंट्रोल रूम देखें' : 'See the control room'}</a>
          </div>
        </div>

        <RescueScene />
      </section>

      <StorySection />

      <TryIt />

      <Details />

      <footer className="rz-foot">{pick(C.foot)}</footer>
      <BlockBorder className="rz-border-bottom" />
    </div>
  )
}
