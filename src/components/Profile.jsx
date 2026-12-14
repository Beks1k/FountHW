import { useState } from 'react'
import { auth, db } from '../firebase'
import {
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider,
} from 'firebase/auth'
import { doc, updateDoc } from 'firebase/firestore'
import { copyToClipboard } from '../utils/clipboard'
import PasswordInput from './PasswordInput'
import { useToast } from './FeedbackProvider'
import useSignOut from '../hooks/useSignOut'

const ROLE_LABEL = { teacher: 'Teacher', parent: 'Parent', student: 'Student' }

function passwordError(err) {
  switch (err?.code) {
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'That is not your current password.'
    case 'auth/too-many-requests':
      return 'Too many attempts. Try again later.'
    case 'auth/network-request-failed':
      return 'No connection. Check your internet and try again.'
    case 'auth/requires-recent-login':
      return 'Please sign out and sign in again, then change your password.'
    case 'auth/weak-password':
      return 'New password must be at least 6 characters.'
    default:
      return err?.message || 'Could not change the password. Try again.'
  }
}

export default function Profile({ userData, className, classPin }) {
  const toast = useToast()
  const signOutUser = useSignOut()
  const [tab, setTab] = useState('account')
  const [username, setUsername] = useState(userData.username || '')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [copiedPin, setCopiedPin] = useState(false)

  const effectivePin = classPin || userData.classPin

  const flash = (text) => {
    setNotice(text)
    setError('')
  }

  const saveUsername = async () => {
    setError('')
    setNotice('')
    const trimmed = username.trim()
    if (!trimmed) {
      setError('Username cannot be empty.')
      return
    }
    if (trimmed === userData.username) return
    setBusy(true)
    try {
      await updateDoc(doc(db, 'users', auth.currentUser.uid), {
        username: trimmed,
      })
      flash('Username updated.')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const changePassword = async (e) => {
    e.preventDefault()
    setError('')
    setNotice('')
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('The two new passwords do not match.')
      return
    }
    setBusy(true)
    try {
      const user = auth.currentUser
      if (!user) {
        throw new Error('You are signed out. Sign in again to change your password.')
      }

      const credential = EmailAuthProvider.credential(user.email, currentPassword)
      await reauthenticateWithCredential(user, credential)
      await updatePassword(user, newPassword)

      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      flash('Password changed.')
    } catch (err) {
      setError(passwordError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <div className="tabs" role="tablist" aria-label="Profile sections">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'account'}
          className={tab === 'account' ? 'tab on' : 'tab'}
          onClick={() => setTab('account')}
        >
          Account
        </button>
        {effectivePin && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'privacy'}
            className={tab === 'privacy' ? 'tab on' : 'tab'}
            onClick={() => setTab('privacy')}
          >
            Class PIN
          </button>
        )}
      </div>

      {error && (
        <div className="note error" style={{ marginBottom: 16 }} role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="note ok" style={{ marginBottom: 16 }} role="status">
          {notice}
        </div>
      )}

      {tab === 'account' && (
        <>
          <div className="card" style={{ marginBottom: 14 }}>
            <div className="card-head">
              <div className="card-title">Your details</div>
            </div>

            <div className="field">
              <label htmlFor="profile-username">Username</label>
              <div className="hstack">
                <input
                  id="profile-username"
                  className="input"
                  style={{ flex: 1, minWidth: 180 }}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
                <button
                  className="btn btn-ghost"
                  onClick={saveUsername}
                  disabled={busy || username.trim() === userData.username}
                >
                  Save
                </button>
              </div>
            </div>

            <div className="field">
              <label htmlFor="profile-email">Email</label>
              <input id="profile-email" className="input" value={userData.email || ''} readOnly />
            </div>

            <div className="grid grid-2">
              <div className="field">
                <label htmlFor="profile-role">Role</label>
                <input
                  id="profile-role"
                  className="input"
                  value={ROLE_LABEL[userData.role] || 'Student'}
                  readOnly
                />
              </div>
              <div className="field">
                <label htmlFor="profile-class">Class</label>
                <input
                  id="profile-class"
                  className="input"
                  value={className || '—'}
                  readOnly
                />
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-head">
              <div>
                <div className="card-title">Change password</div>
                <div className="card-sub">
                  You can also reset it by email from the sign-in screen.
                </div>
              </div>
            </div>
            <form onSubmit={changePassword}>
              <div className="field">
                <label htmlFor="current-password">Current password</label>
                <PasswordInput
                  id="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />
              </div>
              <div className="grid grid-2">
                <div className="field">
                  <label htmlFor="new-password">New password</label>
                  <PasswordInput
                    id="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    autoComplete="new-password"
                    minLength={6}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="confirm-password">Confirm new password</label>
                  <PasswordInput
                    id="confirm-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                    minLength={6}
                    required
                  />
                </div>
              </div>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={busy}
              >
                {busy ? 'Updating...' : 'Change password'}
              </button>
            </form>

            <div
              style={{
                marginTop: 26,
                paddingTop: 20,
                borderTop: '1px solid var(--border)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 14,
                flexWrap: 'wrap',
              }}
            >
              <div>
                <div style={{ fontWeight: 650, fontSize: 14.5 }}>Signed in</div>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                  {userData.email}
                </div>
              </div>
              <button className="btn btn-danger" onClick={signOutUser}>
                Sign out
              </button>
            </div>
          </div>
        </>
      )}

      {tab === 'privacy' && effectivePin && (
        <div className="card">
          <div className="card-head">
            <div>
              <div className="card-title">Class PIN</div>
              <div className="card-sub">
                Share this with your students so they can join
              </div>
            </div>
          </div>

          <div className="pinbox" style={{ marginBottom: 16 }}>
            <div className="stat-label" style={{ marginBottom: 6 }}>
              Your class PIN
            </div>
            <div className="pin">{effectivePin}</div>
          </div>

          <div className="hstack">
            <button
              className="btn btn-ghost"
              onClick={async () => {
                const ok = await copyToClipboard(effectivePin)
                if (ok) {
                  setCopiedPin(true)
                  setTimeout(() => setCopiedPin(false), 2000)
                  toast('Class PIN copied', 'success')
                } else {
                  toast(
                    'Could not copy automatically. Select the PIN and copy it by hand.',
                    'error',
                    6000
                  )
                }
              }}
            >
              {copiedPin ? 'Copied' : 'Copy PIN'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
