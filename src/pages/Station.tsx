import qrcode from 'qrcode-generator'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Answer, Label } from '../../server/types.ts'
import { shrinkFrame } from '../lib/photo.ts'
import { useLook } from '../lib/useLook.ts'
import { Buddy } from '../Buddy.tsx'
import { Guesses, HowItWorks, Message, Page, Photo, Says, Steps } from '../parts.tsx'
import { ClubOnly } from './SignIn.tsx'

const SHOW_FOR = 10_000

// Shown when the internet drops, so the table always has something to explain.
const DEMO: { photo: string; labels: Label[]; answer: Answer } = {
  photo: '/demo.svg',
  labels: [
    { name: 'Coffee Cup', confidence: 96, boxes: [{ left: 0.27, top: 0.25, width: 0.5, height: 0.54 }] },
    { name: 'Pottery', confidence: 71, boxes: [] },
  ],
  answer: { kind: 'guess', name: 'mug', text: 'I think this is a mug because it has a round handle on one side and an open top.' },
}

export default function Station() {
  return <ClubOnly><Snap /></ClubOnly>
}

function Snap() {
  const { current, start, reset } = useLook()
  const video = useRef<HTMLVideoElement>(null)
  const [camera, setCamera] = useState<'starting' | 'on' | 'blocked'>('starting')
  const [demo, setDemo] = useState(false)
  const [explaining, setExplaining] = useState(false)

  const connect = useCallback(async () => {
    setCamera('starting')
    try {
      const feed = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, facingMode: 'environment' }, audio: false })
      if (!video.current) return feed.getTracks().forEach((track) => track.stop())
      video.current.srcObject = feed
      await video.current.play()
      setCamera('on')
    } catch {
      setCamera('blocked')
    }
  }, [])
  useEffect(() => {
    const element = video.current
    void connect()
    return () => (element?.srcObject as MediaStream | null)?.getTracks().forEach((track) => track.stop())
  }, [connect])

  const ready = current.state === 'idle' && camera === 'on' && !demo
  const back = useCallback(() => { setDemo(false); setExplaining(false); reset() }, [reset])
  const snap = useCallback(() => {
    if (ready && video.current) { const from = video.current; void start(() => shrinkFrame(from), 'source=station') }
  }, [ready, start])

  // The big key or USB button types a space or Enter.
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.repeat || (event.key !== ' ' && event.key !== 'Enter')) return
      if ((event.target as HTMLElement).closest('button, summary, a, input')) return
      event.preventDefault()
      if (ready) snap()
      else if (current.state === 'done' || current.state === 'stopped' || demo) back()
    }
    addEventListener('keydown', press)
    return () => removeEventListener('keydown', press)
  }, [ready, snap, back, current.state, demo])

  // Go back to the live camera by itself, unless a volunteer is explaining.
  const showing = current.state === 'done' || (current.state === 'stopped' && current.reason !== 'signed_out')
  useEffect(() => {
    if (!showing || explaining || demo) return
    const timer = setTimeout(back, SHOW_FOR)
    return () => clearTimeout(timer)
  }, [showing, explaining, demo, back])

  const qr = useMemo(() => {
    const code = qrcode(0, 'M')
    code.addData(`${location.origin}/`)
    code.make()
    return code.createDataURL(6, 12)
  }, [])

  const result = demo ? { ...DEMO, practice: false } : current.state === 'done' ? current : null

  return (
    <Page look="wide">
      <div className="station">
        <div className="view">
          {/* The camera stays on underneath so the next snap is instant. */}
          <video ref={video} muted playsInline hidden={current.state !== 'idle' || demo} aria-label="Live camera" />
          {current.state === 'looking' && <Photo src={current.photo} labels={current.labels} />}
          {result && <Photo src={result.photo} labels={result.labels} />}
        </div>
        <div className="stack">
          {current.state === 'idle' && !demo && (
            <>
              <div className="greet"><Buddy /><h1>Can you stump the AI?</h1></div>
              {camera === 'blocked'
                ? <><p>The camera isn’t on. Allow it in the browser, or plug it in, and then connect again.</p><button className="button" onClick={connect}>Connect the camera</button></>
                : <p>Put something on the mat and press Snap.</p>}
              <button className="button main big" disabled={!ready} onClick={snap}>Snap</button>
              <figure className="qr card"><img src={qr} alt="" /><figcaption><h2>Try it on your phone</h2><p>Scan this code. There’s no sign-up.</p></figcaption></figure>
              <div className="pair">
                {/* Letting go of the button hands the big key back to Snap. */}
                <button className="button" onClick={(event) => { event.currentTarget.blur(); void document.documentElement.requestFullscreen?.() }}>Full screen</button>
                <button className="button" onClick={() => setDemo(true)}>Show the demo</button>
              </div>
            </>
          )}
          {current.state === 'looking' && <><Steps step={current.step} />{current.slow && <button className="button" onClick={back}>Start over</button>}</>}
          {current.state === 'stopped' && !demo && (
            current.reason === 'signed_out'
              ? <><h1>You’ve been signed out</h1><button className="button main" onClick={() => location.reload()}>Sign in again</button></>
              : <Message reason={current.reason}>
                <button className="button main" onClick={back}>Snap again</button>
                {current.reason === 'error' && <button className="button" onClick={() => setDemo(true)}>Show the demo</button>}
              </Message>
          )}
          {result && (
            <>
              {demo && <p className="practice">Saved demo. This isn’t a live answer.</p>}
              {result.practice && <p className="practice">Practice mode. This answer is made up.</p>}
              <Says answer={result.answer} />
              {result.answer.kind !== 'person' && <div className="card"><Guesses labels={result.labels} /></div>}
              <div className="card" onClickCapture={() => setExplaining(true)}><HowItWorks /></div>
              <button className="button main" onClick={back}>Next object</button>
            </>
          )}
        </div>
      </div>
    </Page>
  )
}
