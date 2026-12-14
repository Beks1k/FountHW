import { useState } from 'react'
import { auth, db } from '../firebase'
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  deleteUser,
} from 'firebase/auth'
import {
  doc,
  setDoc,
  query,
  collection,
  where,
  getDocs,
} from 'firebase/firestore'
import { checkEmailDomain } from '../utils/domain'
import { findFreeClassPin, pinInUse, rotateClassPin } from '../utils/classPin'
import { linkChild, linkErrorMessage } from '../utils/parentLink'
import PasswordInput from './PasswordInput'
import ThemeToggle from './ThemeToggle'

const ROLES = [
  { id: 'student', label: 'Student' },
  { id: 'teacher', label: 'Teacher' },
  { id: 'parent', label: 'Parent' },
]

function authErrorMessage(err) {
  switch (err?.code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Wrong email or password.'
    case 'auth/invalid-email':
      return 'That email address looks invalid.'
    case 'auth/too-many-requests':
      return 'Too many attempts. Try again in a moment.'
    case 'auth/network-request-failed':
      return 'No connection. Check your internet and try again.'
    case 'auth/email-already-in-use':
      return 'That email is already registered. Try logging in.'
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.'
    default:
      return err?.message || 'Something went wrong. Try again.'
  }
}

export default function Auth() {
  const [isLogin, setIsLogin] = useState(true)
  const [role, setRole] = useState('student')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [classPin, setClassPin] = useState('')
  const [className, setClassName] = useState('')
  const [childPin, setChildPin] = useState('')
  const [childName, setChildName] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [resetMode, setResetMode] = useState(false)
  const [resetSent, setResetSent] = useState(false)

  const handleLogin = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password)
    } catch (err) {
      setError(authErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  const handleReset = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await sendPasswordResetEmail(auth, email.trim())
      setResetSent(true)
    } catch (err) {
      setError(
        err.code === 'auth/invalid-email'
          ? 'That email address looks invalid.'
          : err.code === 'auth/too-many-requests'
          ? 'Too many attempts. Try again in a few minutes.'
          : 'Could not send the email. Check your connection and try again.'
      )
    } finally {
      setLoading(false)
    }
  }

  const handleRegister = async (e) => {
    e.preventDefault()
    setError('')

    const cleanName = username.trim()
    const cleanEmail = email.trim()
    const cleanClassName = className.trim()
    const cleanChildName = childName.trim()

    if (!cleanName) {
      setError('Enter a username.')
      return
    }
    if (role === 'teacher' && !cleanClassName) {
      setError('Enter a class name.')
      return
    }
    if (role === 'student' && classPin.length !== 6) {
      setError('Class PIN must be 6 digits.')
      return
    }
    if (role === 'parent' && childPin.length !== 6) {
      setError('Your child’s parent PIN must be 6 digits.')
      return
    }
    if (role === 'parent' && !cleanChildName) {
      setError("Enter your child's username.")
      return
    }

    setLoading(true)
    try {
      const domainCheck = await checkEmailDomain(cleanEmail)
      if (!domainCheck.ok) {
        setError(
          domainCheck.reason === 'unreachable'
            ? 'Could not verify your email domain. Check your connection and try again.'
            : 'Please use a real email address. That domain cannot receive mail.'
        )
        return
      }

      let cred = null
      try {
        cred = await createUserWithEmailAndPassword(auth, cleanEmail, password)
      } catch (err) {
        setError(authErrorMessage(err))
        return
      }

      const uid = cred.user.uid
      let classId = null
      let teacherPin = null

      try {
        if (role === 'parent') {
          // Verifies the PIN and the child's username before the account is kept.
          await linkChild(db, uid, childPin, cleanChildName)
        } else if (role === 'teacher') {
          const pin = await findFreeClassPin(db)
          const classRef = doc(collection(db, 'classes'))
          await setDoc(classRef, {
            name: cleanClassName,
            pin,
            teacherId: uid,
            teacherName: cleanName,
            groups: {},
            createdAt: new Date().toISOString(),
          })
          classId = classRef.id
          // Second check catches two teachers picking the same PIN at once.
          teacherPin = (await pinInUse(db, pin, classId))
            ? await rotateClassPin(db, classId)
            : pin
        } else {
          const q = query(collection(db, 'classes'), where('pin', '==', classPin))
          const snapshot = await getDocs(q)
          if (snapshot.empty) {
            setError('Invalid class PIN.')
            throw new Error('handled')
          }
          classId = snapshot.docs[0].id
        }

        await setDoc(doc(db, 'users', uid), {
          username: cleanName,
          email: cleanEmail,
          role,
          classId,
          classPin: teacherPin,
          emailDomain: domainCheck.domain,
          domainVerified: true,
          banned: false,
          groupId: null,
          createdAt: new Date().toISOString(),
        })
      } catch (err) {
        // The account exists in Auth but has no working profile in Firestore.
        // Leaving it behind would bake it in as a phantom user, so remove it
        // and ask the person to try again.
        await deleteUser(cred.user).catch(() => {})
        const linkMessage = linkErrorMessage(err)
        if (linkMessage) {
          setError(linkMessage)
        } else if (err.message !== 'handled') {
          setError('Could not finish creating your account. Try again.')
        }
        return
      }
    } finally {
      setLoading(false)
    }
  }

  const backToAuth = () => {
    setResetMode(false)
    setResetSent(false)
    setError('')
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="brand-mark" aria-hidden="true">F</div>
          <span>FountHW</span>
        </div>

        {error && (
          <div className="note error" style={{ marginBottom: 16 }} role="alert">
            {error}
          </div>
        )}

        {resetMode ? (
          <form onSubmit={handleReset}>
            <h2 className="auth-title">Reset your password</h2>
            {resetSent ? (
              <div className="note" style={{ marginBottom: 16 }}>
                If an account exists for {email.trim()}, a reset link is on its
                way. Check your inbox and spam folder.
              </div>
            ) : (
              <>
                <div className="field">
                  <label>Email</label>
                  <input
                    className="input"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoComplete="email"
                  />
                </div>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ width: '100%' }}
                  disabled={loading}
                >
                  {loading ? 'Sending...' : 'Send reset link'}
                </button>
              </>
            )}
            <div className="auth-foot">
              <button type="button" className="link-btn" onClick={backToAuth}>
                Back to sign in
              </button>
            </div>
          </form>
        ) : isLogin ? (
          <form onSubmit={handleLogin}>
            <div className="field">
              <label>Email</label>
              <input
                className="input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </div>
            <div className="field">
              <label>Password</label>
              <PasswordInput
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </div>
            <div style={{ textAlign: 'right', marginBottom: 14 }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setResetMode(true)
                  setResetSent(false)
                  setError('')
                }}
              >
                Forgot password?
              </button>
            </div>
            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%' }}
              disabled={loading}
            >
              {loading ? 'Signing in...' : 'Sign in'}
            </button>

            <div className="auth-foot">
              No account yet?{' '}
              <button
                type="button"
                className="link-btn"
                onClick={() => {
                  setIsLogin(false)
                  setError('')
                }}
              >
                Create one
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleRegister}>
            <div className="segment" role="group" aria-label="Account type">
              {ROLES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  aria-pressed={role === r.id}
                  className={role === r.id ? 'on' : ''}
                  onClick={() => {
                    setRole(r.id)
                    setError('')
                  }}
                >
                  {r.label}
                </button>
              ))}
            </div>

            <div className="field">
              <label>{role === 'parent' ? 'Your name' : 'Username'}</label>
              <input
                className="input"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                autoComplete="nickname"
              />
            </div>
            <div className="field">
              <label>Email</label>
              <input
                className="input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </div>
            <div className="field">
              <label>Password</label>
              <PasswordInput
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
                autoComplete="new-password"
                required
              />
            </div>
            {role === 'student' ? (
              <div className="field">
                <label>Class PIN (6 digits)</label>
                <input
                  className="input"
                  type="text"
                  inputMode="numeric"
                  value={classPin}
                  onChange={(e) => setClassPin(e.target.value.replace(/\D/g, ''))}
                  maxLength={6}
                  required
                />
              </div>
            ) : role === 'teacher' ? (
              <div className="field">
                <label>Class name</label>
                <input
                  className="input"
                  type="text"
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  placeholder="e.g. English Level 5"
                  required
                />
              </div>
            ) : (
              <>
                <div className="field">
                  <label>Child’s parent PIN (6 digits)</label>
                  <input
                    className="input"
                    type="text"
                    inputMode="numeric"
                    value={childPin}
                    onChange={(e) => setChildPin(e.target.value.replace(/\D/g, ''))}
                    maxLength={6}
                    required
                  />
                </div>
                <div className="field">
                  <label>Child’s username</label>
                  <input
                    className="input"
                    type="text"
                    value={childName}
                    onChange={(e) => setChildName(e.target.value)}
                    required
                  />
                </div>
              </>
            )}
            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%' }}
              disabled={loading}
            >
              {loading ? 'Creating account...' : 'Create account'}
            </button>
            <div className="auth-foot">
              Already have an account?{' '}
              <button
                type="button"
                className="link-btn"
                onClick={() => {
                  setIsLogin(true)
                  setError('')
                }}
              >
                Sign in
              </button>
            </div>
          </form>
        )}

        <div className="auth-note">
          FountHW is a small beta app. Use an email you can access — you will
          need it to reset your password.
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', marginTop: 16 }}>
          <ThemeToggle />
        </div>
      </div>
    </div>
  )
}
