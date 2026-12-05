import { useState, type FormEvent } from 'react'
import { ArrowLeft, ShieldCheck } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { authClient } from '../lib/auth-client'

type ReturnLocation = { from?: { pathname?: string } }

export function SignInPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const result = await authClient.signIn.email({ email, password })
      if (result.error) {
        setError(result.error.message ?? 'Sign in could not be completed.')
        return
      }
      const destination = (location.state as ReturnLocation | null)?.from?.pathname ?? '/'
      navigate(destination, { replace: true })
    } catch {
      setError('The authentication service could not be reached. Check your connection and try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-screen">
      <div className="auth-card">
        <div className="auth-back"><ArrowLeft size={16} /> STAFF ACCESS</div>
        <div className="brand-mark auth-brand-mark">Rx</div>
        <span className="eyebrow">PHARMACY WORKSPACE</span>
        <h1>Sign in to your workspace</h1>
        <p>Use the staff account provided by your pharmacy organization.</p>
        <form className="sign-in-form" onSubmit={handleSubmit}>
          <label htmlFor="email">Email address</label>
          <input id="email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
          <label htmlFor="password">Password</label>
          <input id="password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          {error && <div className="form-error" role="alert">{error}</div>}
          <button className="button button-primary button-md sign-in-submit" type="submit" disabled={submitting}>{submitting ? 'Signing in…' : 'Sign in'}</button>
        </form>
        <div className="auth-notice"><ShieldCheck size={18} /><span>Authentication is handled by the existing Better Auth service. New account registration is disabled by the server.</span></div>
      </div>
    </main>
  )
}
