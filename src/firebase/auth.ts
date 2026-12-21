import { signInAnonymously, signInWithPopup, GoogleAuthProvider, onAuthStateChanged, signOut } from 'firebase/auth'
import type { User } from 'firebase/auth'
import { auth } from './config'

/**
 * Signs the user in with Google (1-click popup).
 * Returns the authenticated Firebase User.
 */
export async function signInWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider()
  const result = await signInWithPopup(auth, provider)
  return result.user
}

/**
 * Signs the user in anonymously if they aren't already signed in.
 * Returns the Firebase User object.
 */
export async function ensureAnonymousAuth(): Promise<User> {
  if (auth.currentUser) return auth.currentUser

  const { user } = await signInAnonymously(auth)
  return user
}

/**
 * Sign out
 */
export async function logOutUser(): Promise<void> {
  await signOut(auth)
}

/**
 * Subscribe to auth state changes.
 */
export function onAuthChange(callback: (user: User | null) => void) {
  return onAuthStateChanged(auth, callback)
}

/** Get the current user's uid */
export function getCurrentUid(): string {
  const user = auth.currentUser
  if (!user) throw new Error('Not authenticated')
  return user.uid
}
