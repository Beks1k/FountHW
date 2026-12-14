import {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useRef,
} from 'react'

const ToastContext = createContext(() => {})
const ConfirmContext = createContext(async () => false)

export function useToast() {
  return useContext(ToastContext)
}

export function useConfirm() {
  return useContext(ConfirmContext)
}

const TOAST_ICONS = {
  success: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 6L9 17l-5-5" />
    </svg>
  ),
  error: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
      <path d="M12 8v5M12 17h.01" />
      <circle cx="12" cy="12" r="9" />
    </svg>
  ),
  info: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
      <path d="M12 16v-5M12 8h.01" />
      <circle cx="12" cy="12" r="9" />
    </svg>
  ),
}

export default function FeedbackProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const [dialog, setDialog] = useState(null)
  const resolver = useRef(null)
  const timers = useRef(new Map())
  const cancelRef = useRef(null)
  const dialogRef = useRef(null)
  const previousFocus = useRef(null)

  useEffect(() => {
    return () => {
      timers.current.forEach((timer) => clearTimeout(timer))
      timers.current.clear()
    }
  }, [])

  const dismiss = useCallback((id) => {
    const timer = timers.current.get(id)
    if (timer) clearTimeout(timer)
    timers.current.delete(id)
    setToasts((list) => list.filter((t) => t.id !== id))
  }, [])

  const toast = useCallback(
    (message, type = 'info', duration = 4000) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      setToasts((list) => [...list, { id, message, type }])
      const timer = setTimeout(() => dismiss(id), duration)
      timers.current.set(id, timer)
      return id
    },
    [dismiss]
  )

  const confirm = useCallback((options) => {
    const settings =
      typeof options === 'string' ? { message: options } : options || {}

    // If a dialog was already waiting, resolve it as cancelled.
    if (resolver.current) {
      resolver.current(null)
      resolver.current = null
    }

    setDialog({
      title: settings.title || 'Are you sure?',
      message: settings.message || '',
      confirmLabel: settings.confirmLabel || 'Confirm',
      cancelLabel: settings.cancelLabel || 'Cancel',
      danger: settings.danger !== false,
      input: settings.input || null,
      inputValue: settings.input?.value || '',
    })
    return new Promise((resolve) => {
      resolver.current = resolve
    })
  }, [])

  const answer = useCallback(
    (result) => {
      const current = dialog
      setDialog(null)
      if (resolver.current) {
        resolver.current(
          current?.input
            ? result
              ? (current.inputValue || '').trim()
              : null
            : result
        )
        resolver.current = null
      }
    },
    [dialog]
  )

  // Keep the latest answer callback available to the keyboard handler without
  // re-running the focus effect (and stealing focus) on every dialog update.
  const answerRef = useRef(answer)
  answerRef.current = answer
  const isOpen = Boolean(dialog)

  useEffect(() => {
    if (!isOpen) return undefined
    previousFocus.current = document.activeElement
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        answerRef.current(false)
        return
      }
      if (e.key !== 'Tab') return
      const focusable = dialogRef.current?.querySelectorAll(
        'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), a[href]'
      )
      if (!focusable || focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    const focusTimer = setTimeout(() => {
      if (!dialogRef.current?.querySelector('input')) cancelRef.current?.focus()
    }, 0)
    return () => {
      window.removeEventListener('keydown', onKey)
      clearTimeout(focusTimer)
      previousFocus.current?.focus?.()
    }
  }, [isOpen])

  return (
    <ToastContext.Provider value={toast}>
      <ConfirmContext.Provider value={confirm}>
        {children}

        <div className="toast-stack" aria-live="polite" aria-atomic="false">
          {toasts.map((t) => (
            <div key={t.id} className={`toast toast-${t.type}`} role="status">
              <span className="toast-icon" aria-hidden="true">
                {TOAST_ICONS[t.type] || TOAST_ICONS.info}
              </span>
              <span className="toast-message">{t.message}</span>
              <button
                className="toast-close"
                onClick={() => dismiss(t.id)}
                aria-label="Dismiss notification"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
          ))}
        </div>

        {dialog && (
          <div
            className="modal-overlay"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) answer(false)
            }}
          >
            <div
              ref={dialogRef}
              className="confirm-card"
              role="dialog"
              aria-modal="true"
              aria-labelledby="confirm-title"
              aria-describedby={dialog.message ? 'confirm-message' : undefined}
              tabIndex={-1}
            >
              <div className={`confirm-icon ${dialog.danger ? 'danger' : ''}`} aria-hidden="true">
                {dialog.danger ? TOAST_ICONS.error : TOAST_ICONS.info}
              </div>
              <h3 className="confirm-title" id="confirm-title">{dialog.title}</h3>
              {dialog.message && (
                <p className="confirm-message" id="confirm-message">{dialog.message}</p>
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  answer(true)
                }}
              >
                {dialog.input && (
                  <div className="field confirm-field">
                    {dialog.input.label && (
                      <label htmlFor="confirm-input">{dialog.input.label}</label>
                    )}
                    <input
                      id="confirm-input"
                      className="input"
                      type="text"
                      autoFocus
                      value={dialog.inputValue}
                      placeholder={dialog.input.placeholder || ''}
                      maxLength={dialog.input.maxLength}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) =>
                        setDialog((d) => ({ ...d, inputValue: e.target.value }))
                      }
                    />
                  </div>
                )}
                <div className="confirm-actions">
                  <button
                    ref={cancelRef}
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => answer(false)}
                  >
                    {dialog.cancelLabel}
                  </button>
                  <button
                    type="submit"
                    className={`btn ${
                      dialog.danger ? 'btn-danger' : 'btn-primary'
                    }`}
                    disabled={
                      !!dialog.input &&
                      (dialog.inputValue || '').trim().length === 0
                    }
                  >
                    {dialog.confirmLabel}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </ConfirmContext.Provider>
    </ToastContext.Provider>
  )
}
