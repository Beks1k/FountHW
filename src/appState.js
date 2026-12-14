export function resolveView({
  user,
  userData,
  serverData,
  hasProfile,
  loading,
  profileError,
}) {
  if (!user) return loading ? 'loading' : 'auth'

  if (serverData?.banned) return 'banned'

  if (hasProfile === false) return 'inactive'

  // A failed profile read with no cached copy must not spin forever.
  if (profileError && !userData) return 'error'

  if (loading && !userData) return 'loading'

  return 'app'
}

export function mergeProfile(userData, serverData) {
  return { ...(userData || {}), ...(serverData || {}) }
}
