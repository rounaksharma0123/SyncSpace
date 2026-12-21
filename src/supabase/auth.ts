import { supabase } from './config'

let cachedUid: string | null = null

/**
 * Ensures the user has an anonymous session in Supabase.
 * Returns the authenticated user record.
 */
export async function ensureAnonymousAuth(): Promise<{ uid: string; displayName?: string; photoURL?: string | null }> {
  try {
    const { data: sessionData } = await supabase.auth.getSession()
    if (sessionData.session?.user) {
      cachedUid = sessionData.session.user.id
      return {
        uid: sessionData.session.user.id,
        displayName: sessionData.session.user.user_metadata?.display_name,
        photoURL: sessionData.session.user.user_metadata?.avatar_url || null,
      }
    }

    const { data, error } = await supabase.auth.signInAnonymously()
    if (!error && data.user) {
      cachedUid = data.user.id
      return {
        uid: data.user.id,
        displayName: data.user.user_metadata?.display_name,
        photoURL: null,
      }
    }
  } catch (err) {
    console.warn('Supabase anonymous sign-in fallback:', err)
  }

  // Persistent fallback anonymous ID
  let localUid = typeof window !== 'undefined' ? localStorage.getItem('syncspace_local_uid') : null
  if (!localUid) {
    localUid = 'anon_' + Math.random().toString(36).slice(2, 11) + Date.now().toString(36)
    if (typeof window !== 'undefined') {
      localStorage.setItem('syncspace_local_uid', localUid)
    }
  }
  cachedUid = localUid
  return { uid: localUid }
}

/**
 * Returns the current authenticated UID, or generated persistent guest UID.
 */
export function getCurrentUid(): string {
  if (cachedUid) return cachedUid
  if (typeof window !== 'undefined') {
    const local = localStorage.getItem('syncspace_local_uid')
    if (local) {
      cachedUid = local
      return local
    }
  }
  const fallback = 'anon_' + Math.random().toString(36).slice(2, 11)
  if (typeof window !== 'undefined') {
    localStorage.setItem('syncspace_local_uid', fallback)
  }
  cachedUid = fallback
  return fallback
}

/**
 * Subscribes to auth state changes.
 */
export function onAuthChange(callback: (user: any) => void): () => void {
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    if (session?.user) {
      cachedUid = session.user.id
      callback({
        uid: session.user.id,
        displayName: session.user.user_metadata?.display_name || 'Guest',
        photoURL: session.user.user_metadata?.avatar_url || null,
      })
    } else {
      callback(null)
    }
  })
  return () => {
    data.subscription.unsubscribe()
  }
}

/**
 * Signs in with Google via Supabase OAuth.
 */
export async function signInWithGoogle() {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin + '/dashboard',
    },
  })
  if (error) throw error
  return data
}

/**
 * Logs out the current user.
 */
export async function logOutUser(): Promise<void> {
  cachedUid = null
  await supabase.auth.signOut()
}
