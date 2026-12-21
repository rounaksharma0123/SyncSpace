import { useState, useEffect } from 'react'
import { subscribeToSession, subscribeToParticipants } from '../supabase/db'
import type { Session, Participant } from '../types'

interface LiveSession {
  session: Omit<Session, 'participants'> | null
  participants: Participant[]
  loading: boolean
}

/**
 * Subscribes to a live session and its participant list from Supabase Realtime.
 * Automatically re-renders whenever data changes in the database.
 */
export function useSession(sessionId: string | null): LiveSession {
  const [session, setSession] = useState<Omit<Session, 'participants'> | null>(null)
  const [participants, setParticipants] = useState<Participant[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!sessionId) {
      setLoading(false)
      return
    }

    setLoading(true)

    const unsubSession = subscribeToSession(sessionId, (data) => {
      if (data !== undefined) {
        setSession(data)
      }
      setLoading(false)
    })

    const unsubParticipants = subscribeToParticipants(sessionId, (data) => {
      if (Array.isArray(data)) {
        setParticipants(data)
      }
    })

    return () => {
      unsubSession()
      unsubParticipants()
    }
  }, [sessionId])

  return { session, participants, loading }
}
