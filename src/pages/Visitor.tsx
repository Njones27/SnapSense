import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Apple, Buddy, Duck, Thumb } from '../Buddy.tsx'
import { count, isClosed } from '../lib/api.ts'
import { shrinkFile } from '../lib/photo.ts'
import { useLook } from '../lib/useLook.ts'
import { Guesses, HowItWorks, Message, Page, Photo, Says, Steps } from '../parts.tsx'

const stickerCode = () => `SNAP ${Math.floor(10 + Math.random() * 90)}`

export function Visitor() {
  const { current, start } = useLook()
  const [closed, setClosed] = useState(false)
  const [vote, setVote] = useState<'got_it' | 'stumped'>()
  const [code, setCode] = useState('')
  const [quiz, setQuiz] = useState<'quiz_right' | 'quiz_wrong'>()
  const [quizDone, setQuizDone] = useState(false)
  const photos = useRef(0) // different photos the server has counted
  const counted = useRef(false) // whether the latest photo is one of them
  const lastFile = useRef<File>(null)

  useEffect(() => { isClosed().then(setClosed) }, [])
  useEffect(() => { scrollTo(0, 0) }, [current.state, vote])

  async function send(file: File, again = false) {
    lastFile.current = file
    if (!again) counted.current = false
    setVote(undefined)
    if (quiz) setQuizDone(true)
    const began = performance.now()
    // Photo 0 is a retry of a counted photo, so it isn't a new session or a second photo.
    const number = counted.current ? 0 : photos.current + 1
    const onCounted = () => {
      if (!counted.current) photos.current++
      counted.current = true
    }
    if (await start(() => shrinkFile(file), `photo=${number}`, onCounted)) {
      count(performance.now() - began < 5_000 ? 'under_5s' : 'over_5s')
    }
  }
  const sendAgain = () => { if (lastFile.current) void send(lastFile.current, true) }

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = '' // so the same photo can be picked twice
    if (file) void send(file)
  }
  function judge(next: 'got_it' | 'stumped') {
    setVote(next)
    setCode(stickerCode())
    count(next)
  }
  function answerQuiz(next: 'quiz_right' | 'quiz_wrong') {
    setQuiz(next)
    count(next)
  }

  const takePhoto = (text: string) => (
    <div>
      <label className="button main">{text}
        <input type="file" accept="image/*" capture="environment" onChange={pick} />
      </label>
      <label className="link">Choose a photo instead
        <input type="file" accept="image/*" onChange={pick} />
      </label>
    </div>
  )

  const lesson = 'AI guesses from patterns it has seen before. It can sound sure and still be wrong.'
  const quizCard = quizDone ? null : (
    <section className="card stack">
      <h2>Can AI be wrong?</h2>
      {quiz
        ? <p role="status"><b>{quiz === 'quiz_right' ? 'Right, it can.' : 'It can, even when it sounds sure.'}</b> {lesson}</p>
        : (
          <div className="pair">
            <button className="button" onClick={() => answerQuiz('quiz_right')}>Yes</button>
            <button className="button" onClick={() => answerQuiz('quiz_wrong')}>No</button>
          </div>
        )}
    </section>
  )

  if (closed) return <Page><Message reason="closed" /></Page>

  if (current.state === 'looking') return (
    <Page>
      <Photo src={current.photo} labels={current.labels} />
      <Steps step={current.step} />
      {current.slow && (
        <div className="stack message">
          <p>This is taking longer than usual.</p>
          <button className="button" onClick={sendAgain}>Try again</button>
        </div>
      )}
    </Page>
  )

  if (current.state === 'stopped') {
    const reason = current.reason === 'signed_out' ? 'error' : current.reason
    return (
      <Page>
        <Message reason={reason}>
          {(reason === 'error' || reason === 'busy') && <button className="button main" onClick={sendAgain}>Try again</button>}
        </Message>
        {(reason === 'flagged' || reason === 'bad_photo') && takePhoto('Take a photo')}
      </Page>
    )
  }

  if (current.state === 'done') {
    const { answer, labels, photo, practice } = current
    if (vote === 'stumped') return (
      <Page look="blue">
        <h1>You stumped the AI!</h1>
        <Buddy dizzy />
        <div className="ticket"><p>Show this code at the table for a sticker</p><strong>{code}</strong></div>
        {quizCard ?? <p>{lesson}</p>}
        {takePhoto('Try another object')}
      </Page>
    )
    return (
      <Page>
        {practice && <p className="practice">Practice mode. This answer is made up.</p>}
        <Photo src={photo} labels={labels} />
        <Says answer={answer} />
        <div className="panel">
          {answer.kind !== 'person' && <Guesses labels={labels} />}
          {answer.kind === 'guess' && !vote && (
            <section className="stack">
              <h2>Did I get it right?</h2>
              <div className="pair">
                <button className="button" onClick={() => judge('got_it')}><Thumb />Yes</button>
                <button className="button blue" onClick={() => judge('stumped')}><Thumb down />No</button>
              </div>
            </section>
          )}
          {vote === 'got_it' && <h2 role="status">I got it! Can you stump me?</h2>}
          {vote === 'got_it' && quizCard}
          {(vote || answer.kind !== 'guess') && takePhoto('Try another object')}
          <HowItWorks />
        </div>
      </Page>
    )
  }

  return (
    <Page look="start">
      <h1>Can you stump the AI?</h1>
      <div className="hero"><Buddy /><Duck /><Apple /></div>
      <div className="stack">
        <p>Put an object on a table, snap it, and I’ll guess what it is. <b>We don’t save your photo.</b></p>
        {takePhoto('Take a photo')}
      </div>
    </Page>
  )
}
