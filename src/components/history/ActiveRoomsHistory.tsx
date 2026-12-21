import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Radio, Users, Crown, ArrowRight, X, Clock, Sparkles } from 'lucide-react'
import { getActiveRoomsHistory, removeRoomFromHistory, type SavedRoom } from '../../services/roomHistoryService'
import { useAuthStore } from '../../store/authStore'
import Button from '../ui/Button'

export default function ActiveRoomsHistory() {
  const navigate = useNavigate()
  const [rooms, setRooms] = useState<SavedRoom[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    getActiveRoomsHistory()
      .then((res) => {
        if (active) setRooms(res)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const handleRejoin = async (room: SavedRoom) => {
    if (room.role === 'host') {
      useAuthStore.setState({
        sessionId: room.sessionId,
        isHost: true,
        displayName: room.hostName || 'Host',
      })
      navigate('/dashboard')
    } else {
      useAuthStore.setState({
        sessionId: room.sessionId,
        isHost: false,
      })
      navigate(`/session/${room.sessionId}`)
    }
  }

  const handleDismiss = (sessionId: string) => {
    removeRoomFromHistory(sessionId)
    setRooms((prev) => prev.filter((r) => r.sessionId !== sessionId))
  }

  if (loading || rooms.length === 0) return null

  return (
    <div className="card p-5 border-accent/30 bg-gradient-to-b from-card to-accent/5 rounded-2xl shadow-xl max-w-xl mx-auto text-left space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="relative">
            <Radio size={18} className="text-accent" />
            <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
              Active Rooms History
              <Sparkles size={13} className="text-accent" />
            </h3>
            <p className="text-xs text-muted">Rooms you visited that are still open and live right now</p>
          </div>
        </div>
        <span className="text-xs bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded-full font-medium">
          {rooms.length} Active
        </span>
      </div>

      <div className="space-y-2.5">
        {rooms.map((room) => {
          const isHost = room.role === 'host'
          return (
            <div
              key={room.sessionId}
              className="flex items-center justify-between gap-3 p-3 rounded-xl bg-surface/70 hover:bg-surface border border-border/60 hover:border-accent/40 transition-all group"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 mb-0.5">
                  <p className="text-sm font-bold text-white truncate">{room.name || 'SyncSpace Session'}</p>
                  <span className="font-mono text-xs font-extrabold text-accent bg-accent/10 px-1.5 py-0.5 rounded border border-accent/20">
                    {room.code}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs text-muted">
                  <span className="flex items-center gap-1">
                    {isHost ? (
                      <Crown size={12} className="text-amber-400" />
                    ) : (
                      <Users size={12} className="text-muted" />
                    )}
                    {isHost ? 'You are the Host' : `Host: ${room.hostName || 'Friend'}`}
                  </span>
                  <span>·</span>
                  <span className="flex items-center gap-1 text-[11px]">
                    <Clock size={11} />
                    {new Date(room.lastJoinedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-shrink-0">
                <Button
                  size="sm"
                  onClick={() => handleRejoin(room)}
                  className="text-xs font-bold px-3 py-1.5 flex items-center gap-1 shadow-sm"
                >
                  Rejoin {isHost ? 'as Host 👑' : 'Room ⚡'}
                  <ArrowRight size={13} />
                </Button>
                <button
                  onClick={() => handleDismiss(room.sessionId)}
                  className="p-1.5 text-muted hover:text-white rounded-lg hover:bg-card transition-colors"
                  title="Dismiss from history"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
