import type { ReactNode } from 'react'
import type { Answer, Label, Step, StopReason } from '../server/types.ts'
import { Buddy } from './Buddy.tsx'

export function Page({ children, look = '' }: { children: ReactNode; look?: '' | 'wide' | 'blue' | 'start' }) {
  return (
    <div className={`page ${look}`}>
      <header className="top"><a href="/">SnapSense</a></header>
      <main>{children}</main>
      <footer><a href="/privacy">How we protect your privacy</a></footer>
    </div>
  )
}

export function Photo({ src, labels }: { src: string; labels: Label[] }) {
  const boxes = labels.flatMap((label) => label.boxes.map((box) => ({ box, label })))
  return (
    <div className="photo">
      <img src={src} alt="The photo the AI is looking at" />
      {/* The boxes sit inside the white frame, so they line up with the photo itself. */}
      {boxes.map(({ box, label }, i) => (
        <div className="box" key={i} style={{
          left: `${box.left * 100}%`, top: `${box.top * 100}%`, width: `${box.width * 100}%`, height: `${box.height * 100}%`,
        }}><span><small>Rekognition CV</small>{label.name} {label.confidence}%</span></div>
      ))}
    </div>
  )
}

export function Says({ answer }: { answer: Answer }) {
  const title = { guess: `My guess is ${article(answer.name)}`, question: 'I’m not sure yet', person: 'I see a person' }[answer.kind]
  return (
    <div className="says">
      <Buddy dizzy={answer.kind === 'question'} />
      <div className="bubble" role="status">{answer.kind !== 'person' && <p className="who">LLM</p>}<h1>{title}</h1><p>{answer.text}</p></div>
    </div>
  )
}

export function Guesses({ labels }: { labels: Label[] }) {
  return (
    <section className="guesses" aria-labelledby="detected">
      <h2 id="detected">What Rekognition CV detected</h2>
      {!labels.length && <p>It wasn’t sure about anything in this photo.</p>}
      <ul>
        {labels.map(({ name, confidence }) => (
          <li key={name}>
            <span>{name}</span>
            <div className="bar" aria-hidden="true"><div style={{ width: `${confidence}%` }} /></div>
            <span>{confidence}%</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

const STEPS: { step: 'sending' | Step; text: string }[] = [
  { step: 'sending', text: 'Sending to the cloud' },
  { step: 'safety', text: 'Checking the photo is okay' },
  { step: 'objects', text: 'Finding objects' },
  { step: 'claude', text: 'Asking the LLM' },
]

export function Steps({ step }: { step: 'sending' | Step }) {
  const at = STEPS.findIndex((s) => s.step === step)
  return (
    <div className="says">
      <Buddy />
      <div className="bubble">
        <h1>I’m looking</h1>
        <ol className="steps" role="status" aria-label={STEPS[at]?.text}>
          {STEPS.map((s, i) => <li key={s.step} className={i < at ? 'past' : i === at ? 'now' : ''}>{s.text}</li>)}
        </ol>
      </div>
    </div>
  )
}

const STOP_TEXT: Record<StopReason, { title: string; text: string }> = {
  flagged: { title: 'Let’s try a different object', text: 'Pick something else nearby and snap it.' },
  closed: { title: 'Back soon', text: 'SnapSense is taking a break right now.' },
  limit: { title: 'That’s all for today', text: 'I’ve looked at as many photos as I can today. Come back tomorrow.' },
  busy: { title: 'Lots of people are snapping', text: 'Wait a minute and then try again.' },
  bad_photo: { title: 'That photo didn’t open', text: 'Try taking a new one.' },
  error: { title: 'I didn’t get an answer', text: 'Check your connection and try again.' },
}

export function Message({ reason, children }: { reason: StopReason; children?: ReactNode }) {
  const { title, text } = STOP_TEXT[reason]
  return (
    <div className="stack message" role="status">
      <Buddy dizzy={reason !== 'flagged'} /><h1>{title}</h1><p>{text}</p>{children}
    </div>
  )
}

export function HowItWorks() {
  return (
    <details className="how">
      <summary>How did that work?</summary>
      <ol>
        <li><b>Your device</b> shrinks the photo and removes hidden details like where it was taken.</li>
        <li><b>The cloud</b> is a computer far away. The photo stays in its memory just long enough to get an answer.</li>
        <li><b>Rekognition CV</b> is Amazon’s computer vision AI. It checks that the photo is okay. Then it finds objects by matching patterns and says how sure it is.</li>
        <li><b>The LLM</b> is a large language model, an AI that works with words. It looks at the photo and those labels, then makes the final guess in words.</li>
        <li><b>The answer</b> comes back to your screen, and our server lets go of the photo.</li>
      </ol>
      <p>The AI never knows for certain. It guesses from patterns it learned, so it can sound sure and still be wrong.</p>
    </details>
  )
}

export function article(name: string): string {
  // Names like "sunglasses", "LEGO bricks" or "the moon" read better on their own.
  if (/^(a|an|the|some)\s/i.test(name) || /[^s]s$/i.test(name)) return name
  return `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`
}
