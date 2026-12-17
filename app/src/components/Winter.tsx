/**
 * Winter decoration. Purely decorative: every piece is aria-hidden and sits outside text.
 * (The pixel Delhi skyline lives on the theme-pixel-game branch.)
 */

/** A row of hand-block flowers where the pixel skyline used to be (Razai theme). */
export function Skyline({ className = '' }: { className?: string }) {
  return <span className={`buti-strip ${className}`} aria-hidden="true" />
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
