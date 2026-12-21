import { create } from 'zustand'
import {
  createSessionInDB,
  findSessionByCode,
  joinSessionInDB,
  setParticipantOnline,
  removeParticipant,
  updateRequestStatus,
  addSongRequest,
} from '../supabase/db'
import { ensureAnonymousAuth, signInWithGoogle, logOutUser, getCurrentUid } from '../supabase/auth'
import type { Track } from '../types'

interface AuthStore {
  uid: string | null
  displayName: string | null
  photoUrl: string | null
  sessionId: string | null
  isHost: boolean
  ready: boolean

  // Actions
  init: () => Promise<void>
  loginWithGoogle: () => Promise<string | null>
  logout: () => Promise<void>
  createSession: (hostName: string) => Promise<string>
  joinSession: (code: string, displayName: string) => Promise<{ ok: boolean; sessionId?: string; error?: string }>
  leaveSession: () => Promise<void>
  requestSong: (sessionId: string, track: Track, displayName: string) => Promise<void>
  approveRequest: (sessionId: string, requestId: string) => Promise<void>
  rejectRequest: (sessionId: string, requestId: string) => Promise<void>
}

export const useAuthStore = create<AuthStore>((set, get) => ({
  uid: null,
  displayName: null,
  photoUrl: null,
  sessionId: null,
  isHost: false,
  ready: false,

  init: async () => {
    const user = await ensureAnonymousAuth()
    set({
      uid: user.uid,
      displayName: user.displayName || get().displayName,
      photoUrl: user.photoURL,
      ready: true,
    })
  },

  loginWithGoogle: async () => {
    try {
      await signInWithGoogle()
      return 'Google User'
    } catch (err) {
      console.warn('Google sign-in dismissed/failed:', err)
      return null
    }
  },

  logout: async () => {
    await logOutUser()
    set({ uid: null, displayName: null, photoUrl: null, sessionId: null, isHost: false })
  },

  createSession: async (hostName: string) => {
    await get().init()
    const session = await createSessionInDB(hostName)
    set({ displayName: hostName, sessionId: session.id, isHost: true })
    return session.id
  },

  joinSession: async (code: string, displayName: string) => {
    await get().init()
    const sessionId = await findSessionByCode(code.toUpperCase())
    if (!sessionId) {
      return { ok: false, error: 'Session not found. Check the code and try again.' }
    }
    await joinSessionInDB(sessionId, displayName)
    set({ displayName, sessionId, isHost: false })
    return { ok: true, sessionId }
  },

  leaveSession: async () => {
    const { sessionId, uid } = get()
    if (!sessionId) return
    const currentUid = uid || getCurrentUid()
    try {
      if (currentUid) {
        await setParticipantOnline(sessionId, false, currentUid)
        await removeParticipant(sessionId, currentUid)
      }
    } catch {
      // Ignore errors on leave
    }
    set({ sessionId: null, isHost: false })
  },

  requestSong: async (sessionId: string, track: Track, displayName: string) => {
    await addSongRequest(sessionId, {
      track,
      requestedBy: displayName,
    })
  },

  approveRequest: async (sessionId: string, requestId: string) => {
    await updateRequestStatus(sessionId, requestId, 'approved')
  },

  rejectRequest: async (sessionId: string, requestId: string) => {
    await updateRequestStatus(sessionId, requestId, 'rejected')
  },
}))
