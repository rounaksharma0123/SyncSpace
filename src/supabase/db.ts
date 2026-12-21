import { supabase, SUPABASE_URL, SUPABASE_ANON_KEY } from './config'
import { getCurrentUid } from './auth'
import { generateSessionCode } from '../data/mockData'
import type { Session, Participant, Track, QueueItem } from '../types'

// ─── Clock Synchronization via Supabase ───────────────────────────────────────
let serverTimeOffset = 0

async function syncServerClock() {
  try {
    const start = Date.now()
    const res = await fetch(`${SUPABASE_URL}/rest/v1/`, {
      method: 'HEAD',
      headers: { apikey: SUPABASE_ANON_KEY },
    })
    const end = Date.now()
    const dateHeader = res.headers.get('date')
    if (dateHeader) {
      const serverDate = new Date(dateHeader).getTime()
      const rtt = Math.max(0, end - start)
      serverTimeOffset = serverDate - (start + Math.floor(rtt / 2))
    }
  } catch {}
}

if (typeof window !== 'undefined') {
  syncServerClock()
  setInterval(syncServerClock, 30000)
}

export function getEstimatedServerTime(): number {
  return Date.now() + serverTimeOffset
}

// ─── Sessions ─────────────────────────────────────────────────────────────────

export async function createSessionInDB(hostName: string): Promise<Session> {
  const uid = getCurrentUid()
  const code = generateSessionCode()

  const { data: sessionRow, error } = await supabase
    .from('sessions')
    .insert({
      code,
      host_id: uid,
      host_name: hostName,
      name: `${hostName}'s Session`,
      is_active: true,
    })
    .select()
    .single()

  if (error || !sessionRow) {
    throw new Error(error?.message || 'Failed to create session in Supabase')
  }

  const sessionId = sessionRow.id

  // Add host as participant
  await supabase.from('participants').upsert({
    session_id: sessionId,
    user_id: uid,
    display_name: hostName,
    is_host: true,
    is_online: true,
    joined_at: new Date().toISOString(),
  })

  // Initialize playback row
  await supabase.from('playback').upsert({
    session_id: sessionId,
    track: null,
    is_playing: false,
    progress_ms: 0,
    updated_at: getEstimatedServerTime(),
  })

  return {
    id: sessionId,
    code: sessionRow.code,
    hostId: sessionRow.host_id,
    hostName: sessionRow.host_name,
    name: sessionRow.name,
    createdAt: new Date(sessionRow.created_at).getTime(),
    isActive: sessionRow.is_active,
    participants: [],
  }
}

export async function findSessionByCode(code: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('sessions')
    .select('id')
    .eq('code', code.toUpperCase())
    .eq('is_active', true)
    .maybeSingle()

  if (error || !data) return null
  return data.id
}

export async function getSessionOnce(sessionId: string): Promise<Session | null> {
  const { data, error } = await supabase
    .from('sessions')
    .select('*')
    .eq('id', sessionId)
    .maybeSingle()

  if (error || !data) return null

  return {
    id: data.id,
    code: data.code,
    hostId: data.host_id,
    hostName: data.host_name,
    name: data.name,
    createdAt: new Date(data.created_at).getTime(),
    isActive: data.is_active,
    participants: [],
  }
}

export async function endSession(sessionId: string): Promise<void> {
  await supabase.from('sessions').update({ is_active: false }).eq('id', sessionId)
}

export async function vanishSession(sessionId: string): Promise<void> {
  try {
    // 1. Notify listeners immediately by setting is_active = false
    await supabase.from('sessions').update({ is_active: false }).eq('id', sessionId)
    // 2. Cascade delete will clean up participants, playback, queue
    await supabase.from('sessions').delete().eq('id', sessionId)
  } catch (err) {
    console.error('Error vanishing session:', err)
  }
}

// ─── Participants ─────────────────────────────────────────────────────────────

export async function joinSessionInDB(
  sessionId: string,
  displayName: string,
  isHost = false
): Promise<void> {
  const uid = getCurrentUid()
  await supabase.from('participants').upsert({
    session_id: sessionId,
    user_id: uid,
    display_name: displayName,
    is_host: isHost,
    is_online: true,
    joined_at: new Date().toISOString(),
  })
}

export async function setParticipantOnline(sessionId: string, online: boolean, targetUid?: string): Promise<void> {
  const uid = targetUid || getCurrentUid()
  if (!sessionId || !uid) return
  try {
    await supabase
      .from('participants')
      .update({ is_online: online })
      .match({ session_id: sessionId, user_id: uid })
  } catch (err) {
    console.warn('setParticipantOnline error:', err)
  }
}

export async function removeParticipant(sessionId: string, targetUid?: string): Promise<void> {
  const uid = targetUid || getCurrentUid()
  if (!sessionId || !uid) return
  try {
    await supabase
      .from('participants')
      .delete()
      .match({ session_id: sessionId, user_id: uid })
  } catch (err) {
    console.warn('removeParticipant error:', err)
  }
}

// ─── Song Requests ────────────────────────────────────────────────────────────

export async function addSongRequest(
  sessionId: string,
  request: {
    track: Track
    requestedBy: string
  }
): Promise<string> {
  const uid = getCurrentUid()
  const { data, error } = await supabase
    .from('song_requests')
    .insert({
      session_id: sessionId,
      track: request.track,
      requested_by: request.requestedBy,
      requested_by_id: uid,
      status: 'pending',
      requested_at: Date.now(),
    })
    .select('id')
    .single()

  if (error || !data) {
    throw new Error(error?.message || 'Failed to request song')
  }

  return data.id
}

export async function updateRequestStatus(
  _sessionId: string,
  requestId: string,
  status: 'approved' | 'rejected'
): Promise<void> {
  await supabase.from('song_requests').update({ status }).eq('id', requestId)
}

// ─── Shared Session Queue (Up Next) ──────────────────────────────────────────

export async function addToSessionQueue(
  sessionId: string,
  track: Track,
  addedBy: string
): Promise<string> {
  const { data, error } = await supabase
    .from('session_queue')
    .insert({
      session_id: sessionId,
      track,
      added_by: addedBy,
      added_at: Date.now(),
    })
    .select('id')
    .single()

  if (error || !data) {
    throw new Error(error?.message || 'Failed to add track to queue')
  }

  return data.id
}

export async function removeFromSessionQueue(
  _sessionId: string,
  queueItemId: string
): Promise<void> {
  await supabase.from('session_queue').delete().eq('id', queueItemId)
}

export async function clearSessionQueue(sessionId: string): Promise<void> {
  await supabase.from('session_queue').delete().eq('session_id', sessionId)
}

// ─── Playback Sync ────────────────────────────────────────────────────────────

export interface LivePlaybackState {
  track: Track | null
  isPlaying: boolean
  progressMs: number
  updatedAt: number
}

export async function updateSessionPlayback(
  sessionId: string,
  state: Partial<LivePlaybackState>
): Promise<void> {
  const now = getEstimatedServerTime()
  const payload = {
    session_id: sessionId,
    track: state.track ?? null,
    is_playing: state.isPlaying ?? false,
    progress_ms: Math.round(state.progressMs ?? 0),
    updated_at: now,
  }

  // 1. Broadcast over Supabase Realtime channel for instant sub-20ms packet sync
  const channel = supabase.channel(`playback:${sessionId}`)
  channel.send({
    type: 'broadcast',
    event: 'sync',
    payload: {
      track: payload.track,
      isPlaying: payload.is_playing,
      progressMs: payload.progress_ms,
      updatedAt: now,
    },
  }).catch(() => {})

  // 2. Persist in playback table
  await supabase.from('playback').upsert(payload)
}

// ─── Realtime Subscriptions ───────────────────────────────────────────────────

type Unsubscribe = () => void

export function subscribeToSession(
  sessionId: string,
  callback: (session: Omit<Session, 'participants'> | null) => void
): Unsubscribe {
  // Initial fetch
  getSessionOnce(sessionId).then((s) => {
    if (s) callback(s)
  }).catch(() => {})

  const channel = supabase
    .channel(`session_changes:${sessionId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'sessions',
        filter: `id=eq.${sessionId}`,
      },
      (payload) => {
        if (payload.eventType === 'DELETE') {
          callback(null)
          return
        }
        const row = payload.new as any
        if (row && typeof row === 'object') {
          if (row.is_active === false) {
            callback(null)
            return
          }
          callback({
            id: row.id || sessionId,
            code: row.code || '',
            hostId: row.host_id || '',
            hostName: row.host_name || 'Host',
            name: row.name || 'Session',
            createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
            isActive: row.is_active !== false,
          })
        }
      }
    )
    .subscribe()

  return () => {
    supabase.removeChannel(channel)
  }
}

export function subscribeToParticipants(
  sessionId: string,
  callback: (participants: Participant[]) => void
): Unsubscribe {
  const fetchParticipants = async () => {
    try {
      const { data, error } = await supabase
        .from('participants')
        .select('*')
        .eq('session_id', sessionId)
      if (error) {
        console.warn('Failed to fetch participants:', error)
        return
      }
      if (Array.isArray(data)) {
        callback(
          data.map((p) => ({
            id: p.user_id || `u-${Math.random().toString(36).slice(2, 7)}`,
            displayName: (p.display_name || 'Guest').trim() || 'Guest',
            joinedAt: p.joined_at ? new Date(p.joined_at).getTime() : Date.now(),
            isHost: Boolean(p.is_host),
            isOnline: Boolean(p.is_online),
          }))
        )
      }
    } catch (err) {
      console.warn('subscribeToParticipants error:', err)
    }
  }

  fetchParticipants()

  const channel = supabase
    .channel(`participants_changes:${sessionId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'participants',
        filter: `session_id=eq.${sessionId}`,
      },
      () => {
        fetchParticipants()
      }
    )
    .subscribe()

  return () => {
    supabase.removeChannel(channel)
  }
}

export function subscribeToPlayback(
  sessionId: string,
  callback: (playback: LivePlaybackState | null) => void
): Unsubscribe {
  // Initial database fetch
  supabase
    .from('playback')
    .select('*')
    .eq('session_id', sessionId)
    .maybeSingle()
    .then(({ data }) => {
      if (data) {
        callback({
          track: data.track,
          isPlaying: data.is_playing,
          progressMs: data.progress_ms,
          updatedAt: Number(data.updated_at),
        })
      }
    })

  const channel = supabase.channel(`playback:${sessionId}`)

  // Ultra-fast Realtime broadcast events
  channel
    .on('broadcast', { event: 'sync' }, ({ payload }) => {
      if (payload) {
        callback(payload as LivePlaybackState)
      }
    })
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'playback',
        filter: `session_id=eq.${sessionId}`,
      },
      (payload) => {
        const row = payload.new as any
        if (row) {
          callback({
            track: row.track,
            isPlaying: row.is_playing,
            progressMs: row.progress_ms,
            updatedAt: Number(row.updated_at),
          })
        }
      }
    )
    .subscribe()

  return () => {
    supabase.removeChannel(channel)
  }
}

export function subscribeToQueue(
  sessionId: string,
  callback: (requests: any[]) => void
): Unsubscribe {
  const fetchQueue = async () => {
    const { data } = await supabase
      .from('song_requests')
      .select('*')
      .eq('session_id', sessionId)
      .order('requested_at', { ascending: false })

    if (data) {
      callback(
        data.map((r) => ({
          id: r.id,
          track: r.track,
          requestedBy: r.requested_by,
          requestedById: r.requested_by_id,
          status: r.status,
          requestedAt: Number(r.requested_at),
        }))
      )
    }
  }

  fetchQueue()

  const channel = supabase
    .channel(`song_requests_changes:${sessionId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'song_requests',
        filter: `session_id=eq.${sessionId}`,
      },
      () => {
        fetchQueue()
      }
    )
    .subscribe()

  return () => {
    supabase.removeChannel(channel)
  }
}

export function subscribeToSessionQueue(
  sessionId: string,
  callback: (items: QueueItem[]) => void
): Unsubscribe {
  const fetchSessionQueue = async () => {
    const { data } = await supabase
      .from('session_queue')
      .select('*')
      .eq('session_id', sessionId)
      .order('added_at', { ascending: true })

    if (data) {
      callback(
        data.map((q) => ({
          id: q.id,
          track: q.track,
          addedBy: q.added_by,
          addedAt: Number(q.added_at),
        }))
      )
    }
  }

  fetchSessionQueue()

  const channel = supabase
    .channel(`session_queue_changes:${sessionId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'session_queue',
        filter: `session_id=eq.${sessionId}`,
      },
      () => {
        fetchSessionQueue()
      }
    )
    .subscribe()

  return () => {
    supabase.removeChannel(channel)
  }
}
