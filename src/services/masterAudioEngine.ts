import type { Track } from '../types'
import { getEstimatedServerTime } from '../supabase/db'
import { getLocalAudioUrl } from './localAudioShare'
import { loadYouTubeIframeAPI } from './youtubeService'
import { liveAudioBroadcast } from './liveAudioBroadcast'
import { reportAutoError } from './telemetryService'

type AudioStateCallback = (isPlaying: boolean, currentMs: number, durationMs: number) => void
type DriftCallback = (driftMs: number | null) => void
type HostSyncCallback = (state: { track: Track; isPlaying: boolean; progressMs: number }) => void

// Tiny valid silent WAV data URI for synchronous mobile audio-context/element unlocking
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA'

type SourceMode = 'html5' | 'youtube' | 'livestream'

/**
 * Master Audio & Sync Engine Singleton
 * Unifies HTML5 full-length streams (Audius/Hindi/Local MP3 P2P),
 * synchronized YouTube IFrame playback, and WebRTC Live Laptop Audio Broadcasts.
 */
class MasterAudioEngine {
  private audio: HTMLAudioElement | null = null
  private currentTrack: Track | null = null
  private activeSourceMode: SourceMode = 'html5'
  private currentSrc = ''
  private isPlaying = false
  private isMuted = false
  private isUnlocked = false
  private volume = 85
  private callbacks: Set<AudioStateCallback> = new Set()
  private driftCallbacks: Set<DriftCallback> = new Set()
  private hostSyncCallbacks: Set<HostSyncCallback> = new Set()
  private timer: number | null = null

  // Adaptive offset & drift state (milliseconds)
  private syncOffsetMs = 0
  private lastMeasuredDriftMs: number | null = null
  private lastHardSeekPerfMs = 0
  private lastHostSyncKey = ''
  private mediaSessionInitialized = false
  private wakeLock: any = null
  private positionStateCounter = 0

  // YouTube IFrame Player state
  private ytPlayer: any = null
  private ytInitializing = false
  private ytReady = false
  private ytCurrentVideoId = ''
  private ytState = -1 // YT.PlayerState (-1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 cued)
  private ytPending: { videoId: string; startSeconds: number; shouldPlay: boolean } | null = null
  private liveStartPerfMs = 0

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const savedOffset = localStorage.getItem('syncspace_offset_ms')
        if (savedOffset) {
          const parsed = parseInt(savedOffset, 10)
          if (!isNaN(parsed)) this.syncOffsetMs = parsed
        }
      } catch {}

      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            if (this.isPlaying) {
              this.requestWakeLock()
              this.updateMediaSessionPositionState()
            }
          }
        })
      }

      this.createAudioElement()
      // Preload YouTube IFrame API early so guest tap-to-unlock is instant
      loadYouTubeIframeAPI().catch(() => {})
    }
  }

  private ensureAudioAttachedToDOM(el: HTMLAudioElement) {
    if (typeof document === 'undefined') return
    try {
      el.id = 'syncspace-master-audio'
      el.setAttribute('playsinline', 'true')
      el.setAttribute('webkit-playsinline', 'true')
      el.setAttribute('x-webkit-airplay', 'allow')
      ;(el as any).playsInline = true
      el.style.position = 'fixed'
      el.style.left = '-9999px'
      el.style.top = '-9999px'
      el.style.width = '1px'
      el.style.height = '1px'
      el.style.opacity = '0.001'
      el.style.pointerEvents = 'none'
      el.tabIndex = -1
      if (!document.getElementById('syncspace-master-audio')) {
        document.body.appendChild(el)
      }
    } catch {}
  }

  private createAudioElement() {
    if (this.audio) return
    const el = new Audio()
    el.preload = 'auto'
    el.crossOrigin = 'anonymous'
    this.ensureAudioAttachedToDOM(el)
    try {
      ;(el as any).preservesPitch = true
      ;(el as any).mozPreservesPitch = true
      ;(el as any).webkitPreservesPitch = true
    } catch {}

    el.addEventListener('ended', () => {
      if (this.activeSourceMode !== 'html5') return
      this.isPlaying = false
      this.releaseWakeLock()
      this.resetPlaybackRate()
      const dur = this.getDurationMs()
      this.notify(false, dur, dur)
      this.emitHostSync(false, dur)
      window.dispatchEvent(new CustomEvent('syncspace:song-ended'))
    })

    el.addEventListener('playing', () => {
      if (this.activeSourceMode !== 'html5') return
      this.isPlaying = true
      this.requestWakeLock()
      this.updateMediaSession(this.currentTrack, true)
      this.notify(true, this.getCurrentTimeMs(), this.getDurationMs())
    })

    el.addEventListener('pause', () => {
      if (this.activeSourceMode !== 'html5') return
      if (!el.ended) {
        this.isPlaying = false
        this.releaseWakeLock()
        this.updateMediaSession(this.currentTrack, false)
        this.notify(false, this.getCurrentTimeMs(), this.getDurationMs())
      }
    })

    el.addEventListener('error', () => {
      console.warn('Audio element stream notice for track:', this.currentTrack?.name)
      if (this.currentTrack && this.currentSrc && !this.currentSrc.startsWith('data:')) {
        reportAutoError(
          'audio_stream_error',
          `Failed loading audio stream for "${this.currentTrack.name}" (${this.currentTrack.source || 'unknown'})`
        )
      }
    })

    this.audio = el
    this.startTimer()
    this.initMediaSessionHandlers()
  }

  public async initPlayer(): Promise<void> {
    if (typeof window !== 'undefined') {
      if (!this.audio) {
        this.createAudioElement()
      } else {
        this.ensureAudioAttachedToDOM(this.audio)
        this.initMediaSessionHandlers()
      }
      loadYouTubeIframeAPI().catch(() => {})
    }
  }

  // ─── YouTube IFrame Management ────────────────────────────────────────────

  private ensureYouTubePlayer(initialVideoId?: string, startSeconds = 0, autoPlay = false) {
    if (typeof window === 'undefined' || typeof document === 'undefined') return
    if (this.ytPlayer || this.ytInitializing) return

    const targetEl = document.getElementById('syncspace-yt-iframe-target')
    if (!targetEl) return

    this.ytInitializing = true
    loadYouTubeIframeAPI()
      .then((YT) => {
        if (this.ytPlayer) {
          this.ytInitializing = false
          return
        }
        const videoToLoad = this.ytPending?.videoId || initialVideoId || ''
        this.ytPlayer = new YT.Player('syncspace-yt-iframe-target', {
          width: '100%',
          height: '100%',
          videoId: videoToLoad || undefined,
          playerVars: {
            autoplay: autoPlay ? 1 : 0,
            controls: 1,
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
            enablejsapi: 1,
            origin: window.location.origin,
            start: Math.max(0, Math.floor(startSeconds)),
          },
          events: {
            onReady: () => {
              this.ytReady = true
              this.ytInitializing = false
              try {
                if (this.isMuted) this.ytPlayer.mute()
                else {
                  this.ytPlayer.unMute()
                  this.ytPlayer.setVolume(this.volume)
                }
              } catch {}

              if (this.ytPending) {
                const pending = this.ytPending
                this.ytPending = null
                this.applyYouTubeLoad(pending.videoId, pending.startSeconds, pending.shouldPlay)
              }
            },
            onStateChange: (event: any) => {
              const state = event?.data
              this.ytState = state
              if (this.activeSourceMode !== 'youtube') return

              if (state === 1) {
                // PLAYING
                this.isPlaying = true
                this.requestWakeLock()
                try {
                  const durSec = this.ytPlayer?.getDuration?.()
                  if (durSec && isFinite(durSec) && durSec > 0 && this.currentTrack) {
                    this.currentTrack = {
                      ...this.currentTrack,
                      durationMs: Math.floor(durSec * 1000),
                    }
                  }
                } catch {}
                const posMs = this.getCurrentTimeMs()
                this.updateMediaSession(this.currentTrack, true)
                this.notify(true, posMs, this.getDurationMs())
                this.emitHostSync(true, posMs)
              } else if (state === 2) {
                // PAUSED
                this.isPlaying = false
                this.releaseWakeLock()
                const posMs = this.getCurrentTimeMs()
                this.updateMediaSession(this.currentTrack, false)
                this.notify(false, posMs, this.getDurationMs())
                this.emitHostSync(false, posMs)
              } else if (state === 0) {
                // ENDED
                this.isPlaying = false
                this.releaseWakeLock()
                const dur = this.getDurationMs()
                this.notify(false, dur, dur)
                this.emitHostSync(false, dur)
                window.dispatchEvent(new CustomEvent('syncspace:song-ended'))
              }
            },
            onError: (err: any) => {
              console.warn('YouTube IFrame player notice:', err?.data)
              reportAutoError(
                'youtube_player_error',
                `YouTube player error code ${err?.data ?? 'unknown'} on video ${this.ytCurrentVideoId || 'unknown'}`
              )
            },
          },
        })
      })
      .catch(() => {
        this.ytInitializing = false
      })
  }

  private applyYouTubeLoad(videoId: string, startSeconds: number, shouldPlay: boolean) {
    if (!this.ytReady || !this.ytPlayer) {
      this.ytPending = { videoId, startSeconds, shouldPlay }
      this.ensureYouTubePlayer(videoId, startSeconds, shouldPlay)
      return
    }

    this.ytCurrentVideoId = videoId
    try {
      this.ytPlayer.setPlaybackRate?.(1)
      if (this.isMuted) this.ytPlayer.mute?.()
      else {
        this.ytPlayer.unMute?.()
        this.ytPlayer.setVolume?.(this.volume)
      }

      if (shouldPlay) {
        this.ytPlayer.loadVideoById({
          videoId,
          startSeconds: Math.max(0, startSeconds),
        })
      } else {
        this.ytPlayer.cueVideoById({
          videoId,
          startSeconds: Math.max(0, startSeconds),
        })
      }
    } catch (err) {
      console.warn('YouTube load error:', err)
    }
  }

  private stopYouTube() {
    this.ytPending = null
    this.ytCurrentVideoId = ''
    this.ytState = -1
    if (this.ytPlayer && this.ytReady) {
      try {
        this.ytPlayer.stopVideo?.()
      } catch {}
    }
  }

  private pauseHtml5() {
    if (this.audio && !this.audio.paused) {
      try {
        this.audio.pause()
      } catch {}
    }
  }

  // ─── Getters & Settings ───────────────────────────────────────────────────

  public getIsReady(): boolean {
    return Boolean(this.audio)
  }

  public getActiveSourceMode(): SourceMode {
    return this.activeSourceMode
  }

  public getSyncOffsetMs(): number {
    return this.syncOffsetMs
  }

  public getLastDriftMs(): number | null {
    return this.lastMeasuredDriftMs
  }

  public setSyncOffsetMs(offset: number) {
    this.syncOffsetMs = Math.max(-1500, Math.min(1500, offset))
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('syncspace_offset_ms', this.syncOffsetMs.toString())
      } catch {}
    }
  }

  private startTimer() {
    if (this.timer) clearInterval(this.timer)
    this.timer = window.setInterval(() => {
      if (!this.currentTrack || !this.isPlaying) return
      const currentMs = this.getCurrentTimeMs()
      const durMs = this.getDurationMs()
      this.notify(true, currentMs, durMs)

      this.positionStateCounter++
      if (this.positionStateCounter % 5 === 0) {
        this.updateMediaSessionPositionState()
      }
    }, 200)
  }

  private resetPlaybackRate() {
    if (this.audio && this.audio.playbackRate !== 1) {
      this.audio.playbackRate = 1
    }
    if (this.ytPlayer && this.ytReady) {
      try {
        if (this.ytPlayer.getPlaybackRate?.() !== 1) {
          this.ytPlayer.setPlaybackRate?.(1)
        }
      } catch {}
    }
  }

  private async requestWakeLock() {
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return
    try {
      if (!this.wakeLock) {
        this.wakeLock = await (navigator as any).wakeLock.request('screen')
        this.wakeLock.addEventListener('release', () => {
          this.wakeLock = null
        })
      }
    } catch {}
  }

  private releaseWakeLock() {
    if (this.wakeLock) {
      try {
        this.wakeLock.release().catch(() => {})
      } catch {}
      this.wakeLock = null
    }
  }

  public initMediaSessionHandlers() {
    if (this.mediaSessionInitialized || typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
      return
    }
    this.mediaSessionInitialized = true

    const handlers: Record<string, (details: any) => void> = {
      play: () => {
        this.resume()
        window.dispatchEvent(new CustomEvent('syncspace:media-play'))
      },
      pause: () => {
        this.pause()
        window.dispatchEvent(new CustomEvent('syncspace:media-pause'))
      },
      stop: () => {
        this.pause()
        window.dispatchEvent(new CustomEvent('syncspace:media-pause'))
      },
      previoustrack: () => {
        window.dispatchEvent(new CustomEvent('syncspace:media-prev'))
      },
      nexttrack: () => {
        window.dispatchEvent(new CustomEvent('syncspace:media-next'))
      },
      seekto: (details: any) => {
        if (details && typeof details.seekTime === 'number') {
          this.seek(details.seekTime)
          window.dispatchEvent(new CustomEvent('syncspace:media-seek', { detail: details.seekTime }))
        }
      },
      seekbackward: (details: any) => {
        const offset = details?.seekOffset || 10
        const target = Math.max(0, this.getCurrentTimeMs() / 1000 - offset)
        this.seek(target)
        window.dispatchEvent(new CustomEvent('syncspace:media-seek', { detail: target }))
      },
      seekforward: (details: any) => {
        const offset = details?.seekOffset || 10
        const dur = this.getDurationMs() / 1000
        const target = Math.min(dur, this.getCurrentTimeMs() / 1000 + offset)
        this.seek(target)
        window.dispatchEvent(new CustomEvent('syncspace:media-seek', { detail: target }))
      },
    }

    for (const [action, handler] of Object.entries(handlers)) {
      try {
        navigator.mediaSession.setActionHandler(action as MediaSessionAction, handler)
      } catch {}
    }
  }

  private updateMediaSessionPositionState() {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
    if (!('setPositionState' in navigator.mediaSession)) return
    if (this.activeSourceMode === 'livestream') return
    try {
      const dur = this.getDurationMs() / 1000
      const pos = this.getCurrentTimeMs() / 1000
      if (dur > 0 && pos >= 0 && pos <= dur) {
        navigator.mediaSession.setPositionState({
          duration: Math.max(1, dur),
          playbackRate:
            this.activeSourceMode === 'html5' && this.audio
              ? this.audio.playbackRate || 1.0
              : 1.0,
          position: Math.min(dur, Math.max(0, pos)),
        })
      }
    } catch {}
  }

  private resolveAudioSrc(track: Track): string | null {
    if (track.isLocalFile) {
      return getLocalAudioUrl(track.id) || track.audioUrl || null
    }
    return track.audioUrl || track.previewUrl || null
  }

  private getDurationMs(): number {
    if (this.activeSourceMode === 'livestream') return 0
    if (this.activeSourceMode === 'youtube' && this.ytPlayer && this.ytReady) {
      try {
        const d = this.ytPlayer.getDuration?.()
        if (d && isFinite(d) && d > 0) {
          return Math.floor(d * 1000)
        }
      } catch {}
    }
    if (this.audio && isFinite(this.audio.duration) && this.audio.duration > 0) {
      return Math.floor(this.audio.duration * 1000)
    }
    return this.currentTrack?.durationMs || 180000
  }

  public getCurrentTimeMs(): number {
    if (!this.currentTrack) return 0
    if (this.activeSourceMode === 'livestream') {
      return this.isPlaying ? Math.max(0, Math.floor(performance.now() - this.liveStartPerfMs)) : 0
    }
    if (this.activeSourceMode === 'youtube') {
      if (this.ytPlayer && this.ytReady) {
        try {
          const t = this.ytPlayer.getCurrentTime?.()
          if (typeof t === 'number' && isFinite(t)) {
            return Math.max(0, Math.floor(t * 1000))
          }
        } catch {}
      }
      return 0
    }
    if (!this.audio) return 0
    const t = this.audio.currentTime || 0
    return Math.max(0, Math.floor(t * 1000))
  }

  public subscribe(cb: AudioStateCallback): () => void {
    this.callbacks.add(cb)
    return () => this.callbacks.delete(cb)
  }

  public subscribeDrift(cb: DriftCallback): () => void {
    this.driftCallbacks.add(cb)
    return () => this.driftCallbacks.delete(cb)
  }

  public subscribeHostSync(cb: HostSyncCallback): () => void {
    this.hostSyncCallbacks.add(cb)
    return () => this.hostSyncCallbacks.delete(cb)
  }

  private setDriftMs(driftMs: number | null) {
    this.lastMeasuredDriftMs = driftMs !== null ? Math.round(driftMs) : null
    this.driftCallbacks.forEach((cb) => cb(this.lastMeasuredDriftMs))
  }

  private notify(isPlaying: boolean, currentMs: number, durationMs: number) {
    this.callbacks.forEach((cb) => cb(isPlaying, currentMs, durationMs))
  }

  private emitHostSync(playing: boolean, posMs: number) {
    if (!this.currentTrack) return
    const key = `${this.currentTrack.id}:${playing}:${Math.round(posMs / 250)}`
    if (key === this.lastHostSyncKey) return
    this.lastHostSyncKey = key
    this.hostSyncCallbacks.forEach((cb) =>
      cb({
        track: this.currentTrack!,
        isPlaying: playing,
        progressMs: posMs,
      })
    )
  }

  private updateMediaSession(track: Track | null, playing: boolean) {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !track) return
    this.initMediaSessionHandlers()
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.name,
        artist: track.artist,
        album: track.album || 'SyncSpace',
        artwork: track.artworkUrl
          ? [{ src: track.artworkUrl, sizes: '512x512', type: 'image/jpeg' }]
          : [],
      })
      navigator.mediaSession.playbackState = playing ? 'playing' : 'paused'
      this.updateMediaSessionPositionState()
    } catch {}
  }

  /**
   * Synchronously primes audio & YouTube/WebRTC receivers inside a user touch gesture
   * so iOS Safari and Android Chrome allow continuous synced playback.
   */
  public unlockAudioSync(
    track?: Track | null,
    hostPlaying = true,
    hostPositionMs = 0,
    updatedAt = Date.now()
  ) {
    if (!this.audio) this.createAudioElement()
    const el = this.audio!
    this.isUnlocked = true
    this.isMuted = false
    el.muted = false
    el.volume = this.volume / 100

    // Unlock WebRTC Live Stream receiver synchronously if active
    liveAudioBroadcast.setGuestMuted(false)
    liveAudioBroadcast.setGuestVolume(this.volume)
    liveAudioBroadcast.unlockGuestAudio()

    try {
      if (track?.source === 'livestream' || track?.isLiveStream) {
        this.activeSourceMode = 'livestream'
        this.currentTrack = track
        this.isPlaying = hostPlaying
        this.pauseHtml5()
        this.stopYouTube()
        this.updateMediaSession(track, hostPlaying)
        return
      }

      if (track?.source === 'youtube' && track.youtubeId) {
        this.activeSourceMode = 'youtube'
        this.currentTrack = track
        this.pauseHtml5()
        const elapsed = hostPlaying ? Math.max(0, getEstimatedServerTime() - updatedAt) : 0
        const targetSec = Math.max(0, (hostPositionMs + elapsed + this.syncOffsetMs) / 1000)

        if (this.ytPlayer && this.ytReady) {
          try {
            this.ytPlayer.unMute?.()
            this.ytPlayer.setVolume?.(this.volume)
            if (this.ytCurrentVideoId !== track.youtubeId) {
              this.applyYouTubeLoad(track.youtubeId, targetSec, hostPlaying)
            } else {
              this.ytPlayer.seekTo?.(targetSec, true)
              if (hostPlaying) this.ytPlayer.playVideo?.()
            }
          } catch {}
        } else {
          this.applyYouTubeLoad(track.youtubeId, targetSec, hostPlaying)
        }
        this.isPlaying = hostPlaying
        this.updateMediaSession(track, hostPlaying)
        return
      }

      if (track) {
        this.stopYouTube()
        this.activeSourceMode = 'html5'
        const src = this.resolveAudioSrc(track)
        if (src) {
          this.currentTrack = track
          if (this.currentSrc !== src) {
            this.currentSrc = src
            el.src = src
          }
          const elapsed = hostPlaying ? Math.max(0, getEstimatedServerTime() - updatedAt) : 0
          const targetSec = Math.max(0, (hostPositionMs + elapsed + this.syncOffsetMs) / 1000)
          el.currentTime = targetSec
          if (hostPlaying) {
            el.play().catch(() => {})
            this.isPlaying = true
          }
          this.updateMediaSession(track, hostPlaying)
          return
        }
      }

      // No track ready yet: prime element synchronously with silent audio
      if (!this.currentSrc) {
        el.src = SILENT_WAV_DATA_URI
        el.play().catch(() => {})
      } else if (hostPlaying && this.activeSourceMode === 'html5') {
        el.play().catch(() => {})
      }
    } catch {}
  }

  public async playTrack(track: Track, startSeconds = 0) {
    if (track.source !== 'livestream' && !track.isLiveStream && liveAudioBroadcast.isHostBroadcasting()) {
      liveAudioBroadcast.stopHostBroadcast(false).catch(() => {})
    }

    if (track.source === 'livestream' || track.isLiveStream) {
      this.pauseHtml5()
      this.stopYouTube()
      this.activeSourceMode = 'livestream'
      this.currentTrack = track
      this.isPlaying = true
      this.liveStartPerfMs = performance.now()
      this.requestWakeLock()
      this.updateMediaSession(track, true)
      this.notify(true, 0, 0)
      this.emitHostSync(true, 0)
      return
    }

    if (track.source === 'youtube' && track.youtubeId) {
      this.pauseHtml5()
      this.activeSourceMode = 'youtube'
      this.currentTrack = track
      this.isPlaying = true
      this.requestWakeLock()
      this.applyYouTubeLoad(track.youtubeId, startSeconds, true)
      const posMs = Math.max(0, Math.floor(startSeconds * 1000))
      this.updateMediaSession(track, true)
      this.notify(true, posMs, this.getDurationMs())
      this.emitHostSync(true, posMs)
      return
    }

    // Standard HTML5 Audio Track
    this.stopYouTube()
    this.activeSourceMode = 'html5'
    if (!this.audio) this.createAudioElement()
    const el = this.audio!

    const src = this.resolveAudioSrc(track)
    if (!src) {
      console.warn('No audio source resolved yet for track:', track.name)
      return
    }

    this.currentTrack = track
    this.isPlaying = true
    this.requestWakeLock()
    this.resetPlaybackRate()

    if (this.currentSrc !== src) {
      this.currentSrc = src
      el.src = src
    }

    el.volume = this.isMuted ? 0 : this.volume / 100
    el.currentTime = Math.max(0, startSeconds)

    try {
      await el.play()
    } catch (err) {
      console.warn('Audio play interrupted or waiting for user gesture:', err)
    }

    const posMs = Math.max(0, Math.floor(startSeconds * 1000))
    this.updateMediaSession(track, true)
    this.notify(true, posMs, this.getDurationMs())
    this.emitHostSync(true, posMs)
  }

  public async pause() {
    this.isPlaying = false
    this.releaseWakeLock()
    this.resetPlaybackRate()

    if (this.activeSourceMode === 'youtube' && this.ytPlayer && this.ytReady) {
      try {
        this.ytPlayer.pauseVideo?.()
      } catch {}
    } else if (this.activeSourceMode === 'livestream') {
      liveAudioBroadcast.setGuestMuted(true)
    } else if (this.audio) {
      try {
        this.audio.pause()
      } catch {}
    }

    const posMs = this.getCurrentTimeMs()
    this.updateMediaSession(this.currentTrack, false)
    this.notify(false, posMs, this.getDurationMs())
    this.emitHostSync(false, posMs)
  }

  public async resume() {
    this.isPlaying = true
    this.requestWakeLock()
    this.resetPlaybackRate()

    if (this.activeSourceMode === 'youtube' && this.ytPlayer && this.ytReady) {
      try {
        this.ytPlayer.playVideo?.()
      } catch {}
    } else if (this.activeSourceMode === 'livestream') {
      liveAudioBroadcast.setGuestMuted(this.isMuted)
      liveAudioBroadcast.unlockGuestAudio()
    } else if (this.audio) {
      try {
        await this.audio.play()
      } catch {}
    }

    const posMs = this.getCurrentTimeMs()
    this.updateMediaSession(this.currentTrack, true)
    this.notify(true, posMs, this.getDurationMs())
    this.emitHostSync(true, posMs)
  }

  public async seek(seconds: number) {
    if (this.activeSourceMode === 'livestream') return
    const clampedSec = Math.max(0, seconds)

    if (this.activeSourceMode === 'youtube' && this.ytPlayer && this.ytReady) {
      try {
        this.ytPlayer.seekTo?.(clampedSec, true)
      } catch {}
    } else if (this.audio) {
      try {
        this.audio.currentTime = clampedSec
      } catch {}
    }

    const posMs = Math.floor(clampedSec * 1000)
    this.updateMediaSessionPositionState()
    this.notify(this.isPlaying, posMs, this.getDurationMs())
    this.emitHostSync(this.isPlaying, posMs)
  }

  public async setVolume(percent: number) {
    this.volume = Math.max(0, Math.min(100, percent))
    if (this.audio && !this.isMuted) {
      this.audio.volume = this.volume / 100
    }
    if (this.ytPlayer && this.ytReady && !this.isMuted) {
      try {
        this.ytPlayer.setVolume?.(this.volume)
      } catch {}
    }
    liveAudioBroadcast.setGuestVolume(this.volume)
  }

  public toggleMute(): boolean {
    this.isMuted = !this.isMuted
    if (this.audio) {
      this.audio.muted = this.isMuted
      this.audio.volume = this.isMuted ? 0 : this.volume / 100
    }
    if (this.ytPlayer && this.ytReady) {
      try {
        if (this.isMuted) this.ytPlayer.mute?.()
        else {
          this.ytPlayer.unMute?.()
          this.ytPlayer.setVolume?.(this.volume)
        }
      } catch {}
    }
    liveAudioBroadcast.setGuestMuted(this.isMuted)
    return this.isMuted
  }

  /**
   * Synchronizes playback with the Host across HTML5 Audio, YouTube IFrame,
   * and WebRTC Live Audio streams.
   */
  public async syncWithHost(
    track: Track | null,
    hostPlaying: boolean,
    hostPositionMs: number,
    updatedAt: number
  ) {
    if (!track) return

    // 1. Live WebRTC Broadcast mode
    if (track.source === 'livestream' || track.isLiveStream) {
      this.pauseHtml5()
      this.stopYouTube()
      this.activeSourceMode = 'livestream'
      this.currentTrack = track
      this.isPlaying = hostPlaying
      this.setDriftMs(0)
      if (this.isUnlocked) {
        liveAudioBroadcast.setGuestMuted(this.isMuted)
        liveAudioBroadcast.setGuestVolume(this.volume)
        liveAudioBroadcast.unlockGuestAudio()
      }
      return
    }

    const currentServerTime = getEstimatedServerTime()
    const elapsedSinceUpdate = hostPlaying ? Math.max(0, currentServerTime - updatedAt) : 0
    const targetMs = hostPositionMs + elapsedSinceUpdate + this.syncOffsetMs
    const targetSec = Math.max(0, targetMs / 1000)

    // 2. YouTube IFrame Sync mode
    if (track.source === 'youtube' && track.youtubeId) {
      this.pauseHtml5()
      this.activeSourceMode = 'youtube'

      const isNewYtTrack = !this.currentTrack || this.currentTrack.id !== track.id || this.ytCurrentVideoId !== track.youtubeId
      this.currentTrack = track

      if (isNewYtTrack) {
        this.lastHardSeekPerfMs = performance.now()
        this.isPlaying = hostPlaying
        this.applyYouTubeLoad(track.youtubeId, targetSec, hostPlaying && this.isUnlocked)
        return
      }

      if (!this.ytPlayer || !this.ytReady) return

      // Wait while YouTube player is buffering
      if (this.ytState === 3) return

      if (hostPlaying && this.isUnlocked && this.ytState !== 1) {
        if (Math.abs(this.getCurrentTimeMs() - targetMs) > 350) {
          this.ytPlayer.seekTo?.(targetSec, true)
        }
        this.ytPlayer.playVideo?.()
        this.isPlaying = true
        return
      } else if (!hostPlaying && this.ytState === 1) {
        this.ytPlayer.pauseVideo?.()
        this.ytPlayer.seekTo?.(targetSec, true)
        this.isPlaying = false
        return
      }

      if (hostPlaying && this.ytState === 1) {
        const currentMs = this.getCurrentTimeMs()
        const driftMs = currentMs - targetMs
        this.setDriftMs(driftMs)

        const sinceHardSeek = performance.now() - this.lastHardSeekPerfMs
        if (Math.abs(driftMs) > 1200 && sinceHardSeek > 4000) {
          this.lastHardSeekPerfMs = performance.now()
          this.resetPlaybackRate()
          this.ytPlayer.seekTo?.(targetSec, true)
        } else if (driftMs < -250) {
          this.ytPlayer.setPlaybackRate?.(1.05)
        } else if (driftMs > 250) {
          this.ytPlayer.setPlaybackRate?.(0.95)
        } else {
          this.resetPlaybackRate()
        }
      }
      return
    }

    // 3. HTML5 Audio Stream / Local P2P MP3 mode
    if (!this.audio) return
    this.stopYouTube()
    this.activeSourceMode = 'html5'

    const src = this.resolveAudioSrc(track)
    if (!src) return

    const isNewTrack = !this.currentTrack || this.currentTrack.id !== track.id || this.currentSrc !== src

    if (isNewTrack) {
      this.lastHardSeekPerfMs = performance.now()
      await this.playTrack(track, targetSec)
      if (!hostPlaying) {
        await this.pause()
      }
      return
    }

    // Play / Pause state alignment
    if (hostPlaying && (!this.isPlaying || this.audio.paused)) {
      if (Math.abs(this.getCurrentTimeMs() - targetMs) > 200) {
        this.audio.currentTime = targetSec
      }
      await this.resume()
      return
    } else if (!hostPlaying && (this.isPlaying || !this.audio.paused)) {
      await this.pause()
      this.audio.currentTime = targetSec
      return
    }

    // Continuous Phase-Lock via smooth playbackRate nudging (ZERO mobile audio cuts!)
    if (hostPlaying && this.isPlaying) {
      if (this.audio.readyState < 2) return

      const currentMs = this.getCurrentTimeMs()
      const driftMs = currentMs - targetMs
      this.setDriftMs(driftMs)

      const sinceHardSeek = performance.now() - this.lastHardSeekPerfMs

      if (Math.abs(driftMs) > 600 && sinceHardSeek > 3000) {
        this.lastHardSeekPerfMs = performance.now()
        this.resetPlaybackRate()
        this.audio.currentTime = targetSec
      } else if (driftMs < -150) {
        this.audio.playbackRate = 1.04
      } else if (driftMs < -35) {
        this.audio.playbackRate = 1.015
      } else if (driftMs > 150) {
        this.audio.playbackRate = 0.96
      } else if (driftMs > 35) {
        this.audio.playbackRate = 0.985
      } else {
        this.resetPlaybackRate()
      }
    }
  }

  public async resyncNow(
    track: Track | null,
    hostPlaying: boolean,
    hostPositionMs: number,
    updatedAt: number
  ) {
    if (!track) return

    if (track.source === 'livestream' || track.isLiveStream) {
      liveAudioBroadcast.setGuestMuted(this.isMuted)
      liveAudioBroadcast.setGuestVolume(this.volume)
      liveAudioBroadcast.unlockGuestAudio()
      this.setDriftMs(0)
      return
    }

    const currentServerTime = getEstimatedServerTime()
    const elapsedSinceUpdate = hostPlaying ? Math.max(0, currentServerTime - updatedAt) : 0
    const targetSec = Math.max(0, (hostPositionMs + elapsedSinceUpdate + this.syncOffsetMs) / 1000)

    this.lastHardSeekPerfMs = performance.now()
    this.resetPlaybackRate()

    if (track.source === 'youtube' && track.youtubeId) {
      if (this.ytCurrentVideoId !== track.youtubeId || !this.ytReady || !this.ytPlayer) {
        this.applyYouTubeLoad(track.youtubeId, targetSec, hostPlaying)
      } else {
        this.ytPlayer.seekTo?.(targetSec, true)
        if (hostPlaying && this.ytState !== 1) {
          this.ytPlayer.playVideo?.()
        }
      }
      this.setDriftMs(0)
      return
    }

    if (!this.audio) return
    const src = this.resolveAudioSrc(track)
    if (!src) return

    if (!this.currentTrack || this.currentTrack.id !== track.id || this.currentSrc !== src) {
      await this.playTrack(track, targetSec)
    } else {
      this.audio.currentTime = targetSec
      if (hostPlaying && this.audio.paused) {
        await this.resume()
      }
    }
    this.setDriftMs(0)
  }

  public getIsUnlocked(): boolean {
    return this.isUnlocked
  }
}

export const masterAudio = new MasterAudioEngine()
