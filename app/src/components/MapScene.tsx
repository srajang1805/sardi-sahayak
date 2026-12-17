import { useEffect, useRef } from 'react'

/**
 * One rescue, acted out on the landing page's level map: a volunteer carries a blanket
 * along the road, stops by someone sitting out in the cold, wraps the blanket around
 * them and walks them to the shelter. Pixel silhouettes with no faces, on a 1-unit grid
 * of the map's 320 x 240 board. Runs only while the map is on screen; under reduced
 * motion it is a still picture of the outcome.
 */

type R = [x: number, y: number, w: number, h: number]
type Px = [fill: string, ...rects: R[]]

const COAT = 'var(--roast)'
const SKIN = 'var(--shell)'
const CAP = 'var(--paper)'
const SCARF = 'var(--ember)'
const BOOTS = '#6b5640'
const BLANKET = 'var(--glow)'
const STRIPE = 'var(--ember)'
const COLD = 'var(--cold)'
const COLD_2 = '#5f8eab'

// Drawn facing right, feet at the origin.
const VOLUNTEER: Px[] = [
  [CAP, [-1, -15, 3, 1], [-2, -14, 4, 1]],
  [SKIN, [-2, -13, 4, 3]],
  [SCARF, [-2, -10, 5, 1]],
  [COAT, [-3, -9, 6, 6], [3, -8, 1, 4]],
]
const VOL_BUNDLE: Px[] = [
  [BLANKET, [-6, -11, 3, 6]],
  [STRIPE, [-6, -9, 3, 1]],
]
const LEGS_A: Px[] = [[BOOTS, [-2, -3, 1, 3], [1, -3, 1, 3]]]
const LEGS_B: Px[] = [[BOOTS, [-3, -3, 1, 2], [-1, -3, 1, 3], [2, -3, 1, 2]]]

// Sitting, knees up, head down.
const SIT_COLD: Px[] = [
  [COLD, [-2, -10, 3, 3], [-3, -7, 4, 4], [1, -6, 3, 3]],
  [COLD_2, [-3, -3, 7, 3]],
]
const SIT_WARM: Px[] = [
  [SKIN, [-2, -11, 3, 2]],
  [BLANKET, [-4, -9, 8, 9]],
  [STRIPE, [-4, -6, 8, 1], [-4, -3, 8, 1]],
]
const STAND_WARM: Px[] = [
  [SKIN, [-1, -13, 3, 2]],
  [BLANKET, [-3, -11, 6, 9]],
  [STRIPE, [-3, -8, 6, 1], [-3, -5, 6, 1]],
]
const FLY: Px[] = [
  [BLANKET, [-2, -3, 5, 4]],
  [STRIPE, [-2, -1, 5, 1]],
]

function Sprite({ px }: { px: Px[] }) {
  return (
    <>
      {px.map(([fill, ...rects], i) => (
        <g key={i} fill={fill}>
          {rects.map(([x, y, w, h], j) => (
            <rect key={j} x={x} y={y} width={w} height={h} />
          ))}
        </g>
      ))}
    </>
  )
}

// Where things happen, as lengths along the road.
const LEVEL_AT = [0, 224, 544, 788]
const PERSON_L = 660 // the person sits beside this point of the road
const STOP_L = 690 // the volunteer stops just past them and turns back
const FOLLOW = 24 // walking together, the person is this far behind
// Sprites are drawn on a 1-unit grid and shown at 2x, so each pixel is 2 board units.
const S = 2

// Timeline of one loop, in ms.
const T = { appear: 500, walkEnd: 6500, fly: 7100, giveEnd: 8100, arrive: 9700, gone: 10200, loop: 13000 }

const lerp = (a: number, b: number, k: number) => a + (b - a) * Math.min(1, Math.max(0, k))

export function MapScene({ road, onReach }: { road: string; onReach: (level: number) => void }) {
  const svgPath = useRef<SVGPathElement>(null)
  const vol = useRef<SVGGElement>(null)
  const bundle = useRef<SVGGElement>(null)
  const legsA = useRef<SVGGElement>(null)
  const legsB = useRef<SVGGElement>(null)
  const sitCold = useRef<SVGGElement>(null)
  const sitWarm = useRef<SVGGElement>(null)
  const standWarm = useRef<SVGGElement>(null)
  const fly = useRef<SVGGElement>(null)
  const warmth = useRef<SVGGElement>(null)
  const root = useRef<SVGGElement>(null)
  const onReachRef = useRef(onReach)
  useEffect(() => {
    onReachRef.current = onReach
  })

  useEffect(() => {
    const path = svgPath.current
    if (!path) return
    const at = (l: number) => path.getPointAtLength(Math.max(0, Math.min(path.getTotalLength(), l)))
    const show = (el: SVGGElement | null, on: boolean) => el?.setAttribute('visibility', on ? 'visible' : 'hidden')
    const place = (el: SVGGElement | null, x: number, y: number, face = 1) =>
      el?.setAttribute('transform', `translate(${x} ${y}) scale(${face * S} ${S})`)
    const person = at(PERSON_L)
    const seat = { x: person.x, y: person.y + 26 }
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches

    if (reduce) {
      // The outcome, held still: wrapped, warm, with the volunteer beside them.
      const p = at(STOP_L)
      place(vol.current, p.x, p.y + 5, -1)
      show(bundle.current, false)
      show(legsA.current, true)
      show(legsB.current, false)
      show(sitCold.current, false)
      show(sitWarm.current, true)
      show(standWarm.current, false)
      show(fly.current, false)
      show(warmth.current, true)
      place(sitWarm.current, seat.x, seat.y)
      place(warmth.current, seat.x, seat.y)
      root.current?.setAttribute('opacity', '1')
      onReachRef.current(4)
      return
    }

    let raf = 0
    let running = false
    let elapsed = 0
    let last = 0
    let face = 1
    let reached = -1
    const reach = (n: number) => {
      if (n !== reached) {
        reached = n
        onReachRef.current(n)
      }
    }

    const frame = (ts: number) => {
      elapsed = (elapsed + Math.min(64, ts - (last || ts))) % T.loop
      last = ts
      const t = elapsed
      const stepFrame = Math.floor(t / 170) % 2 === 0

      // Fade in and out at the ends of the loop.
      const opacity = t < T.appear ? t / T.appear : t > T.arrive ? Math.max(0, 1 - (t - T.arrive) / (T.gone - T.arrive)) : 1
      root.current?.setAttribute('opacity', opacity.toFixed(2))

      let lv: number
      let walking: boolean
      if (t < T.walkEnd) {
        lv = lerp(0, STOP_L, (t - T.appear) / (T.walkEnd - T.appear))
        walking = t > T.appear
      } else if (t < T.giveEnd) {
        lv = STOP_L
        walking = false
      } else {
        lv = lerp(STOP_L, LEVEL_AT[3], (t - T.giveEnd) / (T.arrive - T.giveEnd))
        walking = t < T.arrive
      }

      const p = at(lv)
      const ahead = at(lv + 2)
      if (Math.abs(ahead.x - p.x) > 0.5) face = ahead.x > p.x ? 1 : -1
      const giving = t >= T.walkEnd && t < T.giveEnd
      place(vol.current, p.x, p.y + 5, giving ? -1 : face)
      show(bundle.current, t < T.walkEnd)
      show(legsA.current, !walking || stepFrame)
      show(legsB.current, walking && !stepFrame)

      // The blanket leaves the volunteer's back and settles on the person.
      const flying = t >= T.walkEnd && t < T.fly
      show(fly.current, flying)
      if (flying) {
        const k = (t - T.walkEnd) / (T.fly - T.walkEnd)
        const arc = Math.sin(k * Math.PI) * 8
        place(fly.current, Math.round(lerp(p.x + 8, seat.x, k)), Math.round(lerp(p.y - 10, seat.y - 10, k) - arc * 2))
      }

      const wrapped = t >= T.fly
      const together = t >= T.giveEnd
      show(sitCold.current, !wrapped)
      show(sitWarm.current, wrapped && !together)
      show(warmth.current, wrapped && !together)
      show(standWarm.current, together)
      place(sitCold.current, seat.x + (stepFrame && !wrapped ? 1 : 0), seat.y)
      place(sitWarm.current, seat.x, seat.y)
      place(warmth.current, seat.x, seat.y)
      if (together) {
        const q = at(lv - FOLLOW)
        place(standWarm.current, q.x, q.y + 5, face)
      }

      // The level lamps light as the volunteer passes them.
      reach(t >= T.arrive ? 4 : lv >= LEVEL_AT[2] ? 3 : lv >= LEVEL_AT[1] ? 2 : 1)

      if (running) raf = requestAnimationFrame(frame)
    }

    const start = () => {
      if (running) return
      running = true
      last = 0
      raf = requestAnimationFrame(frame)
    }
    const stop = () => {
      running = false
      cancelAnimationFrame(raf)
    }

    // Only while the map is on screen.
    const svg = path.ownerSVGElement
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? start() : stop()))
    if (svg) io.observe(svg)
    return () => {
      stop()
      io.disconnect()
    }
  }, [])

  return (
    <g className="scene">
      <path ref={svgPath} d={road} fill="none" stroke="none" />
      <g ref={root} opacity="0">
        <g ref={sitCold} className="scene-shiver">
          <Sprite px={SIT_COLD} />
        </g>
        <g ref={sitWarm} visibility="hidden">
          <Sprite px={SIT_WARM} />
        </g>
        <g ref={warmth} visibility="hidden" className="scene-warmth" fill="var(--flame)">
          <rect x={-3} y={-14} width={1} height={1} />
          <rect x={0} y={-16} width={1} height={1} />
          <rect x={3} y={-14} width={1} height={1} />
        </g>
        <g ref={standWarm} visibility="hidden">
          <Sprite px={STAND_WARM} />
          <g fill={BOOTS}>
            <rect x={-2} y={-2} width={1} height={2} />
            <rect x={1} y={-2} width={1} height={2} />
          </g>
        </g>
        <g ref={vol}>
          <Sprite px={VOLUNTEER} />
          <g ref={bundle}>
            <Sprite px={VOL_BUNDLE} />
          </g>
          <g ref={legsA}>
            <Sprite px={LEGS_A} />
          </g>
          <g ref={legsB} visibility="hidden">
            <Sprite px={LEGS_B} />
          </g>
        </g>
        <g ref={fly} visibility="hidden">
          <Sprite px={FLY} />
        </g>
      </g>
    </g>
  )
}
