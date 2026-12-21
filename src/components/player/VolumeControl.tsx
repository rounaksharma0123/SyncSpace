import { Volume2, VolumeX, Volume1 } from 'lucide-react'
import { usePlayerStore } from '../../store/playerStore'

export default function VolumeControl() {
  const { volumePercent, setVolume } = usePlayerStore()

  const Icon = volumePercent === 0 ? VolumeX : volumePercent < 50 ? Volume1 : Volume2

  return (
    <div className="flex items-center gap-2 min-w-[120px]">
      <button
        onClick={() => setVolume(volumePercent === 0 ? 60 : 0)}
        className="text-muted hover:text-white transition-colors flex-shrink-0"
      >
        <Icon size={16} />
      </button>
      <div className="flex-1 relative">
        <input
          type="range"
          min={0}
          max={100}
          value={volumePercent}
          onChange={(e) => setVolume(Number(e.target.value))}
          className="w-full h-1.5 appearance-none rounded-full cursor-pointer volume-slider"
          style={{
            background: `linear-gradient(to right, #1DB954 ${volumePercent}%, #2e2e42 ${volumePercent}%)`,
          }}
        />
      </div>
    </div>
  )
}
