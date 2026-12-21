import { Crown, Wifi, WifiOff, Users } from 'lucide-react'
import Avatar from '../ui/Avatar'
import Badge from '../ui/Badge'
import type { Participant } from '../../types'

interface ParticipantListProps {
  participants?: Participant[] | null
}

export default function ParticipantList({ participants }: ParticipantListProps) {
  const safeList = (participants || []).filter(
    (p): p is Participant => Boolean(p && typeof p === 'object')
  )
  const online = safeList.filter((p) => Boolean(p.isOnline))
  const offline = safeList.filter((p) => !p.isOnline)
  const all = [...online, ...offline]

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-muted uppercase tracking-wider">
          Listeners
        </h3>
        <Badge variant="online">
          <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
          {online.length} online
        </Badge>
      </div>

      <div className="space-y-1.5">
        {all.length === 0 ? (
          <div className="p-4 text-center text-xs text-muted rounded-xl bg-surface/40 border border-border/50">
            <Users size={18} className="mx-auto mb-1.5 opacity-40 text-accent" />
            Waiting for listeners to join…
          </div>
        ) : (
          all.map((p, idx) => (
            <ParticipantRow key={p.id || `p-${idx}`} participant={p} />
          ))
        )}
      </div>
    </div>
  )
}

function ParticipantRow({ participant: p }: { participant: Participant }) {
  const name = (p.displayName || 'Guest').trim() || 'Guest'
  return (
    <div
      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors ${
        p.isOnline ? 'hover:bg-white/5' : 'opacity-50'
      }`}
    >
      <div className="relative">
        <Avatar name={name} size="sm" />
        <span
          className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-card ${
            p.isOnline ? 'bg-green-400' : 'bg-muted'
          }`}
        />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <p className="text-sm font-medium text-white truncate">{name}</p>
          {p.isHost && <Crown size={12} className="text-amber-400 flex-shrink-0" />}
        </div>
        <p className="text-xs text-muted">
          {p.isOnline ? (
            <span className="flex items-center gap-1">
              <Wifi size={10} /> Listening
            </span>
          ) : (
            <span className="flex items-center gap-1">
              <WifiOff size={10} /> Away
            </span>
          )}
        </p>
      </div>
    </div>
  )
}
