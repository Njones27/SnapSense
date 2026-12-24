import { useCallback, useEffect, useRef, useState } from 'react'
import type { Answer, Label, Step, StopReason } from '../../server/types.ts'
import { look, SignInNeeded } from './api.ts'

const SLOW_AFTER = 8_000
const GIVE_UP_AFTER = 25_000

export type Look =
  | { state: 'idle' }
  | { state: 'looking'; photo: string; step: 'sending' | Step; labels: Label[]; slow: boolean }
  | { state: 'done'; photo: string; labels: Label[]; answer: Answer; practice: boolean }
  | { state: 'stopped'; reason: StopReason | 'signed_out' }

/** Runs one photo at a time and keeps the page up to date with where it is. */
export function useLook() {
  const [current, setCurrent] = useState<Look>({ state: 'idle' })
  const running = useRef<AbortController>(null)
  const photoUrl = useRef<string>(null)

  const clear = useCallback(() => {
    running.current?.abort()
    running.current = null
    if (photoUrl.current) URL.revokeObjectURL(photoUrl.current)
    photoUrl.current = null
  }, [])
  useEffect(() => clear, [clear])

  const reset = useCallback(() => { clear(); setCurrent({ state: 'idle' }) }, [clear])

  /** Resolves to true when Claude answered. Calls onCounted once the server has counted the photo. */
  const start = useCallback(async (makePhoto: () => Promise<Blob>, query: string, onCounted?: () => void): Promise<boolean> => {
    clear()
    const control = new AbortController()
    running.current = control
    const live = () => running.current === control
    let timers: ReturnType<typeof setTimeout>[] = []
    let answered = false
    try {
      let blob: Blob
      try {
        blob = await makePhoto()
      } catch {
        if (live()) setCurrent({ state: 'stopped', reason: 'bad_photo' })
        return false
      }
      if (!live()) return false
      const photo = URL.createObjectURL(blob)
      photoUrl.current = photo
      let labels: Label[] = []
      setCurrent({ state: 'looking', photo, step: 'sending', labels, slow: false })
      const change = (part: { step?: Step; labels?: Label[]; slow?: boolean }) =>
        setCurrent((now) => (now.state === 'looking' ? { ...now, ...part } : now))
      timers = [
        setTimeout(() => live() && change({ slow: true }), SLOW_AFTER),
        setTimeout(() => control.abort(), GIVE_UP_AFTER),
      ]
      await look(blob, query, (event) => {
        if (!live()) return
        if (event.type === 'step') {
          // The server counts a photo before its first step.
          if (event.step === 'safety') onCounted?.()
          change({ step: event.step })
        }
        if (event.type === 'labels') { labels = event.labels; change({ labels }) }
        if (event.type === 'stop') setCurrent({ state: 'stopped', reason: event.reason })
        if (event.type === 'answer') {
          answered = true
          setCurrent({ state: 'done', photo, labels, answer: event.answer, practice: event.practice === true })
        }
      }, control.signal)
    } catch (error) {
      if (live() && !answered) setCurrent({ state: 'stopped', reason: error instanceof SignInNeeded ? 'signed_out' : 'error' })
    } finally {
      timers.forEach(clearTimeout)
    }
    return answered && live()
  }, [clear])

  return { current, start, reset }
}
