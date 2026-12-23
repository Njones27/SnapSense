import { useState, type FormEvent } from 'react'
import { auth } from '../lib/backend.ts'
import { Page } from '../parts.tsx'

export default function Password() {
  const [token] = useState(() => new URLSearchParams(location.search).get('token') ?? '')
  const [note, setNote] = useState('')
  const [done, setDone] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const newPassword = String(new FormData(event.currentTarget).get('password'))
    try {
      const { error } = await auth().resetPassword({ token, newPassword })
      if (error) setNote('That didn’t work. The link may be old, so ask for a new one from the sign-in page.')
      else setDone(true)
    } catch {
      setNote('Sign-in isn’t answering. Try again.')
    }
  }

  if (done) return <Page><div className="card stack"><h1>Password saved</h1><a className="button main" href="/station">Sign in to the Snap station</a></div></Page>
  if (!token) return <Page><div className="card stack"><h1>This link is missing its code</h1><a className="button" href="/station">Ask for a new link</a></div></Page>
  return (
    <Page><div className="card stack">
      <h1>Choose a password</h1>
      <form onSubmit={submit}>
        <label>New password<input name="password" type="password" minLength={8} maxLength={128} autoComplete="new-password" required /></label>
        <p role="status">{note}</p>
        <button className="button main">Save password</button>
      </form>
    </div></Page>
  )
}
