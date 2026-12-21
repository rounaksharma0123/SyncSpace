import { useEffect, useState } from 'react'
import { Sparkles, Plus, Play, ListPlus, Loader2 } from 'lucide-react'
import { getTrendingAudiusTracks, getHindiTrendingTracks } from '../../services/musicService'
import { usePlayerStore } from '../../store/playerStore'
import { formatDuration } from '../../data/mockData'
import type { Track } from '../../types'

interface SongSuggestionsProps {
  onSelectTrack: (track: Track) => void
  onRequestTrack?: (track: Track) => void
  onAddToQueue?: (track: Track) => void
  isHost?: boolean
}

type CategoryTab = 'all' | 'hindi' | 'global'

export default function SongSuggestions({
  onSelectTrack,
  onRequestTrack,
  onAddToQueue,
  isHost = false,
}: SongSuggestionsProps) {
  const currentTrack = usePlayerStore((s) => s.track)
  const [tab, setTab] = useState<CategoryTab>('hindi')
  const [globalTracks, setGlobalTracks] = useState<Track[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    let active = true
    setLoading(true)
    getTrendingAudiusTracks(12)
      .then((tracks) => {
        if (!active) return
        setGlobalTracks(tracks)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const hindiTracks = getHindiTrendingTracks()

  let displayed: Track[] = []
  if (tab === 'hindi') {
    displayed = hindiTracks
  } else if (tab === 'global') {
    displayed = globalTracks
  } else {
    displayed = [...hindiTracks.slice(0, 4), ...globalTracks.slice(0, 4)]
  }

  const recommendations = displayed.filter((t) => t.id !== currentTrack?.id).slice(0, 6)

  return (
    <div className="card p-4 space-y-3 border-accent/20 bg-accent/5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles size={16} className="text-accent animate-pulse" />
          <h4 className="text-sm font-semibold text-white">Suggested Tracks</h4>
        </div>

        {/* Category switcher */}
        <div className="flex items-center gap-1 bg-surface/80 p-0.5 rounded-lg border border-border/50 text-xs">
          <button
            onClick={() => setTab('hindi')}
            className={`px-2 py-1 rounded-md font-medium transition-all ${
              tab === 'hindi' ? 'bg-accent text-black font-bold shadow-sm' : 'text-muted hover:text-white'
            }`}
          >
            🇮🇳 Hindi Hits
          </button>
          <button
            onClick={() => setTab('global')}
            className={`px-2 py-1 rounded-md font-medium transition-all ${
              tab === 'global' ? 'bg-accent text-black font-bold shadow-sm' : 'text-muted hover:text-white'
            }`}
          >
            🌐 Global
          </button>
          <button
            onClick={() => setTab('all')}
            className={`px-2 py-1 rounded-md font-medium transition-all ${
              tab === 'all' ? 'bg-accent text-black font-bold shadow-sm' : 'text-muted hover:text-white'
            }`}
          >
            All
          </button>
        </div>
      </div>

      {loading && tab === 'global' ? (
        <div className="py-6 flex items-center justify-center gap-2 text-xs text-muted">
          <Loader2 size={14} className="animate-spin text-accent" />
          Loading discovery tracks…
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {recommendations.map((track) => (
            <div
              key={track.id}
              className="flex items-center gap-2.5 p-2 rounded-xl bg-card/60 hover:bg-card border border-border/50 hover:border-accent/30 transition-all group"
            >
              <img
                src={track.artworkUrl}
                alt={track.album}
                className="w-10 h-10 rounded-lg object-cover flex-shrink-0"
              />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-white truncate">{track.name}</p>
                <p className="text-[11px] text-muted truncate">
                  {track.artist} · {formatDuration(track.durationMs)}
                </p>
              </div>

              <div className="flex items-center gap-1 flex-shrink-0">
                {isHost && onAddToQueue && (
                  <button
                    onClick={() => onAddToQueue(track)}
                    className="p-1.5 rounded-lg bg-surface hover:bg-card border border-border text-muted hover:text-white transition-colors"
                    title="Add to Up Next queue"
                  >
                    <ListPlus size={13} />
                  </button>
                )}
                <button
                  onClick={() => {
                    if (isHost) {
                      onSelectTrack(track)
                    } else if (onRequestTrack) {
                      onRequestTrack(track)
                    } else {
                      onSelectTrack(track)
                    }
                  }}
                  className="p-1.5 rounded-lg bg-accent/20 hover:bg-accent text-accent hover:text-black transition-colors"
                  title={isHost ? 'Play now' : 'Request track'}
                >
                  {isHost ? <Play size={12} className="fill-current" /> : <Plus size={12} />}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
