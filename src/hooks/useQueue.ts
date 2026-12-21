import { useState, useEffect } from 'react'
import { subscribeToQueue } from '../supabase/db'
import type { SongRequest } from '../types'

/**
 * Subscribes to the live song request queue for a session via Supabase Realtime.
 * Returns an array of SongRequest objects sorted newest-first.
 */
export function useQueue(sessionId: string | null): SongRequest[] {
  const [requests, setRequests] = useState<SongRequest[]>([])

  useEffect(() => {
    if (!sessionId) return

    const unsub = subscribeToQueue(sessionId, (data) => {
      const mapped: SongRequest[] = data.map((item: any) => ({
        id: item.id,
        track: item.track || {
          id: item.trackId,
          name: item.trackName,
          artist: item.artist,
          album: item.album ?? '',
          artworkUrl: item.artworkUrl,
          durationMs: item.durationMs,
        },
        requestedBy: item.requestedBy,
        requestedById: item.requestedById,
        status: item.status,
        requestedAt: item.requestedAt,
      }))
      setRequests(mapped)
    })

    return unsub
  }, [sessionId])

  return requests
}
