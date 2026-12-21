import { useState, useEffect } from 'react'
import { onAuthChange, ensureAnonymousAuth } from '../supabase/auth'

interface AuthState {
  user: any
  uid: string | null
  loading: boolean
  error: string | null
}

/**
 * Automatically signs the user in anonymously via Supabase when the app loads.
 * Returns the current authenticated user and loading state.
 */
export function useAuth(): AuthState {
  const [state, setState] = useState<AuthState>({
    user: null,
    uid: null,
    loading: true,
    error: null,
  })

  useEffect(() => {
    // Listen for auth state changes first
    const unsub = onAuthChange((user) => {
      setState({ user, uid: user?.uid ?? null, loading: false, error: null })
    })

    // Then trigger anonymous sign-in if not already signed in
    ensureAnonymousAuth().catch((err: Error) => {
      setState((s) => ({ ...s, loading: false, error: err.message }))
    })

    return unsub
  }, [])

  return state
}
