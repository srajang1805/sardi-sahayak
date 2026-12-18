import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { api } from '../api'
import { canSeePhoto, type Actor, type FoodResult } from '../api/core'
import type { DemoState, Rescue, Viewer } from '../api/types'
import { useLang } from '../lib/i18n'
import { NavButton, PixelIcon } from './ui'

/**
 * Two things beyond the blanket: a photo of the person, so the volunteer finds the right
 * one, and food, which a volunteer or the reporter can bring.
 */

/** A phone photo, shrunk to a JPEG of at most `max` pixels on its long side, as base64. */
async function shrink(file: File, max = 1024, quality = 0.72): Promise<string> {
  let src: ImageBitmap | HTMLImageElement
  try {
    src = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    src = await new Promise<HTMLImageElement>((ok, fail) => {
      const img = new Image()
      img.onload = () => ok(img)
      img.onerror = fail
      img.src = URL.createObjectURL(file)
    })
  }
  const scale = Math.min(1, max / Math.max(src.width, src.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(src.width * scale)
  canvas.height = Math.round(src.height * scale)
  canvas.getContext('2d')!.drawImage(src, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', quality))
  if (!blob) throw new Error('could not encode the photo')
  const url = await new Promise<string>((ok, fail) => {
    const r = new FileReader()
    r.onload = () => ok(r.result as string)
    r.onerror = fail
    r.readAsDataURL(blob)
  })
  return url.slice(url.indexOf(',') + 1)
}

/** Opens the phone's back camera (a file picker on a laptop) and hands back the shrunk JPEG. */
export function CameraButton({ onPhoto, label, sub, busy, big }: { onPhoto: (jpeg: string) => void; label: string; sub?: string; busy?: boolean; big?: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const [failed, setFailed] = useState(false)
  const { t } = useLang()
  async function onPick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setFailed(false)
    try {
      onPhoto(await shrink(file))
    } catch {
      setFailed(true)
    }
  }
  return (
    <>
      <input ref={input} className="sr-only" type="file" accept="image/*" capture="environment" onChange={onPick} tabIndex={-1} aria-hidden="true" />
      <button type="button" className={`camerabtn${big ? ' camerabtn-big' : ''}`} onClick={() => input.current?.click()} disabled={busy}>
        <span className="camerabtn-icon" aria-hidden="true">
          <PixelIcon name="camera" size={big ? 36 : 22} />
        </span>
        <span className="camerabtn-text">
          {label}
          {sub && <span className="camerabtn-sub">{sub}</span>}
        </span>
      </button>
      {failed && <p className="speak-error" role="alert">{t('photoFailed')}</p>}
    </>
  )
}

/** The photo for those allowed to see it (the coordinator and the volunteer going); a note for everyone else. */
export function RescuePhoto({ r, viewer, state, hero }: { r: Rescue; viewer: Viewer; state: Pick<DemoState, 'volunteers'>; hero?: boolean }) {
  const { t } = useLang()
  const allowed = canSeePhoto(r, viewer, state)
  const [url, setUrl] = useState<string | null>(null)
  const vkey = viewer.kind === 'volunteer' ? viewer.id : viewer.kind
  useEffect(() => {
    if (!allowed || !r.photoAt || r.photoGone) return
    let gone = false
    let made: string | null = null
    api.photoUrl(r.id, viewer).then((u) => {
      if (gone) {
        if (u?.startsWith('blob:')) URL.revokeObjectURL(u)
        return
      }
      made = u
      setUrl(u)
    })
    return () => {
      gone = true
      if (made?.startsWith('blob:')) URL.revokeObjectURL(made)
      setUrl(null)
    }
  }, [allowed, r.id, r.photoAt, r.photoGone, vkey]) // eslint-disable-line react-hooks/exhaustive-deps

  if (r.photoGone) return hero ? null : <p className="care-note care-line">{t('photoGone')}</p>
  if (!r.photoAt) return null
  if (!allowed) {
    // Someone else is going: their photo stays with them.
    if (viewer.kind === 'volunteer' && r.claimedBy) return null
    return (
      <p className={hero ? 'photo-locked' : 'care-note care-line'}>
        <PixelIcon name="camera" size={hero ? 16 : 12} /> {t('photoOffDuty')}
      </p>
    )
  }
  return (
    <figure className={hero ? 'photo-hero' : 'care care-photo'}>
      {url ? <img className="care-img" src={url} alt={t('photoAlt')} /> : <div className="care-img care-img-wait" aria-hidden="true" />}
      <figcaption className={hero ? 'photo-hero-cap' : 'care-note'}>
        <PixelIcon name="camera" size={12} /> {t('photoAlt')}
      </figcaption>
    </figure>
  )
}

const idOf = (a: Actor) => (a.kind === 'volunteer' ? a.id : a.kind)

/** Food for this rescue: ask for it, offer to bring it, mark it given. */
export function FoodPanel({ r, actor, state, from }: { r: Rescue; actor: Actor; state: DemoState; from?: { lat: number; lng: number } }) {
  const { t, pick } = useLang()
  const [pending, setPending] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const food = r.food
  const closed = !!r.closedAt
  if (closed && !food) return null

  const me = idOf(actor)
  const mine = !!food?.by && food.by === me
  const name = (id: string) => (id === 'reporter' ? t('by_reporter') : pick(state.volunteers.find((v) => v.id === id)?.name ?? { hi: '?', en: '?' }))
  const canGive = !!food?.by && !food.givenAt && (mine || actor.kind === 'control' || (actor.kind === 'volunteer' && r.claimedBy === actor.id))

  async function run(action: 'ask' | 'offer' | 'given') {
    setPending(true)
    setMsg(null)
    const res = (await api.food(r.id, action, actor).catch(() => false)) as boolean | FoodResult
    setPending(false)
    if (typeof res === 'object' && !res.ok && res.reason === 'taken') setMsg(t('foodTaken'))
  }

  const offerBtn =
    actor.kind === 'control' ? null : (
      <button type="button" className="btn btn-food care-btn" onClick={() => run('offer')} disabled={pending}>
        <PixelIcon name="bowl" size={16} />
        <span>
          {actor.kind === 'reporter' ? t('foodIHave') : t('foodBring')}
          <span className="btn-sub">{actor.kind === 'reporter' ? t('foodIHaveSub') : t('foodBringSub')}</span>
        </span>
      </button>
    )

  return (
    <section className={`care care-food${food?.givenAt ? ' is-done' : ''}`} aria-label={t('foodTitle')}>
      <h3 className="care-title">
        <PixelIcon name="bowl" size={14} /> {t('foodTitle')}
        {food?.givenAt && (
          <span className="care-ok">
            <PixelIcon name="check" size={12} /> {t('foodGiven')}
          </span>
        )}
      </h3>

      {!food && !closed && (
        <div className="care-actions">
          {(actor.kind !== 'volunteer' || r.claimedBy === actor.id) && (
            <button type="button" className="btn btn-ghost care-btn" onClick={() => run('ask')} disabled={pending}>
              {t('foodAsk')}
            </button>
          )}
          {offerBtn}
        </div>
      )}

      {food && !food.givenAt && !closed && (
        <>
          {!food.by ? (
            <>
              <p className="care-note">{t('foodAsked')}</p>
              {offerBtn}
            </>
          ) : (
            <p className="care-line">{mine ? t('foodByYou') : food.by === 'reporter' ? t('foodByReporter') : `${name(food.by)} ${t('foodBringing')}`}</p>
          )}
          {mine && actor.kind === 'volunteer' && r.exact && r.claimedBy !== actor.id && <NavButton to={r.exact} from={from} label={t('foodNav')} />}
          {canGive && (
            <button type="button" className="btn btn-food care-btn" onClick={() => run('given')} disabled={pending}>
              <PixelIcon name="check" size={16} /> {t('foodGivenBtn')}
            </button>
          )}
        </>
      )}
      {msg && <p className="paper-error" role="alert">{msg}</p>}
    </section>
  )
}
