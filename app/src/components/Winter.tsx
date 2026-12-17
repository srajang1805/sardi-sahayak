/**
 * Winter-night scenery, drawn as pixel blocks on a 2 px grid. Purely decorative: every
 * piece is aria-hidden, sits outside text, and stops moving under reduced motion.
 */

type R = [x: number, y: number, w: number, h: number]

// Silhouette of a Delhi night, left to right: rooftops with water tanks, Qutub Minar,
// Jama Masjid, a neem tree and an angithi, India Gate, more rooftops, a Metro viaduct.
const MASS: R[] = [
  // rooftops and tanks
  [0, 20, 14, 10], [3, 16, 5, 3], [4, 19, 1, 1], [7, 19, 1, 1], [14, 23, 10, 7], [18, 21, 3, 2],
  // Qutub Minar
  [29, 14, 6, 16], [30, 6, 4, 8], [31, 2, 2, 4], [28, 14, 8, 1], [29, 9, 6, 1], [30, 5, 4, 1],
  // rooftops
  [38, 18, 12, 12], [50, 22, 8, 8], [58, 16, 10, 14], [61, 13, 4, 3],
  // Jama Masjid
  [70, 20, 32, 10], [79, 14, 14, 6], [81, 12, 10, 2], [83, 11, 6, 1], [85, 8, 2, 3],
  [72, 7, 2, 13], [71, 6, 4, 1], [72, 5, 2, 1], [98, 7, 2, 13], [97, 6, 4, 1], [98, 5, 2, 1],
  // neem tree
  [104, 19, 8, 5], [105, 17, 6, 2], [107, 24, 2, 6],
  // India Gate
  [116, 10, 6, 20], [130, 10, 6, 20], [115, 9, 22, 1], [116, 6, 20, 3], [119, 4, 14, 2], [122, 14, 8, 2],
  // rooftops
  [140, 19, 10, 11], [143, 16, 4, 3], [150, 22, 12, 8], [162, 15, 9, 15], [164, 12, 5, 3],
  // Metro viaduct
  [172, 21, 68, 2], [176, 23, 2, 7], [204, 23, 2, 7], [232, 23, 2, 7],
  [184, 15, 36, 5], [182, 16, 2, 4], [220, 16, 2, 4],
  // ground
  [0, 29, 240, 1],
]

// Lit windows and the train, in lamp glow.
const LIGHTS: R[] = [
  [2, 22, 1, 1], [9, 25, 1, 1], [17, 25, 1, 1], [41, 21, 1, 1], [45, 24, 1, 1], [41, 27, 1, 1],
  [53, 25, 1, 1], [61, 19, 1, 1], [64, 23, 1, 1], [86, 23, 2, 3], [143, 22, 1, 1], [147, 25, 1, 1],
  [154, 25, 1, 1], [165, 18, 1, 1], [165, 24, 1, 1], [168, 21, 1, 1],
  [187, 16, 2, 2], [191, 16, 2, 2], [195, 16, 2, 2], [199, 16, 2, 2], [203, 16, 2, 2], [207, 16, 2, 2], [211, 16, 2, 2], [215, 16, 2, 2],
]

// A few windows that go dark and light again, slowly, like a city settling to sleep.
const TWINKLE: R[] = [[45, 21, 1, 1], [157, 25, 1, 1], [62, 26, 1, 1]]

export function Skyline({ className = '' }: { className?: string }) {
  return (
    <svg
      className={`skyline ${className}`}
      viewBox="0 0 240 30"
      preserveAspectRatio="xMidYMax slice"
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      <g className="sky-mass">
        {MASS.map(([x, y, w, h], i) => (
          <rect key={i} x={x} y={y} width={w} height={h} />
        ))}
      </g>
      <g className="sky-light">
        {LIGHTS.map(([x, y, w, h], i) => (
          <rect key={i} x={x} y={y} width={w} height={h} />
        ))}
      </g>
      <g className="sky-twinkle">
        {TWINKLE.map(([x, y, w, h], i) => (
          <rect key={i} x={x} y={y} width={w} height={h} style={{ animationDelay: `${i * 2.3}s` }} />
        ))}
      </g>
      {/* angithi: a coal brazier with embers, and its smoke */}
      <rect className="sky-roast" x={111} y={27} width={4} height={2} />
      <rect className="sky-ember" x={112} y={26} width={2} height={1} />
      <g className="sky-smoke">
        <rect x={112} y={22} width={2} height={2} />
        <rect x={113} y={18} width={2} height={2} />
        <rect x={112} y={14} width={2} height={2} />
      </g>
    </svg>
  )
}

/** Breath in the cold: pixel puffs that rise from the lamp while someone is speaking. */
export function Breath() {
  return (
    <span className="breath" aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  )
}
