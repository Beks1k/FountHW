import { auth } from '../firebase'
import { signOut } from 'firebase/auth'

export default function LoadError({ message }) {
  return (
    <div className="auth-wrap">
      <div className="auth-card" style={{ textAlign: 'center' }}>
        <div className="brand-mark" style={{ margin: '0 auto 14px' }} aria-hidden="true">F</div>
        <h2 style={{ marginBottom: 8 }}>Could not load your account</h2>
        <p style={{ color: 'var(--text-muted)', marginBottom: 18, lineHeight: 1.6 }}>
          {message || 'Check your connection and try again.'}
        </p>
        <div className="hstack" style={{ justifyContent: 'center' }}>
          <button className="btn btn-primary" onClick={() => window.location.reload()}>
            Retry
          </button>
          <button className="btn btn-ghost" onClick={() => signOut(auth)}>
            Sign out
          </button>
        </div>
      </div>
    </div>
  )
}
