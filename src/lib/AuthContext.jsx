import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'

import { setActiveCommunityId, supabase, unwrap } from './supabase'

const AuthContext = createContext(null)
const COMMUNITY_KEY = 'churchreport.activeCommunity'

// Communities the user may work in, with their role.
// Superadmins get every community with the role 'superadmin'.
async function loadAccess(userId) {
  const profile = unwrap(
    await supabase
      .from('profiles')
      .select('id, display_name, locale, is_superadmin')
      .eq('id', userId)
      .single()
  )

  let communities
  if (profile.is_superadmin) {
    const rows = unwrap(
      await supabase.from('communities').select('id, name').order('name')
    )
    communities = rows.map((c) => ({ ...c, role: 'superadmin' }))
  } else {
    const rows = unwrap(
      await supabase
        .from('community_memberships')
        .select('role, communities ( id, name )')
        .eq('user_id', userId)
    )
    communities = rows
      .filter((row) => row.communities)
      .map((row) => ({ ...row.communities, role: row.role }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }

  return { profile, communities }
}

function readStoredCommunity() {
  try {
    return localStorage.getItem(COMMUNITY_KEY)
  } catch {
    return null
  }
}

function storeCommunity(id) {
  try {
    localStorage.setItem(COMMUNITY_KEY, id)
  } catch {
    // storage unavailable: the choice is simply not remembered
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [communities, setCommunities] = useState([])
  const [communityId, setCommunityId] = useState(null)
  const [loading, setLoading] = useState(true)

  const applySession = useCallback(async (session) => {
    const authUser = session?.user ?? null

    if (!authUser) {
      setUser(null)
      setProfile(null)
      setCommunities([])
      setCommunityId(null)
      setActiveCommunityId(null)
      return
    }

    const access = await loadAccess(authUser.id)
    const stored = readStoredCommunity()
    const active =
      access.communities.find((c) => c.id === stored) ?? access.communities[0] ?? null

    setActiveCommunityId(active?.id ?? null)
    setUser(authUser)
    setProfile(access.profile)
    setCommunities(access.communities)
    setCommunityId(active?.id ?? null)
  }, [])

  // Restore the session when the app starts or the page is refreshed,
  // and follow sign-in / sign-out events.
  useEffect(() => {
    let cancelled = false

    supabase.auth
      .getSession()
      .then(({ data }) => (cancelled ? null : applySession(data.session)))
      .catch((error) => console.error('Could not restore the session:', error))
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') applySession(null)
    })

    return () => {
      cancelled = true
      listener.subscription.unsubscribe()
    }
  }, [applySession])

  const login = useCallback(
    async (email, password) => {
      const data = unwrap(
        await supabase.auth.signInWithPassword({ email, password })
      )
      await applySession(data.session)
      return data.user
    },
    [applySession]
  )

  const logout = useCallback(async () => {
    const { error } = await supabase.auth.signOut()
    if (error) console.error('Could not sign out:', error)
    await applySession(null)
  }, [applySession])

  const selectCommunity = useCallback((id) => {
    setActiveCommunityId(id)
    storeCommunity(id)
    setCommunityId(id)
  }, [])

  const community = communities.find((c) => c.id === communityId) ?? null

  const value = useMemo(
    () => ({
      user,
      profile,
      communities,
      community,
      selectCommunity,
      loading,
      login,
      logout,
    }),
    [user, profile, communities, community, selectCommunity, loading, login, logout]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth must be used inside <AuthProvider>.')
  }

  return context
}
