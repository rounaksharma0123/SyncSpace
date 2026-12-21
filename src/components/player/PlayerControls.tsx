import {
  Play, Pause, SkipBack, SkipForward, Shuffle, Repeat, Repeat1
} from 'lucide-react'
import { usePlayerStore } from '../../store/playerStore'

interface PlayerControlsProps {
  size?: 'compact' | 'full'
}

export default function PlayerControls({ size = 'full' }: PlayerControlsProps) {
  const { isPlaying, shuffle, repeat, togglePlay, skipNext, skipPrev, toggleShuffle, cycleRepeat } =
    usePlayerStore()

  const iconSize = size === 'compact' ? 16 : 20
  const playIconSize = size === 'compact' ? 18 : 22

  const RepeatIcon = repeat === 'track' ? Repeat1 : Repeat

  return (
    <div className={`flex items-center ${size === 'compact' ? 'gap-2' : 'gap-3'}`}>
      {/* Shuffle */}
      <button
        onClick={toggleShuffle}
        className={`transition-colors ${shuffle ? 'text-accent' : 'text-muted hover:text-white'}`}
        title="Shuffle"
      >
        <Shuffle size={iconSize} />
      </button>

      {/* Prev */}
      <button
        onClick={skipPrev}
        className="text-muted hover:text-white transition-colors"
        title="Previous"
      >
        <SkipBack size={iconSize} className="fill-current" />
      </button>

      {/* Play / Pause */}
      <button
        onClick={togglePlay}
        className="w-10 h-10 rounded-full bg-white hover:scale-105 active:scale-95 transition-transform flex items-center justify-center flex-shrink-0 shadow-lg"
        title={isPlaying ? 'Pause' : 'Play'}
      >
        {isPlaying ? (
          <Pause size={playIconSize} className="text-black fill-black" />
        ) : (
          <Play size={playIconSize} className="text-black fill-black ml-0.5" />
        )}
      </button>

      {/* Next */}
      <button
        onClick={skipNext}
        className="text-muted hover:text-white transition-colors"
        title="Next"
      >
        <SkipForward size={iconSize} className="fill-current" />
      </button>

      {/* Repeat */}
      <button
        onClick={cycleRepeat}
        className={`transition-colors ${repeat !== 'off' ? 'text-accent' : 'text-muted hover:text-white'}`}
        title="Repeat"
      >
        <RepeatIcon size={iconSize} />
      </button>
    </div>
  )
}
