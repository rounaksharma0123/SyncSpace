import { useState, useEffect } from 'react'
import { subscribeToPlayback, type LivePlaybackState } from '../supabase/db'

export function usePlayback(sessionId: string | null): LivePlaybackState | null {
  const [playback, setPlayback] = useState<LivePlaybackState | null>(null)

  useEffect(() => {
    if (!sessionId) return
    const unsub = subscribeToPlayback(sessionId, (data) => {
      setPlayback(data)
    })
    return unsub
  }, [sessionId])

  return playback
}
