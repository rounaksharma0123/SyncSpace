import { useState } from 'react'
import {
  Check,
  X,
  Clock,
  Music,
  Play,
  Trash2,
  Plus,
  ListMusic,
  Search,
} from 'lucide-react'
import Avatar from '../ui/Avatar'
import Badge from '../ui/Badge'
import Modal from '../ui/Modal'
import Input from '../ui/Input'
import Button from '../ui/Button'
import type { SongRequest, Track, QueueItem } from '../../types'
import { formatDuration } from '../../data/mockData'
import { searchTracks } from '../../services/musicService'
import { usePlayerStore } from '../../store/playerStore'

interface QueueListProps {
  requests: SongRequest[]
  queueItems?: QueueItem[]
  isHost: boolean
  onApprove: (id: string, playImmediately?: boolean) => void
  onReject: (id: string) => void
  onRemoveFromQueue?: (id: string, index: number) => void
  onPlayQueueTrack?: (track: Track, id?: string) => void
  onAddToQueueManual?: (track: Track) => void
}

export default function QueueList({
  requests,
  queueItems = [],
  isHost,
  onApprove,
  onReject,
  onRemoveFromQueue,
  onPlayQueueTrack,
  onAddToQueueManual,
}: QueueListProps) {
  const currentTrack = usePlayerStore((s) => s.track)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const localQueue = usePlayerStore((s) => s.queue)

  const [showAddModal, setShowAddModal] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<Track[]>([])
  const [searching, setSearching] = useState(false)

  const pending = requests.filter((r) => r.status === 'pending')

  // Merge Firebase queueItems and local store queue
  const displayQueue: { id: string; track: Track; addedBy: string }[] =
    queueItems.length > 0
      ? queueItems.map((q) => ({ id: q.id, track: q.track, addedBy: q.addedBy }))
      : localQueue.map((t, i) => ({ id: `local-${i}`, track: t, addedBy: 'Host' }))

  const handleSearch = async (val: string) => {
    setSearchQuery(val)
    if (!val.trim()) {
      setSearchResults([])
      return
    }
    setSearching(true)
    try {
      const res = await searchTracks(val)
      setSearchResults(res)
    } finally {
      setSearching(false)
    }
  }

  const handleManualAdd = (track: Track) => {
    if (onAddToQueueManual) {
      onAddToQueueManual(track)
    } else {
      usePlayerStore.getState().addToQueue(track)
    }
    setShowAddModal(false)
    setSearchQuery('')
    setSearchResults([])
  }

  return (
    <div className="space-y-6">
      {/* Header bar with Add to Queue action */}
      <div className="flex items-center justify-between border-b border-border/60 pb-3">
        <div className="flex items-center gap-2">
          <ListMusic size={18} className="text-accent" />
          <h2 className="text-base font-bold text-white">Playback Queue</h2>
          <Badge variant="accent">{displayQueue.length} upcoming</Badge>
        </div>
        {isHost && (
          <Button
            size="sm"
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-1.5 text-xs font-semibold"
          >
            <Plus size={14} />
            Add Song to Queue
          </Button>
        )}
      </div>

      {/* 1. Currently Playing */}
      {currentTrack && (
        <div className="card p-3.5 bg-gradient-to-r from-accent/10 to-transparent border-accent/30 rounded-xl">
          <p className="text-[11px] font-bold text-accent uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-accent animate-ping" />
            Now Playing
          </p>
          <div className="flex items-center gap-3">
            <img
              src={currentTrack.artworkUrl}
              alt={currentTrack.album}
              className="w-12 h-12 rounded-lg object-cover flex-shrink-0 shadow-md"
            />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-white truncate">{currentTrack.name}</p>
              <p className="text-xs text-muted truncate">
                {currentTrack.artist} · {formatDuration(currentTrack.durationMs)}
              </p>
            </div>
            {isPlaying && (
              <div className="flex items-end gap-0.5 h-4 flex-shrink-0 px-2">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="eq-bar w-1 rounded-full bg-accent"
                    style={{ animationDelay: `${i * 0.15}s` }}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. Pending Suggestions / Requests (Needs Host Approval) */}
      {pending.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Clock size={15} className="text-amber-400" />
            <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
              Pending Suggestions ({pending.length})
            </h3>
            <span className="text-[11px] text-muted">
              {isHost ? 'Approve to add to queue' : 'Waiting for host'}
            </span>
          </div>

          <div className="space-y-2">
            {pending.map((req) => (
              <div
                key={req.id}
                className="flex items-center gap-3 p-3 rounded-xl bg-amber-400/5 border border-amber-400/20"
              >
                <img
                  src={req.track.artworkUrl}
                  alt={req.track.album}
                  className="w-10 h-10 rounded-lg object-cover flex-shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{req.track.name}</p>
                  <p className="text-xs text-muted truncate">
                    {req.track.artist} · {formatDuration(req.track.durationMs)}
                  </p>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <Avatar name={req.requestedBy} size="sm" className="w-4 h-4 text-[8px]" />
                    <span className="text-xs text-muted">Suggested by {req.requestedBy}</span>
                  </div>
                </div>

                {isHost ? (
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <button
                      onClick={() => onApprove(req.id, false)}
                      className="px-2.5 py-1.5 rounded-lg bg-accent text-black font-bold text-xs flex items-center gap-1 hover:bg-accent/90 transition-all shadow-sm"
                      title="Add to Up Next queue"
                    >
                      <Check size={13} />
                      Queue
                    </button>
                    <button
                      onClick={() => onApprove(req.id, true)}
                      className="px-2 py-1.5 rounded-lg bg-surface hover:bg-card border border-border text-white text-xs flex items-center gap-1"
                      title="Play right now"
                    >
                      <Play size={12} className="fill-current" />
                      Play Now
                    </button>
                    <button
                      onClick={() => onReject(req.id)}
                      className="p-1.5 rounded-lg bg-destructive/10 hover:bg-destructive/20 border border-destructive/20 text-destructive text-xs"
                      title="Reject request"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <Badge variant="muted">Pending Host</Badge>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Up Next (The Real Queue) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Music size={15} className="text-accent" />
            <h3 className="text-xs font-bold text-muted uppercase tracking-wider">
              Up Next ({displayQueue.length})
            </h3>
          </div>
          {displayQueue.length > 0 && isHost && (
            <button
              onClick={() => {
                usePlayerStore.getState().clearQueue()
              }}
              className="text-xs text-muted hover:text-destructive transition-colors"
            >
              Clear Queue
            </button>
          )}
        </div>

        {displayQueue.length === 0 ? (
          <div className="text-center py-8 px-4 rounded-xl border border-dashed border-border/80 text-muted space-y-2">
            <Music size={32} className="mx-auto opacity-30 text-accent" />
            <p className="text-sm font-medium text-white">Queue is empty</p>
            <p className="text-xs max-w-sm mx-auto">
              Approved song suggestions and songs you queue will appear here and play next automatically!
            </p>
            {isHost && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowAddModal(true)}
                className="mt-2 text-xs"
              >
                <Plus size={13} className="mr-1" />
                Find Songs to Queue
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {displayQueue.map((item, idx) => (
              <div
                key={item.id || idx}
                className="flex items-center gap-3 p-2.5 rounded-xl bg-card hover:bg-card/80 border border-border/60 transition-all group"
              >
                <span className="w-5 text-center font-mono text-xs text-muted font-bold">
                  {idx + 1}
                </span>

                <img
                  src={item.track.artworkUrl}
                  alt={item.track.album}
                  className="w-10 h-10 rounded-lg object-cover flex-shrink-0"
                />

                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{item.track.name}</p>
                  <p className="text-xs text-muted truncate">
                    {item.track.artist} · {formatDuration(item.track.durationMs)}
                  </p>
                  <span className="text-[10px] text-accent font-medium">
                    {item.addedBy ? `Queued by ${item.addedBy}` : 'In Queue'}
                  </span>
                </div>

                {isHost && (
                  <div className="flex items-center gap-1.5 opacity-90 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={() => {
                        if (onPlayQueueTrack) {
                          onPlayQueueTrack(item.track, item.id)
                        } else {
                          usePlayerStore.getState().setTrack(item.track)
                          if (onRemoveFromQueue) {
                            onRemoveFromQueue(item.id, idx)
                          } else {
                            usePlayerStore.getState().removeFromQueue(idx)
                          }
                        }
                      }}
                      className="p-1.5 rounded-lg bg-accent/20 hover:bg-accent text-accent hover:text-black transition-colors"
                      title="Play this track now"
                    >
                      <Play size={13} className="fill-current" />
                    </button>
                    <button
                      onClick={() => {
                        if (onRemoveFromQueue) {
                          onRemoveFromQueue(item.id, idx)
                        } else {
                          usePlayerStore.getState().removeFromQueue(idx)
                        }
                      }}
                      className="p-1.5 rounded-lg hover:bg-destructive/20 text-muted hover:text-destructive transition-colors"
                      title="Remove from queue"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Song to Queue Modal */}
      <Modal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        title="Add Song to Up Next Queue"
      >
        <div className="space-y-4">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <Input
              value={searchQuery}
              onChange={(e) => handleSearch(e.target.value)}
              placeholder="Search Hindi, Bollywood, or paste a YouTube link…"
              className="pl-9"
              autoFocus
            />
          </div>

          <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
            {searching && (
              <div className="text-center py-6 text-xs text-muted">Searching tracks…</div>
            )}

            {!searching && searchResults.length === 0 && searchQuery && (
              <div className="text-center py-6 text-xs text-muted">
                No songs found. Try another title or artist name.
              </div>
            )}

            {searchResults.map((t) => (
              <div
                key={t.id}
                className="flex items-center gap-3 p-2 rounded-xl bg-surface hover:bg-card border border-border/50 transition-colors"
              >
                <img
                  src={t.artworkUrl}
                  alt={t.album}
                  className="w-10 h-10 rounded-lg object-cover flex-shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-white truncate">{t.name}</p>
                  <p className="text-[11px] text-muted truncate">
                    {t.artist} · {formatDuration(t.durationMs)}
                  </p>
                </div>
                <Button size="sm" onClick={() => handleManualAdd(t)} className="text-xs px-2.5 py-1">
                  <Plus size={12} className="mr-1" />
                  Add to Queue
                </Button>
              </div>
            ))}
          </div>
        </div>
      </Modal>
    </div>
  )
}
