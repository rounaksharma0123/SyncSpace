import {
  ref,
  set,
  get,
  update,
  onValue,
  off,
  push,
} from 'firebase/database'
import { db } from './config'
import { getCurrentUid } from './auth'
import { generateSessionCode } from '../data/mockData'
import type { Session, Participant, Track, QueueItem } from '../types'

// ─── Clock Synchronization via Firebase ───────────────────────────────────────
let serverTimeOffset = 0
if (typeof window !== 'undefined') {
  try {
    const offsetRef = ref(db, '.info/serverTimeOffset')
    onValue(offsetRef, (snap) => {
      serverTimeOffset = (snap.val() as number) || 0
    })
  } catch {}
}

export function getEstimatedServerTime(): number {
  return Date.now() + serverTimeOffset
}

// ─── Session ─────────────────────────────────────────────────────────────────

/**
 * Creates a new session in Firebase.
 * Returns the session object including its generated id.
 */
export async function createSessionInDB(hostName: string): Promise<Session> {
  const uid = getCurrentUid()
  const code = generateSessionCode()
  const sessionRef = push(ref(db, 'sessions'))
  const sessionId = sessionRef.key!

  const session: Omit<Session, 'participants'> & { participants?: Record<string, Participant> } = {
    id: sessionId,
    code,
    hostId: uid,
    hostName,
    name: `${hostName}'s Session`,
    createdAt: Date.now(),
    isActive: true,
    participants: {},
  }

  // Write session data
  await set(ref(db, `sessions/${sessionId}`), session)

  // Write code → sessionId index for fast lookup
  await set(ref(db, `codes/${code}`), sessionId)

  // Add host as a participant
  await set(ref(db, `participants/${sessionId}/${uid}`), {
    displayName: hostName,
    joinedAt: Date.now(),
    isHost: true,
    online: true,
  })

  return { ...session, participants: [] }
}

/**
 * Looks up a session by its 6-char code.
 * Returns the session id if found, null otherwise.
 */
export async function findSessionByCode(code: string): Promise<string | null> {
  const snap = await get(ref(db, `codes/${code.toUpperCase()}`))
  if (!snap.exists()) return null
  return snap.val() as string
}

/**
 * Fetches a session snapshot once (non-reactive).
 */
export async function getSessionOnce(sessionId: string): Promise<Session | null> {
  const snap = await get(ref(db, `sessions/${sessionId}`))
  if (!snap.exists()) return null
  const data = snap.val()
  return { ...data, participants: [] }
}

/**
 * Marks a session as inactive (host ended it).
 */
export async function endSession(sessionId: string): Promise<void> {
  await update(ref(db, `sessions/${sessionId}`), { isActive: false })
}

/**
 * Permanently vanishes / destroys a room in Firebase.
 * Only the host can trigger this. The room, code index, and active playback are removed.
 */
export async function vanishSession(sessionId: string): Promise<void> {
  try {
    const session = await getSessionOnce(sessionId)
    if (session?.code) {
      await set(ref(db, `codes/${session.code.toUpperCase()}`), null)
    }
    // Mark as inactive immediately so participants react, then remove data
    await update(ref(db, `sessions/${sessionId}`), { isActive: false })
    await set(ref(db, `playback/${sessionId}`), null)
    await set(ref(db, `queue/${sessionId}`), null)
    await set(ref(db, `sessionQueue/${sessionId}`), null)
    await set(ref(db, `participants/${sessionId}`), null)
    await set(ref(db, `sessions/${sessionId}`), null)
  } catch (err) {
    console.error('Error vanishing session:', err)
  }
}

// ─── Participants ─────────────────────────────────────────────────────────────

/**
 * Adds the current user to a session's participants list.
 */
export async function joinSessionInDB(
  sessionId: string,
  displayName: string,
  isHost = false
): Promise<void> {
  const uid = getCurrentUid()
  await set(ref(db, `participants/${sessionId}/${uid}`), {
    displayName,
    joinedAt: Date.now(),
    isHost,
    online: true,
  })
}

/**
 * Marks the participant as offline (used on tab close via onDisconnect).
 */
export async function setParticipantOnline(sessionId: string, online: boolean): Promise<void> {
  const uid = getCurrentUid()
  await update(ref(db, `participants/${sessionId}/${uid}`), { online })
}

/**
 * Removes the participant from the session.
 */
export async function removeParticipant(sessionId: string): Promise<void> {
  const uid = getCurrentUid()
  await set(ref(db, `participants/${sessionId}/${uid}`), null)
}

// ─── Queue ───────────────────────────────────────────────────────────────────

/**
 * Adds a song request to the session queue.
 */
export async function addSongRequest(
  sessionId: string,
  request: {
    track: Track
    requestedBy: string
  }
): Promise<string> {
  const uid = getCurrentUid()
  const queueRef = push(ref(db, `queue/${sessionId}`))
  const requestId = queueRef.key!

  await set(queueRef, {
    track: request.track,
    requestedBy: request.requestedBy,
    requestedById: uid,
    status: 'pending',
    requestedAt: Date.now(),
  })

  return requestId
}

/**
 * Updates the status of a song request (approved / rejected).
 * Only the host should call this.
 */
export async function updateRequestStatus(
  sessionId: string,
  requestId: string,
  status: 'approved' | 'rejected'
): Promise<void> {
  await update(ref(db, `queue/${sessionId}/${requestId}`), { status })
}

// ─── Shared Session Queue (Up Next) ──────────────────────────────────────────

/**
 * Appends a track to the shared Up Next queue in Firebase.
 */
export async function addToSessionQueue(
  sessionId: string,
  track: Track,
  addedBy: string
): Promise<string> {
  const qRef = push(ref(db, `sessionQueue/${sessionId}`))
  const id = qRef.key!
  await set(qRef, {
    id,
    track,
    addedBy,
    addedAt: Date.now(),
  })
  return id
}

/**
 * Removes a track from the shared Up Next queue.
 */
export async function removeFromSessionQueue(
  sessionId: string,
  queueItemId: string
): Promise<void> {
  await set(ref(db, `sessionQueue/${sessionId}/${queueItemId}`), null)
}

/**
 * Clears the session queue.
 */
export async function clearSessionQueue(sessionId: string): Promise<void> {
  await set(ref(db, `sessionQueue/${sessionId}`), null)
}

/**
 * Subscribes to the live Up Next queue for a session.
 */
export function subscribeToSessionQueue(
  sessionId: string,
  callback: (items: QueueItem[]) => void
): Unsubscribe {
  const r = ref(db, `sessionQueue/${sessionId}`)
  const handler = (snap: any) => {
    if (!snap.exists()) {
      callback([])
      return
    }
    const data: Record<string, any> = snap.val()
    const items: QueueItem[] = Object.entries(data)
      .map(([id, item]) => ({ id, ...item }))
      .sort((a, b) => a.addedAt - b.addedAt)
    callback(items)
  }
  onValue(r, handler)
  return () => off(r, 'value', handler)
}

// ─── Playback Sync ────────────────────────────────────────────────────────────

export interface LivePlaybackState {
  track: Track | null
  isPlaying: boolean
  progressMs: number
  updatedAt: number
}

/**
 * Updates the shared playback state for a session in Firebase.
 */
export async function updateSessionPlayback(
  sessionId: string,
  state: Partial<LivePlaybackState>
): Promise<void> {
  await update(ref(db, `playback/${sessionId}`), {
    ...state,
    updatedAt: getEstimatedServerTime(),
  })
}

/**
 * Subscribes to the live playback state of a session.
 */
export function subscribeToPlayback(
  sessionId: string,
  callback: (playback: LivePlaybackState | null) => void
): Unsubscribe {
  const r = ref(db, `playback/${sessionId}`)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handler = (snap: any) => {
    if (!snap.exists()) {
      callback(null)
      return
    }
    callback(snap.val() as LivePlaybackState)
  }
  onValue(r, handler)
  return () => off(r, 'value', handler)
}

// ─── Real-time Listeners ──────────────────────────────────────────────────────

type Unsubscribe = () => void

/**
 * Subscribes to live session data.
 */
export function subscribeToSession(
  sessionId: string,
  callback: (session: Omit<Session, 'participants'> | null) => void
): Unsubscribe {
  const r = ref(db, `sessions/${sessionId}`)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handler = (snap: any) => {
    if (!snap.exists()) {
      callback(null)
      return
    }
    const data = snap.val()
    callback({ ...data, participants: [] })
  }
  onValue(r, handler)
  return () => off(r, 'value', handler)
}

/**
 * Subscribes to live participant list for a session.
 */
export function subscribeToParticipants(
  sessionId: string,
  callback: (participants: Participant[]) => void
): Unsubscribe {
  const r = ref(db, `participants/${sessionId}`)
  const handler = (snap: any) => {
    if (!snap.exists()) {
      callback([])
      return
    }
    const data: Record<string, any> = snap.val()
    const participants: Participant[] = Object.entries(data).map(([uid, p]) => ({
      id: uid,
      displayName: p.displayName,
      joinedAt: p.joinedAt,
      isHost: p.isHost ?? false,
      isOnline: p.online ?? false,
    }))
    callback(participants)
  }
  onValue(r, handler)
  return () => off(r, 'value', handler)
}

/**
 * Subscribes to live queue for a session.
 */
export function subscribeToQueue(
  sessionId: string,
  callback: (requests: any[]) => void
): Unsubscribe {
  const r = ref(db, `queue/${sessionId}`)
  const handler = (snap: any) => {
    if (!snap.exists()) {
      callback([])
      return
    }
    const data: Record<string, any> = snap.val()
    const requests = Object.entries(data)
      .map(([id, req]) => ({ id, ...req }))
      .sort((a, b) => b.requestedAt - a.requestedAt)
    callback(requests)
  }
  onValue(r, handler)
  return () => off(r, 'value', handler)
}
