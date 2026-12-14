import ThemeToggle from './ThemeToggle'
import useSignOut from '../hooks/useSignOut'
import useOnline from '../hooks/useOnline'

const ICONS = {
  homework: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M4 6h16M4 12h16M4 18h10" />
    </svg>
  ),
  announcements: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 11l18-7-7 18-3-8-8-3z" />
    </svg>
  ),
  groups: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="9" cy="8" r="3" />
      <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" />
      <path d="M17 11h4M19 9v4" />
    </svg>
  ),
  students: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" />
    </svg>
  ),
  grades: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2l8 4v6c0 5-3.5 9-8 10-4.5-1-8-5-8-10V6z" />
    </svg>
  ),
  admin: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M12 9v4M12 17h.01" />
      <path d="M10.3 3.9 2 18h20L13.7 3.9a2 2 0 0 0-3.4 0z" />
    </svg>
  ),
  profile: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
    </svg>
  ),
  children: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="9" r="3" />
      <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" />
      <path d="M17 12c2 0 4 1 4 4M17 6c1.7 0 3 1.3 3 3" />
    </svg>
  ),
}

const ROLE_LABEL = { teacher: 'Teacher', parent: 'Parent', student: 'Student' }

function initials(name) {
  if (!name) return '?'
  return name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

function NavButton({ item, active, onNavigate }) {
  return (
    <button
      type="button"
      className={`nav-item ${active === item.id ? 'on' : ''}`}
      onClick={() => onNavigate(item.id)}
      aria-current={active === item.id ? 'page' : undefined}
    >
      {ICONS[item.id]}
      <span>{item.label}</span>
      {item.badge > 0 && (
        <span className="nav-pill" aria-label={`${item.badge} pending`}>
          {item.badge}
        </span>
      )}
    </button>
  )
}

export default function AppShell({
  userData,
  nav,
  active,
  onNavigate,
  title,
  subtitle,
  actions,
  children,
}) {
  const allItems = nav.flatMap((g) => g.items)
  const signOutUser = useSignOut()
  const online = useOnline()

  return (
    <div className="app">
      <aside className="sidebar" aria-label="Main navigation">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">F</div>
          FountHW
        </div>

        <nav aria-label="Main navigation">
          {nav.map((group) => (
            <div key={group.label} role="group" aria-label={group.label}>
              <div className="nav-label" aria-hidden="true">{group.label}</div>
              {group.items.map((item) => (
                <NavButton
                  key={item.id}
                  item={item}
                  active={active}
                  onNavigate={onNavigate}
                />
              ))}
            </div>
          ))}
        </nav>

        <div className="side-foot">
          <div className="user-chip" style={{ marginBottom: 12 }}>
            <div className="avatar" aria-hidden="true">{initials(userData.username)}</div>
            <div style={{ minWidth: 0 }}>
              <div className="user-chip-name">{userData.username}</div>
              <div className="user-chip-sub">
                {ROLE_LABEL[userData.role] || 'Student'}
              </div>
            </div>
          </div>
          <button
            className="btn btn-ghost"
            style={{ width: '100%' }}
            onClick={signOutUser}
          >
            Logout
          </button>
        </div>
      </aside>

      <main className="main">
        {!online && (
          <div className="offline-banner" role="status">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M1 1l22 22" />
              <path d="M16.7 11.5a10 10 0 0 0-2.8-1.9M5 12.5a10 10 0 0 1 3-1.9M2 8.8A15 15 0 0 1 8 6.5M22 8.8a15 15 0 0 0-5.7-2.2" />
              <path d="M8.5 16a5 5 0 0 1 7 0M12 20h.01" />
            </svg>
            You are offline. Showing saved data; changes will retry when you reconnect.
          </div>
        )}
        <div className="page-head">
          <div style={{ minWidth: 0 }}>
            <h1 className="page-title">{title}</h1>
            {subtitle && <div className="page-sub">{subtitle}</div>}
          </div>
          <div className="head-actions">
            {actions}
            <ThemeToggle />
            <button
              className="icon-btn icon-danger"
              onClick={signOutUser}
              title="Sign out"
              aria-label="Sign out"
            >
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <path d="M16 17l5-5-5-5" />
                <path d="M21 12H9" />
              </svg>
            </button>
          </div>
        </div>
        {children}
      </main>

      <nav className="bottom-nav" aria-label="Main navigation">
        {allItems.map((item) => (
          <NavButton
            key={item.id}
            item={item}
            active={active}
            onNavigate={onNavigate}
          />
        ))}
      </nav>
    </div>
  )
}
