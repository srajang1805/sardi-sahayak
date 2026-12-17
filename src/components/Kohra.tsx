import { useEffect, useRef } from 'react'
import { minutesLeft } from '../api/risk'

/**
 * Kohra: frost that shows how cold it has become for someone waiting.
 *
 * Pixel frost (dithered haze plus ice ferns) grows in from the edges as the most urgent
 * rescue's time-to-danger runs out, and melts outward from the finger when a blanket or a
 * shelter bed reaches the person. It only ever lives at the edges: the reach is capped so
 * it stays in the margins and never covers the text people act on.
 */

const CELL = 2 // screen pixels per frost pixel: fine, like real frost on a window
const GROW = 48 // cells per second the frost can creep in or back
const MELT_MS = 1100
const HAZE = [0x9f, 0xc3, 0xd6] // --cold, a shade lighter
const FERN = [0xe8, 0xf4, 0xfb]
const WARM = [0xf2, 0xa9, 0x3b] // --glow
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16)

/**
 * How much frost one open rescue brings: 0.3 the moment it is reported (someone out in the
 * cold is already cold), rising to 1 when its time-to-danger runs out. Medical: 1.
 */
export function coldness(r: { createdAt: number; windowMin: number; medical?: boolean }, now: number) {
  if (r.windowMin <= 0 || r.medical) return 1
  const used = Math.min(1, Math.max(0, 1 - minutesLeft(r, now) / r.windowMin))
  return 0.3 + 0.7 * used
}

/** Melt the frost outward from a point on screen: a blanket or a bed has reached someone. */
export function thaw(x: number, y: number) {
  window.dispatchEvent(new CustomEvent('kohra:thaw', { detail: { x, y } }))
}

type Fern = { x: number; y: number; d: number }[]

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 2 ** 32
  }
}

/** Ice ferns: walkers that start on the edges and grow inward, shedding short side branches. */
function growFerns(w: number, h: number, depth: number): Fern {
  const rand = rng(1912)
  const cells: Fern = []
  const edgeDist = (x: number, y: number) => Math.min(x, y, w - 1 - x, h - 1 - y)
  const walk = (x: number, y: number, dx: number, dy: number, len: number, branch: boolean) => {
    for (let i = 0; i < len; i++) {
      // Wander a little sideways, keep heading inward.
      if (rand() < 0.1) {
        if (dx === 0) x += rand() < 0.5 ? -1 : 1
        else y += rand() < 0.5 ? -1 : 1
      }
      x += dx
      y += dy
      if (x < 0 || y < 0 || x >= w || y >= h) return
      cells.push({ x, y, d: edgeDist(x, y) })
      // Feathered side branches in pairs, shorter toward the tip, like frost on a window.
      if (branch && i > 1 && i < len - 2 && rand() < 0.32) {
        const reachOut = Math.max(1, Math.round((len - i) * 0.3))
        for (const side of [-1, 1]) {
          const blen = 1 + Math.floor(rand() * Math.min(4, reachOut))
          let sx = x
          let sy = y
          for (let j = 0; j < blen; j++) {
            // 45° out from the stem, still heading inward.
            if (dx === 0) sx += side
            else sy += side
            sx += dx
            sy += dy
            if (sx < 0 || sy < 0 || sx >= w || sy >= h) break
            cells.push({ x: sx, y: sy, d: edgeDist(sx, sy) })
          }
        }
      }
    }
  }
  const seed = (total: number, at: (p: number) => [number, number, number, number]) => {
    for (let p = Math.floor(rand() * 5); p < total; p += 6 + Math.floor(rand() * 7)) {
      const [x, y, dx, dy] = at(p)
      walk(x, y, dx, dy, Math.floor(depth * (0.45 + rand() * 0.65)), true)
    }
  }
  seed(w, (p) => [p, -1, 0, 1])
  seed(w, (p) => [p, h, 0, -1])
  seed(h, (p) => [-1, p, 1, 0])
  seed(h, (p) => [w, p, -1, 0])
  return cells
}

type Props = {
  /** 0 to 1: how far in the frost reaches. */
  level: number
  /** Deepest reach as a share of the shorter side. */
  depth?: number
  /** Fill the nearest positioned parent instead of the whole window. */
  contained?: boolean
  className?: string
}

export function Kohra({ level, depth = 0.1, contained = false, className = '' }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const target = useRef(Math.min(1, Math.max(0, level)))

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const reduce = matchMedia('(prefers-reduced-motion: reduce)')

    let w = 0
    let h = 0
    let maxReach = 0
    let ferns: Fern = []
    let img: ImageData | null = null
    let shown = reduce.matches ? -1 : 0 // reach on screen, in cells; -1 = snap on first draw
    let drawn = -2
    let melt: { x: number; y: number; start: number; to: number } | null = null
    let raf = 0

    const resize = () => {
      const box = canvas.getBoundingClientRect()
      const nw = Math.max(8, Math.ceil(box.width / CELL))
      const nh = Math.max(8, Math.ceil(box.height / CELL))
      if (nw === w && nh === h) return
      w = nw
      h = nh
      canvas.width = w
      canvas.height = h
      // Narrow phones get a thinner band, so it stays in the page margin.
      const share = box.width < 600 && !contained ? Math.min(depth, 0.07) : depth
      maxReach = Math.max(4, Math.round(Math.min(w, h) * share))
      ferns = growFerns(w, h, maxReach)
      img = ctx.createImageData(w, h)
      drawn = -2
      kick()
    }

    const put = (px: Uint8ClampedArray, i: number, c: number[], a: number) => {
      px[i] = c[0]
      px[i + 1] = c[1]
      px[i + 2] = c[2]
      px[i + 3] = a
    }

    const draw = (reach: number, hole: number, hx: number, hy: number) => {
      if (!img) return
      const px = img.data
      px.fill(0)
      if (reach > 0.5) {
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const d = Math.min(x, y, w - 1 - x, h - 1 - y)
            if (d >= reach) continue
            // Dithered haze: dense at the edge, thinning to nothing at the reach.
            const v = (1 - d / reach) ** 2.4 * 0.7
            if (v > BAYER[(y & 3) * 4 + (x & 3)]) put(px, (y * w + x) * 4, HAZE, 64)
          }
        }
        for (const c of ferns) if (c.d < reach) put(px, (c.y * w + c.x) * 4, FERN, c.d > reach - 2 ? 110 : 190)
      }
      if (hole > 0) {
        // The melt: clear a growing circle and edge it with lamp-light.
        const r2 = hole * hole
        const ring = (hole + 1.6) ** 2
        for (let y = 0; y < h; y++) {
          const dy = y - hy
          for (let x = 0; x < w; x++) {
            const dd = (x - hx) ** 2 + dy * dy
            const i = (y * w + x) * 4
            if (dd < r2) px[i + 3] = 0
            else if (dd < ring && px[i + 3] > 0) put(px, i, WARM, 210)
          }
        }
      }
      ctx.putImageData(img, 0, 0)
    }

    const frame = (t: number) => {
      raf = 0
      // Square root: the first stages of cold already show, the last ones creep in slower.
      const goal = Math.sqrt(target.current) * maxReach
      let hole = 0
      if (melt) {
        const p = Math.min(1, (t - melt.start) / MELT_MS)
        hole = melt.to * (1 - (1 - p) ** 3) // fast first, settling: ease-out
        if (p >= 1) {
          melt = null
          hole = 0
          shown = 0 // what remains regrows from the edges
        }
      }
      if (shown < 0 || reduce.matches) shown = goal
      else {
        const step = GROW / 60
        shown = shown < goal ? Math.min(goal, shown + step) : Math.max(goal, shown - step)
      }
      const key = Math.round(shown * 4) / 4
      if (key !== drawn || melt) {
        draw(key, hole, melt?.x ?? 0, melt?.y ?? 0)
        drawn = melt ? -2 : key
      }
      if (melt || Math.abs(shown - goal) > 0.01) kick()
    }
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(frame)
    }

    const onThaw = (e: Event) => {
      const { x, y } = (e as CustomEvent<{ x: number; y: number }>).detail
      const box = canvas.getBoundingClientRect()
      const cx = (x - box.left) / CELL
      const cy = (y - box.top) / CELL
      if (reduce.matches) {
        // No movement: the frost just fades back to its new level.
        canvas.animate([{ opacity: 1 }, { opacity: 0 }, { opacity: 1 }], { duration: 600, easing: 'ease' })
        shown = 0
        kick()
        return
      }
      const to = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy)) + 2
      melt = { x: cx, y: cy, start: performance.now(), to }
      // A breath of lamp-light from the finger: warmth arriving. Rare, so it may be felt.
      if (!contained) {
        const glow = document.createElement('div')
        glow.className = 'kohra-warmth'
        glow.style.left = `${x}px`
        glow.style.top = `${y}px`
        document.body.append(glow)
        glow
          .animate(
            [
              { transform: 'translate(-50%, -50%) scale(0.2)', opacity: 0.55 },
              { transform: 'translate(-50%, -50%) scale(1)', opacity: 0 },
            ],
            { duration: 900, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
          )
          .finished.finally(() => glow.remove())
      }
      kick()
    }

    const ro = new ResizeObserver(resize)
    ro.observe(canvas)
    resize()
    window.addEventListener('kohra:thaw', onThaw)
    canvas.addEventListener('kohra:level', kick)
    return () => {
      canvas.removeEventListener('kohra:level', kick)
      ro.disconnect()
      window.removeEventListener('kohra:thaw', onThaw)
      cancelAnimationFrame(raf)
    }
  }, [depth, contained])

  // A new level only needs a frame; the loop eases toward it.
  useEffect(() => {
    target.current = Math.min(1, Math.max(0, level))
    ref.current?.dispatchEvent(new Event('kohra:level'))
  }, [level])

  return <canvas ref={ref} className={`kohra${contained ? ' kohra-in' : ''} ${className}`} aria-hidden="true" data-level={level.toFixed(2)} />
}
