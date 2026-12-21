import { Heart, Disc3, Radio, Youtube } from 'lucide-react'
import { useState } from 'react'
import { usePlayerStore } from '../../store/playerStore'
import PlayerControls from './PlayerControls'
import ProgressBar from './ProgressBar'
import VolumeControl from './VolumeControl'

interface NowPlayingProps {
  variant?: 'bar' | 'card'
}

export default function NowPlaying({ variant = 'card' }: NowPlayingProps) {
  const { track, isPlaying } = usePlayerStore()
  const [liked, setLiked] = useState(false)

  if (!track) {
    if (variant === 'bar') return null
    return (
      <div className="card p-8 text-center space-y-3 border-border/80">
        <div className="w-24 h-24 rounded-full bg-surface border border-border mx-auto flex items-center justify-center">
          <Disc3 size={40} className="text-muted animate-spin" style={{ animationDuration: '12s' }} />
        </div>
        <div>
          <h3 className="text-lg font-bold text-white">Ready to Jam</h3>
          <p className="text-xs text-muted mt-1">
            Pick a trending track below, search Audius, or share a local MP3 file!
          </p>
        </div>
      </div>
    )
  }

  if (variant === 'bar') {
    return (
      <div className="fixed bottom-16 md:bottom-0 left-0 right-0 z-30 bg-surface/95 backdrop-blur-lg border-t border-border px-4 py-3">
        <div className="max-w-7xl mx-auto flex items-center gap-4">
          {/* Track info */}
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div
              className={`w-12 h-12 rounded-lg overflow-hidden flex-shrink-0 ${
                isPlaying ? 'vinyl-spin' : 'vinyl-paused'
              }`}
              style={{ animationDuration: '8s' }}
            >
              <img src={track.artworkUrl} alt={track.album} className="w-full h-full object-cover" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">{track.name}</p>
              <p className="text-xs text-muted truncate">{track.artist}</p>
            </div>
            <button
              onClick={() => setLiked((l) => !l)}
              className={`flex-shrink-0 transition-colors ${
                liked ? 'text-accent' : 'text-muted hover:text-white'
              }`}
            >
              <Heart size={16} className={liked ? 'fill-current' : ''} />
            </button>
          </div>

          {/* Controls */}
          <div className="hidden md:flex flex-col items-center gap-2 flex-1">
            <PlayerControls size="compact" />
            <ProgressBar />
          </div>

          {/* Volume */}
          <div className="hidden lg:block flex-1">
            <div className="flex justify-end">
              <VolumeControl />
            </div>
          </div>
        </div>
        {/* Mobile progress */}
        <div className="md:hidden mt-2">
          <ProgressBar />
        </div>
      </div>
    )
  }

  // Pure Vinyl Art / Live Broadcast / YouTube Video Card
  const isYouTube = track.source === 'youtube' && Boolean(track.youtubeId)
  const isLiveStream = track.source === 'livestream' || Boolean(track.isLiveStream)

  return (
    <div className="card p-6 space-y-5 text-center">
      {isYouTube ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-500/15 text-red-400 border border-red-500/30 font-semibold">
              <Youtube size={13} />
              YouTube Sync
            </span>
            <span className="text-muted text-[11px]">Synced across all listeners</span>
          </div>
          {/* Slot where GlobalAudioHost aligns the persistent YouTube IFrame without reloading on tab switch */}
          <div
            id="syncspace-yt-slot"
            className="w-full aspect-video rounded-2xl bg-black/80 border border-red-500/25 overflow-hidden flex items-center justify-center text-xs text-muted"
          >
            Loading YouTube player…
          </div>
        </div>
      ) : (
        /* Spinning Vinyl Record with Album Cover Center (or Live Broadcast Studio Ring) */
        <div className="relative mx-auto w-52 h-52 sm:w-60 sm:h-60 flex items-center justify-center">
          {/* Vinyl Disc Grooves */}
          <div
            className={`w-full h-full rounded-full bg-gradient-to-tr from-black via-zinc-900 to-black p-3.5 shadow-2xl border-4 ${
              isLiveStream ? 'border-red-500/50' : 'border-zinc-800'
            } flex items-center justify-center ${
              isPlaying ? 'vinyl-spin' : 'vinyl-paused'
            }`}
            style={{
              boxShadow: isLiveStream
                ? '0 0 38px rgba(239, 68, 68, 0.25), inset 0 0 15px rgba(255,255,255,0.08)'
                : '0 0 35px rgba(0,0,0,0.8), inset 0 0 15px rgba(255,255,255,0.08)',
            }}
          >
            {/* Subtle vinyl groove ring */}
            <div className="w-full h-full rounded-full border border-white/5 flex items-center justify-center p-3">
              <div className="w-full h-full rounded-full border border-white/10 flex items-center justify-center p-3">
                {/* Album Art Center Label */}
                <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden border-2 border-zinc-700 shadow-inner flex items-center justify-center bg-zinc-900">
                  {isLiveStream ? (
                    <Radio size={36} className="text-red-400 animate-pulse" />
                  ) : (
                    <>
                      <img
                        src={track.artworkUrl}
                        alt={track.album}
                        className="w-full h-full object-cover"
                      />
                      {/* Center hole spindle */}
                      <div className="absolute inset-0 m-auto w-4 h-4 rounded-full bg-zinc-900 border-2 border-zinc-600 shadow" />
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Live / Equalizer Badge */}
          {isLiveStream ? (
            <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-1.5 bg-red-500/20 px-3 py-1 rounded-full border border-red-500/40 shadow-lg">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
              <span className="text-[11px] font-bold text-red-400 tracking-wider uppercase">
                Live Audio
              </span>
            </div>
          ) : (
            isPlaying && (
              <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 flex items-end gap-1 bg-surface/90 px-3 py-1 rounded-full border border-border shadow-lg">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div
                    key={i}
                    className="eq-bar w-1 rounded-full bg-accent"
                    style={{ animationDelay: `${i * 0.12}s` }}
                  />
                ))}
              </div>
            )
          )}
        </div>
      )}

      {/* Track Details */}
      <div className="flex items-center justify-between text-left pt-2">
        <div className="min-w-0 pr-3">
          <h3 className="text-xl sm:text-2xl font-bold text-white truncate">{track.name}</h3>
          <p className="text-muted text-sm truncate mt-0.5">
            {track.artist} · <span className="opacity-80">{track.album}</span>
          </p>
        </div>
        <button
          onClick={() => setLiked((l) => !l)}
          className={`p-2 rounded-xl border border-border hover:border-accent/50 transition-colors flex-shrink-0 ${
            liked ? 'text-accent bg-accent/10 border-accent/40' : 'text-muted hover:text-white'
          }`}
          title={liked ? 'Liked' : 'Like'}
        >
          <Heart size={20} className={liked ? 'fill-current' : ''} />
        </button>
      </div>

      {/* Seekable Progress Bar */}
      <ProgressBar />

      {/* Player Controls */}
      <div className="flex justify-center pt-1">
        <PlayerControls />
      </div>
    </div>
  )
}
