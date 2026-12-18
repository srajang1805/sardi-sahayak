import { useEffect, useRef, useState } from 'react'
import { useLang } from '../../lib/i18n'
import { C } from './copy'

/**
 * One rescue told as a dabu (resist-print) scene: cotton shapes on indigo, madder and turmeric
 * for warmth. A passer-by calls in someone shivering under a street lamp, a volunteer walks the
 * stitched route with a folded razai, and it unfolds over them. Reduced motion shows the last frame.
 */

const LOOP = 12 // seconds
const ROUTE = 'M34 240 C 100 216, 170 258, 246 240'
// Act boundaries, in seconds: call, dispatch, walk, blanket.
const ACTS = [0, 2.6, 4, 8]

const clamp = (x: number) => Math.max(0, Math.min(1, x))
const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a))
const out = (x: number) => 1 - (1 - x) ** 3
const inOut = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2)
const WAVES = 'q20 -7 40 0 t40 0 '.repeat(7)
const lerp = (a: number, b: number, k: number) => a + (b - a) * k

export function RescueScene() {
  const { lang, pick } = useLang()
  const route = useRef<SVGPathElement>(null)
  const [t, setT] = useState(10.5) // the covered frame, for reduced motion and first paint
  const [walker, setWalker] = useState({ x: 34, y: 240 })

  useEffect(() => {
    const el = route.current
    if (!el) return
    const len = el.getTotalLength()
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setWalker(el.getPointAtLength(len))
      return
    }
    // Runs only while the scene is on screen and the tab is visible; it picks up where it paused.
    let raf = 0
    let clock = 0
    let last = 0
    let seen = true
    const tick = (now: number) => {
      clock += Math.min(now - (last || now), 100)
      last = now
      const s = (clock / 1000) % LOOP
      setT(s)
      const p = el.getPointAtLength(inOut(seg(s, 4, 8)) * len)
      setWalker({ x: p.x, y: p.y })
      raf = requestAnimationFrame(tick)
    }
    const sync = () => {
      const run = seen && !document.hidden
      if (run && !raf) {
        last = 0
        raf = requestAnimationFrame(tick)
      } else if (!run && raf) {
        cancelAnimationFrame(raf)
        raf = 0
      }
    }
    const svg = el.ownerSVGElement ?? el
    const io = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting
      sync()
    })
    io.observe(svg)
    document.addEventListener('visibilitychange', sync)
    sync()
    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])

  const act = ACTS.findLastIndex((a) => t >= a)
  const cover = out(seg(t, 8.5, 9.6)) // razai over the shoulders
  const cold = 1 - cover
  const walking = t > 4 && t < 8
  const swing = walking ? Math.sin(t * 13) * 20 : 0
  const bob = walking ? Math.abs(Math.sin(t * 13)) * -1.5 : 0
  const fly = out(seg(t, 8, 8.6)) // folded razai leaves the volunteer's arms
  const fold = { x: lerp(walker.x + 6, 270, fly), y: lerp(walker.y - 44, 206, fly) }
  const scene = seg(t, 0, 0.5) * (1 - seg(t, LOOP - 0.6, LOOP))
  const caller = 1 - seg(t, 2.4, 3.2)
  const helper = seg(t, 2.6, 3.4)
  const cells = Math.max(5, 12 - Math.floor(seg(t, 0.6, 8) * 7))
  const lamp = 0.15 + 0.03 * Math.sin(t * 9) * cold + 0.12 * cover
  const drift = -((t * 7) % 80)

  return (
    <figure className="rz-scene">
      <svg viewBox="0 56 400 244" role="img" aria-labelledby="rz-scene-cap">
        <defs>
          <filter id="rz-ink" x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="1" seed="7" />
            <feDisplacementMap in="SourceGraphic" scale="1.8" />
          </filter>
          <pattern id="rz-buti-sm" width="9" height="9" patternUnits="userSpaceOnUse">
            <rect width="9" height="9" fill="#b13a2b" />
            <circle cx="4.5" cy="4.5" r="1.5" fill="#e2b45a" />
            <circle cx="0" cy="0" r="0.9" fill="#f3e9d6" />
            <circle cx="9" cy="9" r="0.9" fill="#f3e9d6" />
          </pattern>
          <radialGradient id="rz-warm">
            <stop offset="0" stopColor="#e2b45a" stopOpacity="0.55" />
            <stop offset="1" stopColor="#e2b45a" stopOpacity="0" />
          </radialGradient>
          <clipPath id="rz-drape">
            <rect x="240" y="196" width="90" height={52 * cover} />
          </clipPath>
        </defs>

        <rect y="56" width="400" height="244" fill="#1f2d5c" />
        <g opacity={scene}>
          {/* Printed by hand: the still layer gets a slightly rough edge. */}
          <g filter="url(#rz-ink)">
            <circle cx="62" cy="100" r="15" fill="#f3e9d6" />
            <circle cx="69" cy="95" r="13" fill="#1f2d5c" />
            {[[140, 84], [196, 112], [236, 74], [112, 136], [364, 92], [26, 150]].map(([x, y], i) => (
              <path key={i} d={`M${x} ${y - 4} L${x + 1.2} ${y - 1.2} L${x + 4} ${y} L${x + 1.2} ${y + 1.2} L${x} ${y + 4} L${x - 1.2} ${y + 1.2} L${x - 4} ${y} L${x - 1.2} ${y - 1.2}Z`} fill="#f3e9d6" opacity="0.7" />
            ))}
            <rect x="0" y="240" width="400" height="60" fill="#18234a" />
            <path d="M0 241 H400" stroke="#f3e9d6" strokeWidth="1.5" strokeDasharray="6 5" opacity="0.5" />
            <rect x="318" y="96" width="4" height="144" fill="#f3e9d6" />
            <path d="M320 98 Q320 86 306 86 H300" fill="none" stroke="#f3e9d6" strokeWidth="3" />
            <path d="M290 84 H308 L303 94 H295Z" fill="#d9a23a" />
          </g>

          {/* Kohra drifting past */}
          {[150, 205].map((y, i) => (
            <path
              key={y}
              transform={`translate(${i ? drift * 0.6 : drift} 0)`}
              d={`M-80 ${y} ${WAVES} v10 H-80Z`}
              fill="#f3e9d6"
              opacity={0.07 * (1 - cover * 0.5)}
            />
          ))}

          {/* Lamp light, which warms once the razai is on */}
          <polygon points="295,94 303,94 336,240 246,240" fill="#d9a23a" opacity={lamp} />
          <circle cx="284" cy="222" r={20 + 70 * cover} fill="url(#rz-warm)" opacity={cover} />

          {/* The route, sewn in as the volunteer is sent */}
          <path ref={route} d={ROUTE} fill="none" stroke="#d9a23a" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="7 6" pathLength={100} strokeDashoffset={0} opacity={0.25} />
          <path d={ROUTE} fill="none" stroke="#d9a23a" strokeWidth="2.5" strokeLinecap="round" pathLength={100} strokeDasharray={`${out(seg(t, 2.8, 4)) * 100} 100`} opacity="0.9" className="rz-route" />

          {/* Someone sitting out in the cold */}
          <g transform={`translate(${Math.sin(t * 38) * 0.9 * cold} 0)`}>
            <path d="M262 241 C262 229 272 225 281 229 L283 241Z" fill="#f3e9d6" />
            <path d="M274 241 C270 222 275 206 288 204 C300 206 306 222 306 241Z" fill="#f3e9d6" />
            <circle cx="286" cy="195" r="8" fill="#f3e9d6" />
          </g>
          {[0, 1, 2].map((i) => {
            const ph = (t * 0.8 + i / 3) % 1
            return <circle key={i} cx={274 - ph * 14} cy={196 - ph * 22} r={2 + ph * 3} fill="#f3e9d6" opacity={(1 - ph) * 0.5 * cold} />
          })}

          {/* The razai, unfolding over their shoulders */}
          <g clipPath="url(#rz-drape)">
            <path d="M255 242 C255 220 268 202 288 200 C306 202 315 220 315 242Z" fill="url(#rz-buti-sm)" />
            <path d="M260 241 C260 223 271 207 288 205 C303 207 310 223 310 241" fill="none" stroke="#f3e9d6" strokeWidth="1.2" strokeDasharray="3 3" />
          </g>

          {/* Warmth rising off the razai */}
          {cover > 0.6 &&
            [0, 1, 2].map((i) => {
              const ph = (t * 0.6 + i / 3) % 1
              const x = 274 + i * 13
              return (
                <path
                  key={i}
                  d={`M${x} ${196 - ph * 30} q4 -5 0 -10 t0 -10`}
                  fill="none"
                  stroke="#e2b45a"
                  strokeWidth="2"
                  strokeLinecap="round"
                  opacity={Math.sin(ph * Math.PI) * (cover - 0.6) * 2.2}
                />
              )
            })}

          {/* The passer-by who called it in */}
          <g opacity={caller * 0.9}>
            <rect x="358" y="214" width="4" height="26" fill="#f3e9d6" />
            <rect x="366" y="214" width="4" height="26" fill="#f3e9d6" />
            <rect x="356" y="178" width="16" height="38" rx="5" fill="#f3e9d6" />
            <circle cx="364" cy="170" r="7" fill="#f3e9d6" />
            <rect x="353" y="164" width="4" height="9" rx="1" fill="#d9a23a" />
            {[0, 1, 2].map((i) => {
              const ph = (t * 1.1 + i / 3) % 1
              const r = 6 + ph * 18
              return <path key={i} d={`M${350 - r * 0.45} ${168 - r} Q${350 - r * 1.15} 168 ${350 - r * 0.45} ${168 + r}`} fill="none" stroke="#f3e9d6" strokeWidth="2" strokeLinecap="round" opacity={(1 - ph) * caller} />
            })}
          </g>

          {/* The volunteer, in turmeric, with a folded razai */}
          <g transform={`translate(${walker.x} ${walker.y + bob})`} opacity={helper}>
            <rect x="-5" y="-22" width="4" height="22" rx="1" fill="#f3e9d6" transform={`rotate(${swing} -3 -22)`} />
            <rect x="1" y="-22" width="4" height="22" rx="1" fill="#f3e9d6" transform={`rotate(${-swing} 3 -22)`} />
            <rect x="-8" y="-52" width="16" height="32" rx="5" fill="#d9a23a" />
            <circle cx="0" cy="-60" r="7" fill="#f3e9d6" />
          </g>
          {fly < 1 && (
            <g transform={`translate(${fold.x} ${fold.y}) rotate(${fly * -12})`} opacity={helper}>
              <rect x="-2" y="-2" width="20" height="13" rx="2" fill="url(#rz-buti-sm)" stroke="#f3e9d6" strokeWidth="1" />
            </g>
          )}

          {/* Time left before serious cold risk: it stops draining when the razai arrives. */}
          <g transform="translate(22 266)">
            {Array.from({ length: 12 }, (_, i) => (
              <rect key={i} x={i * 13} y="0" width="10" height="10" rx="1.5" fill={i < cells ? (cover > 0.5 ? '#d9a23a' : '#b13a2b') : 'none'} stroke="#f3e9d6" strokeOpacity="0.35" />
            ))}
          </g>
        </g>
      </svg>
      <ol className="rz-acts">
        {C.steps.map((s, i) => (
          <li key={i} className={i === act ? 'on' : i < act ? 'done' : ''} aria-current={i === act ? 'step' : undefined}>
            <span className="num">{i + 1}</span>
            {pick(s.t)}
          </li>
        ))}
      </ol>
      <figcaption id="rz-scene-cap" className="sr-only">
        {lang === 'hi'
          ? 'एक राहगीर फ़ोन करके बताता है कि स्ट्रीट लैंप के नीचे कोई ठंड में काँप रहा है। कंबल लिए एक स्वयंसेवक सिले हुए रास्ते पर चलकर आता है, रज़ाई उन पर खुल जाती है, और खतरे का समय घटना रुक जाता है।'
          : 'A passer-by phones in someone shivering under a street lamp. A volunteer walks the stitched route with a folded razai, it unfolds over their shoulders, and the time-to-danger meter stops draining.'}
      </figcaption>
    </figure>
  )
}
