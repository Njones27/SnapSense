import { Page } from '../parts.tsx'

export function Privacy() {
  return (
    <Page><div className="card stack">
      <h1>How we protect your privacy</h1>
      <h2>Your photo</h2>
      <p>We don’t save your photo. Your phone shrinks it and removes hidden details such as where it was taken. Our server on Amazon Web Services keeps it in memory only while the AI answers.</p>
      <p>Two AI services on Amazon Web Services look at it. Amazon Rekognition, a computer vision (CV) AI, checks that the photo is okay and finds objects. A large language model (LLM), which runs on Amazon Bedrock, writes the guess.</p>
      <h2>People</h2>
      <p>SnapSense is for objects. If the object detector sees signs of a person, the app says “I see a person” and stops there. A photo with only a hand holding an object may still go through. The app never uses face detection, and it never tries to work out who someone is or describe them.</p>
      <h2>What we count</h2>
      <p>We keep plain totals, such as how many photos were taken today and how many times the AI was stumped. The totals have no names, photos or device details in them.</p>
      <p>We don’t ask visitors to sign in, and we don’t use cookies or tracking for them. Club members who run the table do sign in.</p>
      <a className="button" href="/">Back to SnapSense</a>
    </div></Page>
  )
}
