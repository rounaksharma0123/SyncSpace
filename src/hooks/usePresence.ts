import { useEffect } from 'react'
import { supabase } from '../supabase/config'
import { setParticipantOnline } from '../supabase/db'
import { getCurrentUid } from '../supabase/auth'

/**
 * Registers presence for the current user in a session via Supabase Realtime.
 * Tracks online state and marks them offline on unmount or tab close.
 */
export function usePresence(sessionId: string | null) {
  useEffect(() => {
    if (!sessionId) return

    const myUid = getCurrentUid()
    if (!myUid) return

    setParticipantOnline(sessionId, true, myUid).catch(() => {})

    const channel = supabase.channel(`presence:${sessionId}_${myUid}`, {
      config: { presence: { key: myUid } },
    })

    channel
      .on('presence', { event: 'sync' }, () => {})
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({ online: true, uid: myUid, updatedAt: Date.now() })
        }
      })

    const handleBeforeUnload = () => {
      setParticipantOnline(sessionId, false, myUid).catch(() => {})
    }
    window.addEventListener('beforeunload', handleBeforeUnload)

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload)
      channel.untrack().catch(() => {})
      supabase.removeChannel(channel)
      setParticipantOnline(sessionId, false, myUid).catch(() => {})
    }
  }, [sessionId])
}
