import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { SignInNeeded, staffMe } from '../lib/api.ts'
import { auth } from '../lib/backend.ts'
import { Page } from '../parts.tsx'

/** Shows its children only to a signed-in club member. The server checks again on every request. */
export function ClubOnly({ children }: { children: ReactNode }) {
  const [state, setState] = useState<'checking' | 'in' | 'out' | 'down'>('checking')
  const check = () =>
    staffMe().then(() => setState('in'), (error) => setState(error instanceof SignInNeeded ? 'out' : 'down'))
  useEffect(() => { void check() }, [])

  if (state === 'in') return children
  if (state === 'out') return <SignIn onDone={check} />
  if (state === 'down') return <Page><div className="card stack"><h1>SnapSense isn’t answering</h1><button className="button" onClick={check}>Try again</button></div></Page>
  return <Page><div className="card stack"><p role="status">Checking sign-in</p></div></Page>
}

function SignIn({ onDone }: { onDone: () => void }) {
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email'))
    const reset = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'reset'
    setBusy(true)
    setNote('')
    try {
      if (reset) {
        const { error } = await auth().requestPasswordReset({ email, redirectTo: `${location.origin}/password` })
        setNote(error ? 'The email could not be sent. Try again in a minute.' : 'If that email has a club account, a link to set a password is on its way.')
      } else {
        const { error } = await auth().signIn.email({ email, password: String(form.get('password')) })
        if (error) setNote('That email and password don’t match a club account.')
        else onDone()
      }
    } catch {
      setNote('Sign-in isn’t answering. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Page><div className="card stack">
      <h1>Club sign-in</h1>
      <p>This page is for the people running the table. Visitors don’t need to sign in.</p>
      <form onSubmit={submit}>
        <label>Email<input name="email" type="email" autoComplete="username" required /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" /></label>
        <p role="status">{note}</p>
        <button className="button main" value="in" disabled={busy}>Sign in</button>
        <button className="button" value="reset" disabled={busy}>Email me a link to set a password</button>
      </form>
    </div></Page>
  )
}
