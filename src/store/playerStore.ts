import { create } from 'zustand'
import type { PlayerState, Track } from '../types'
import { masterAudio } from '../services/masterAudioEngine'
import { getCachedTrendingTracks, getNextAutoplayTrack } from '../services/musicService'
import { useAuthStore } from './authStore'

interface PlayerStore extends PlayerState {
  queue: Track[]
  setTrack: (track: Track) => void
  setTrackSilent: (track: Track) => void
  togglePlay: () => void
  setProgress: (ms: number) => void
  seekTo: (ms: number) => void
  setVolume: (percent: number) => void
  toggleShuffle: () => void
  cycleRepeat: () => void
  skipNext: () => void
  skipPrev: () => void
  addToQueue: (track: Track) => void
  playNextInQueue: (track: Track) => void
  removeFromQueue: (index: number) => void
  clearQueue: () => void
  setQueue: (tracks: Track[]) => void
}

export const usePlayerStore = create<PlayerStore>((set, get) => {
  masterAudio.subscribe((isPlaying, currentMs) => {
    set({ isPlaying, progressMs: currentMs })
  })

  // Listen for song completion and mobile lock-screen media controls (Host only for track skipping)
  if (typeof window !== 'undefined') {
    window.addEventListener('syncspace:song-ended', () => {
      if (useAuthStore.getState().isHost) {
        get().skipNext()
      }
    })

    window.addEventListener('syncspace:media-play', () => {
      if (!get().isPlaying) {
        set({ isPlaying: true })
      }
    })

    window.addEventListener('syncspace:media-pause', () => {
      if (get().isPlaying) {
        set({ isPlaying: false })
      }
    })

    window.addEventListener('syncspace:media-next', () => {
      if (useAuthStore.getState().isHost) {
        get().skipNext()
      }
    })

    window.addEventListener('syncspace:media-prev', () => {
      if (useAuthStore.getState().isHost) {
        get().skipPrev()
      }
    })

    window.addEventListener('syncspace:media-seek', (e: Event) => {
      const customEvent = e as CustomEvent<number>
      if (typeof customEvent.detail === 'number') {
        set({ progressMs: Math.floor(customEvent.detail * 1000) })
      }
    })
  }

  return {
    track: null,
    queue: [],
    isPlaying: false,
    progressMs: 0,
    volumePercent: 85,
    shuffle: false,
    repeat: 'off',

    setTrack: (track) => {
      masterAudio.playTrack(track, 0)
      set({
        track,
        progressMs: 0,
        isPlaying: true,
      })
    },

    setTrackSilent: (track) => {
      set({ track })
    },

    togglePlay: () => {
      const nextPlaying = !get().isPlaying
      if (nextPlaying) {
        const current = get().track
        if (!current) {
          const trending = getCachedTrendingTracks()
          if (trending.length > 0) {
            get().setTrack(trending[0])
          }
          return
        }
        masterAudio.resume()
      } else {
        masterAudio.pause()
      }
      set({ isPlaying: nextPlaying })
    },

    setProgress: (ms) => {
      set({ progressMs: ms })
    },

    seekTo: (ms) => {
      masterAudio.seek(ms / 1000)
      set({ progressMs: ms })
    },

    setVolume: (percent) => {
      masterAudio.setVolume(percent)
      set({ volumePercent: percent })
    },

    toggleShuffle: () => set((s) => ({ shuffle: !s.shuffle })),

    cycleRepeat: () =>
      set((s) => ({
        repeat:
          s.repeat === 'off' ? 'context' : s.repeat === 'context' ? 'track' : 'off',
      })),

    addToQueue: (track) => {
      set((s) => ({ queue: [...s.queue, track] }))
    },

    playNextInQueue: (track) => {
      set((s) => ({ queue: [track, ...s.queue] }))
    },

    removeFromQueue: (index) => {
      set((s) => ({ queue: s.queue.filter((_, i) => i !== index) }))
    },

    clearQueue: () => {
      set({ queue: [] })
    },

    setQueue: (tracks) => {
      set({ queue: tracks })
    },

    skipNext: () => {
      const { shuffle, track: currentTrack, repeat, queue } = get()
      if (repeat === 'track' && currentTrack) {
        masterAudio.playTrack(currentTrack, 0)
        set({ progressMs: 0, isPlaying: true })
        return
      }

      // 1. Pop from Up Next Queue if available!
      if (queue.length > 0) {
        const [nextTrack, ...remaining] = queue
        masterAudio.playTrack(nextTrack, 0)
        set({
          track: nextTrack,
          queue: remaining,
          progressMs: 0,
          isPlaying: true,
        })
        window.dispatchEvent(new CustomEvent('syncspace:queue-consumed', { detail: nextTrack }))
        return
      }

      // 2. Otherwise auto-play next trending / discovery track
      const pool = getCachedTrendingTracks()
      if (pool.length === 0) return

      let nextTrack: Track | null = null
      if (shuffle) {
        nextTrack = pool[Math.floor(Math.random() * pool.length)]
      } else {
        nextTrack = getNextAutoplayTrack(currentTrack)
      }

      if (!nextTrack) return
      masterAudio.playTrack(nextTrack, 0)
      set({
        track: nextTrack,
        progressMs: 0,
        isPlaying: true,
      })
    },

    skipPrev: () => {
      const { progressMs, track: currentTrack } = get()
      if (progressMs > 3000 || !currentTrack) {
        masterAudio.seek(0)
        set({ progressMs: 0 })
        return
      }
      const pool = getCachedTrendingTracks()
      if (pool.length === 0) {
        masterAudio.seek(0)
        set({ progressMs: 0 })
        return
      }
      const idx = pool.findIndex((t) => t.id === currentTrack.id)
      const prevTrack = idx <= 0 ? pool[pool.length - 1] : pool[idx - 1]
      masterAudio.playTrack(prevTrack, 0)
      set({
        track: prevTrack,
        progressMs: 0,
        isPlaying: true,
      })
    },
  }
})
