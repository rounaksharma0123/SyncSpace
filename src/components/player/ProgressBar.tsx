import { usePlayerStore } from '../../store/playerStore'

export default function ProgressBar() {
  const { track, progressMs, seekTo } = usePlayerStore()

  const isLive = track?.source === 'livestream' || Boolean(track?.isLiveStream)
  const duration = track?.durationMs ?? 1
  const percent = isLive ? 100 : Math.min((progressMs / duration) * 100, 100)

  const fmt = (ms: number) => {
    const s = Math.floor(ms / 1000)
    return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`
  }

  if (isLive) {
    return (
      <div className="w-full">
        <div className="relative h-1.5 bg-red-500/20 rounded-full overflow-hidden">
          <div className="h-full w-full rounded-full bg-gradient-to-r from-red-500 via-accent to-red-500 animate-pulse" />
        </div>
        <div className="flex justify-between mt-1.5 text-xs select-none">
          <span className="text-red-400 font-semibold flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping" />
            LIVE · {fmt(progressMs)}
          </span>
          <span className="text-muted">Real-Time Broadcast</span>
        </div>
      </div>
    )
  }

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
    const targetMs = Math.floor(ratio * duration)
    seekTo(targetMs)
  }

  return (
    <div className="w-full">
      <div
        className="group relative h-1.5 bg-border rounded-full cursor-pointer hover:h-2.5 transition-all duration-150"
        onClick={handleSeek}
      >
        <div
          className="h-full rounded-full bg-accent transition-all duration-150"
          style={{ width: `${percent}%` }}
        />
        <div
          className="absolute top-1/2 -translate-y-1/2 w-3 h-3 bg-white rounded-full shadow opacity-0 group-hover:opacity-100 transition-opacity"
          style={{ left: `calc(${percent}% - 6px)` }}
        />
      </div>
      <div className="flex justify-between mt-1.5 text-xs text-muted select-none">
        <span>{fmt(progressMs)}</span>
        <span>{fmt(duration)}</span>
      </div>
    </div>
  )
}
