import { useEffect, useState } from 'react'
import App from './App'
import './AuthGate.css'

async function authRequest(path, body) {
  const response = await fetch(`/api/auth/${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-CareerTrack-Request': '1',
    },
    body: body === undefined
      ? undefined
      : JSON.stringify(body),
  })

  const data = await response.json()

  if (!response.ok) {
    const error = new Error(data.message || 'Request failed')
    error.status = response.status
    throw error
  }

  return data
}

export default function AuthGate() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [mode, setMode] = useState('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true

    authRequest('me')
      .then((data) => {
        if (active) setUser(data.user)
      })
      .catch((err) => {
        if (active && err.status !== 401) {
          setError('Unable to connect to the server.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [])
    useEffect(() => {
    function handleSessionExpired() {
      setUser(null)
      setMode('login')
      setPassword('')
      setSuccess('')
      setError('Your session has expired. Please log in again.')
    }

    window.addEventListener(
      'careertrack:session-expired',
      handleSessionExpired
    )

    return () => {
      window.removeEventListener(
        'careertrack:session-expired',
        handleSessionExpired
      )
    }
  }, [])

  async function handleSubmit(event) {
    event.preventDefault()
    if (busy) return

    setError('')
    setSuccess('')
    setBusy(true)

    try {
      if (mode === 'register') {
        await authRequest('register', {
          name, email, password
        })

        setMode('login')
        setSuccess('Account created. Please log in.')
      } else {
        const data = await authRequest('login', {
          email, password
        })

        setUser(data.user)
      }

      setPassword('')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleLogout() {
    await authRequest('logout', {})
    setUser(null)
    setPassword('')
    setMode('login')
  }

  if (loading) {
    return <p className="auth-loading">Loading CareerTrack...</p>
  }

  if (user) {
    return (
      <App
        key={user.id}
        user={user}
        onLogout={handleLogout}
      />
    )
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <h1>CareerTrack</h1>

        <h2>
          {mode === 'login'
            ? 'Welcome back'
            : 'Create your account'}
        </h2>

        <form className="auth-form" onSubmit={handleSubmit}>
          {mode === 'register' && (
            <label>
              Full name
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={100}
                autoComplete="name"
              />
            </label>
          )}

          <label>
            Email address
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </label>

          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={mode === 'register' ? 15 : 1}
              maxLength={128}
              autoComplete={
                mode === 'register'
                  ? 'new-password'
                  : 'current-password'
              }
            />
          </label>

          {error && <p role="alert">{error}</p>}
          {success && <p role="status">{success}</p>}

          <button type="submit" disabled={busy}>
            {busy
              ? 'Please wait...'
              : mode === 'login'
                ? 'Log in'
                : 'Create account'}
          </button>
        </form>

        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setMode(mode === 'login' ? 'register' : 'login')
            setError('')
            setSuccess('')
            setPassword('')
          }}
        >
          {mode === 'login'
            ? 'Create an account'
            : 'Already have an account? Log in'}
        </button>
      </section>
    </main>
  )
}