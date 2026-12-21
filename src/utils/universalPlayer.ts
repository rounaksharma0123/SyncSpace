import type { Track } from '../types'

/**
 * Universal Synchronized Player
 * Coordinates playback state across the host and participants.
 */
class UniversalPlayer {
  private currentTrack: Track | null = null
  private isPlaying = false
  private volume = 0.8
  private hasInteracted = false
  private onStateChangeCallback: ((isPlaying: boolean, progressMs: number) => void) | null = null

  constructor() {
    if (typeof window !== 'undefined') {
      const unlock = () => {
        this.hasInteracted = true
        window.removeEventListener('click', unlock)
        window.removeEventListener('touchstart', unlock)
      }
      window.addEventListener('click', unlock)
      window.addEventListener('touchstart', unlock)
    }
  }

  public getHasInteracted(): boolean {
    return this.hasInteracted
  }

  public getTrack(): Track | null {
    return this.currentTrack
  }

  public getIsPlaying(): boolean {
    return this.isPlaying
  }

  public setOnStateChange(cb: (isPlaying: boolean, progressMs: number) => void) {
    this.onStateChangeCallback = cb
  }

  public notifyState(isPlaying: boolean, progressMs: number) {
    this.isPlaying = isPlaying
    if (this.onStateChangeCallback) {
      this.onStateChangeCallback(isPlaying, progressMs)
    }
  }

  public setVolume(percent: number) {
    this.volume = Math.max(0, Math.min(1, percent / 100))
  }

  public getVolume(): number {
    return this.volume
  }

  public playTrack(track: Track, _startPositionMs = 0) {
    this.currentTrack = track
    this.isPlaying = true
  }

  public pause() {
    this.isPlaying = false
  }

  public resume() {
    this.isPlaying = true
  }

  public seek(_positionMs: number) {
    // Handled by IntegratedPlayer
  }

  public async syncWithHost(
    track: Track | null,
    hostPlaying: boolean,
    _progressMs: number,
    _updatedAt: number
  ) {
    if (!track) return
    this.currentTrack = track
    this.isPlaying = hostPlaying
  }
}

export const universalPlayer = new UniversalPlayer()
