import { supabase } from '../supabase/config'
import { getCurrentUid } from '../supabase/auth'
import type { Track } from '../types'

const ICE_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
}

const DEFAULT_LIVE_ARTWORK =
  'https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?w=600&q=80'

export type LiveBroadcastStatus =
  | 'idle'
  | 'broadcasting'
  | 'connecting'
  | 'receiving'
  | 'error'

export function isLiveAudioCaptureSupported(): boolean {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices) return false
  if (typeof navigator.mediaDevices.getDisplayMedia !== 'function') return false
  // Mobile touch OS browsers generally do not expose tab/system audio capture
  const ua = navigator.userAgent || ''
  const isMobile = /Android|iPhone|iPad|iPod/i.test(ua)
  return !isMobile
}

/**
 * Optimizes Opus SDP parameters for stereo music streaming (128kbps stereo).
 */
function enhanceOpusMusicSdp(sdp: string): string {
  try {
    return sdp.replace(
      /(a=fmtp:111[^\r\n]*)/g,
      '$1;stereo=1;sprop-stereo=1;maxaveragebitrate=128000;cbr=1'
    )
  } catch {
    return sdp
  }
}

class LiveAudioBroadcastManager {
  // ── Host State ──
  private hostRawStream: MediaStream | null = null
  private hostAudioStream: MediaStream | null = null
  private hostChannel: ReturnType<typeof supabase.channel> | null = null
  private hostPeers = new Map<string, RTCPeerConnection>()
  private hostPendingCandidates = new Map<string, RTCIceCandidateInit[]>()
  private hostAudioCtx: AudioContext | null = null
  private hostLevelTimer: number | null = null
  private hostStoppedCallbacks = new Set<() => void>()
  private hostLevelCallbacks = new Set<(level: number) => void>()

  // ── Guest Receiver State ──
  private guestSessionId: string | null = null
  private guestUid: string | null = null
  private guestChannel: ReturnType<typeof supabase.channel> | null = null
  private guestPc: RTCPeerConnection | null = null
  private guestAudioEl: HTMLAudioElement | null = null
  private guestPendingCandidates: RTCIceCandidateInit[] = []
  private guestRetryTimer: number | null = null
  private guestUnlocked = false
  private guestMuted = false
  private guestVolume = 85

  // ── Shared Status Subscriptions ──
  private status: LiveBroadcastStatus = 'idle'
  private statusCallbacks = new Set<(s: LiveBroadcastStatus) => void>()

  private setStatus(next: LiveBroadcastStatus) {
    this.status = next
    this.statusCallbacks.forEach((cb) => cb(next))
  }

  public getStatus(): LiveBroadcastStatus {
    return this.status
  }

  public isHostBroadcasting(): boolean {
    return Boolean(this.hostRawStream && this.status === 'broadcasting')
  }

  public subscribeStatus(cb: (s: LiveBroadcastStatus) => void): () => void {
    this.statusCallbacks.add(cb)
    cb(this.status)
    return () => this.statusCallbacks.delete(cb)
  }

  public subscribeHostLevel(cb: (level: number) => void): () => void {
    this.hostLevelCallbacks.add(cb)
    return () => this.hostLevelCallbacks.delete(cb)
  }

  public subscribeHostStopped(cb: () => void): () => void {
    this.hostStoppedCallbacks.add(cb)
    return () => this.hostStoppedCallbacks.delete(cb)
  }

  // ─── HOST SIDE ────────────────────────────────────────────────────────────

  public async startHostBroadcast(
    sessionId: string,
    customTitle?: string
  ): Promise<Track> {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      throw new Error(
        'Live tab/system audio capture is not supported in this browser. Paste a YouTube link instead!'
      )
    }

    // Stop any previous broadcast cleanly
    await this.stopHostBroadcast(false)

    let rawStream: MediaStream
    try {
      rawStream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          width: { ideal: 320 },
          height: { ideal: 180 },
          frameRate: { ideal: 5, max: 10 },
        },
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        } as MediaTrackConstraints,
      })
    } catch (err: any) {
      if (err?.name === 'NotAllowedError') {
        throw new Error('Screen/tab audio capture was cancelled.')
      }
      throw new Error(err?.message || 'Could not capture device/tab audio.')
    }

    const audioTracks = rawStream.getAudioTracks()
    if (audioTracks.length === 0) {
      rawStream.getTracks().forEach((t) => {
        try {
          t.stop()
        } catch {}
      })
      throw new Error(
        'No audio track detected! Please select your YouTube tab (or Entire Screen) and check "Also share tab audio" / "Share system audio".'
      )
    }

    const audioTrack = audioTracks[0]
    const videoTrack = rawStream.getVideoTracks()[0]
    const audioOnlyStream = new MediaStream([audioTrack])

    this.hostRawStream = rawStream
    this.hostAudioStream = audioOnlyStream

    // Auto-detect tab title from track label when available
    const rawLabel = (videoTrack?.label || audioTrack.label || '').trim()
    let cleanedLabel = 'Live YouTube / Laptop Audio'
    if (rawLabel && !rawLabel.toLowerCase().startsWith('screen:') && !rawLabel.toLowerCase().includes('monitor')) {
      cleanedLabel = rawLabel.replace(/^tab:/i, '').trim()
    }

    const trackTitle = (customTitle || '').trim() || cleanedLabel

    // Audio level meter (never routes to speakers to prevent host echo)
    this.startAudioLevelMonitor(audioOnlyStream)

    // Listen for browser's native "Stop sharing" button
    audioTrack.onended = () => {
      this.stopHostBroadcast(true).catch(() => {})
    }
    if (videoTrack) {
      videoTrack.onended = () => {
        this.stopHostBroadcast(true).catch(() => {})
      }
    }

    // Setup Supabase Realtime WebRTC signaling channel
    const hostUid = getCurrentUid()
    const channel = supabase.channel(`live_audio:${sessionId}`)
    this.hostChannel = channel

    const createPeerForGuest = async (guestUid: string) => {
      const existing = this.hostPeers.get(guestUid)
      if (existing) {
        try {
          existing.close()
        } catch {}
        this.hostPeers.delete(guestUid)
      }

      if (!this.hostAudioStream) return
      const currentAudioTrack = this.hostAudioStream.getAudioTracks()[0]
      if (!currentAudioTrack || currentAudioTrack.readyState !== 'live') return

      const pc = new RTCPeerConnection(ICE_CONFIG)
      this.hostPeers.set(guestUid, pc)
      this.hostPendingCandidates.set(guestUid, [])

      pc.addTrack(currentAudioTrack, this.hostAudioStream)

      pc.onicecandidate = (ev) => {
        if (ev.candidate && this.hostChannel) {
          this.hostChannel
            .send({
              type: 'broadcast',
              event: 'live_ice',
              payload: {
                fromUid: hostUid,
                targetUid: guestUid,
                candidate: ev.candidate.toJSON(),
              },
            })
            .catch(() => {})
        }
      }

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          try {
            pc.close()
          } catch {}
          if (this.hostPeers.get(guestUid) === pc) {
            this.hostPeers.delete(guestUid)
          }
        }
      }

      try {
        const offer = await pc.createOffer({ offerToReceiveAudio: false })
        const enhancedSdp = enhanceOpusMusicSdp(offer.sdp || '')
        await pc.setLocalDescription({ type: offer.type, sdp: enhancedSdp })
        await channel.send({
          type: 'broadcast',
          event: 'live_offer',
          payload: {
            hostUid,
            targetUid: guestUid,
            sdp: { type: offer.type, sdp: enhancedSdp },
          },
        })
      } catch (err) {
        console.warn('Host WebRTC live offer error:', err)
      }
    }

    channel
      .on('broadcast', { event: 'live_guest_ready' }, ({ payload }) => {
        if (!payload?.guestUid) return
        createPeerForGuest(payload.guestUid).catch(() => {})
      })
      .on('broadcast', { event: 'live_answer' }, async ({ payload }) => {
        if (!payload?.guestUid || !payload?.sdp) return
        const pc = this.hostPeers.get(payload.guestUid)
        if (!pc) return
        try {
          if (!pc.currentRemoteDescription) {
            await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp))
            const pending = this.hostPendingCandidates.get(payload.guestUid) || []
            for (const c of pending) {
              await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {})
            }
            this.hostPendingCandidates.delete(payload.guestUid)
          }
        } catch (err) {
          console.warn('Host setRemoteDescription error:', err)
        }
      })
      .on('broadcast', { event: 'live_ice' }, async ({ payload }) => {
        if (!payload?.fromUid || payload.targetUid !== hostUid || !payload.candidate) return
        const pc = this.hostPeers.get(payload.fromUid)
        if (!pc) return
        if (pc.remoteDescription) {
          await pc.addIceCandidate(new RTCIceCandidate(payload.candidate)).catch(() => {})
        } else {
          const queue = this.hostPendingCandidates.get(payload.fromUid) || []
          queue.push(payload.candidate)
          this.hostPendingCandidates.set(payload.fromUid, queue)
        }
      })
      .on('broadcast', { event: 'live_guest_left' }, ({ payload }) => {
        if (!payload?.guestUid) return
        const pc = this.hostPeers.get(payload.guestUid)
        if (pc) {
          try {
            pc.close()
          } catch {}
          this.hostPeers.delete(payload.guestUid)
          this.hostPendingCandidates.delete(payload.guestUid)
        }
      })
      .subscribe((subStatus) => {
        if (subStatus === 'SUBSCRIBED') {
          channel
            .send({
              type: 'broadcast',
              event: 'live_started',
              payload: { hostUid },
            })
            .catch(() => {})
        }
      })

    this.setStatus('broadcasting')

    return {
      id: `live-${sessionId}`,
      name: trackTitle,
      artist: 'Live from Host Laptop',
      album: 'Real-Time Audio Broadcast',
      artworkUrl: DEFAULT_LIVE_ARTWORK,
      durationMs: 0,
      genre: 'Live Audio',
      source: 'livestream',
      isLiveStream: true,
    }
  }

  public async stopHostBroadcast(notifyListeners = true): Promise<void> {
    this.stopAudioLevelMonitor()

    if (this.hostChannel) {
      try {
        await this.hostChannel.send({
          type: 'broadcast',
          event: 'live_stopped',
          payload: {},
        })
      } catch {}
      try {
        supabase.removeChannel(this.hostChannel)
      } catch {}
      this.hostChannel = null
    }

    this.hostPeers.forEach((pc) => {
      try {
        pc.close()
      } catch {}
    })
    this.hostPeers.clear()
    this.hostPendingCandidates.clear()

    if (this.hostRawStream) {
      this.hostRawStream.getTracks().forEach((t) => {
        try {
          t.onended = null
          t.stop()
        } catch {}
      })
      this.hostRawStream = null
    }

    this.hostAudioStream = null

    if (this.status === 'broadcasting') {
      this.setStatus('idle')
    }

    if (notifyListeners) {
      this.hostStoppedCallbacks.forEach((cb) => cb())
    }
  }

  private startAudioLevelMonitor(stream: MediaStream) {
    this.stopAudioLevelMonitor()
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext
      if (!AudioCtx) return
      const ctx = new AudioCtx()
      const source = ctx.createMediaStreamSource(stream)
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 256
      source.connect(analyser)
      this.hostAudioCtx = ctx

      const data = new Uint8Array(analyser.frequencyBinCount)
      this.hostLevelTimer = window.setInterval(() => {
        if (!this.hostAudioCtx) return
        analyser.getByteFrequencyData(data)
        let sum = 0
        for (let i = 0; i < data.length; i++) sum += data[i]
        const avg = sum / data.length
        const pct = Math.min(100, Math.round((avg / 128) * 100))
        this.hostLevelCallbacks.forEach((cb) => cb(pct))
      }, 150)
    } catch {}
  }

  private stopAudioLevelMonitor() {
    if (this.hostLevelTimer) {
      clearInterval(this.hostLevelTimer)
      this.hostLevelTimer = null
    }
    if (this.hostAudioCtx) {
      try {
        this.hostAudioCtx.close().catch(() => {})
      } catch {}
      this.hostAudioCtx = null
    }
    this.hostLevelCallbacks.forEach((cb) => cb(0))
  }

  // ─── GUEST RECEIVER SIDE ──────────────────────────────────────────────────

  private ensureGuestAudioElement(): HTMLAudioElement | null {
    if (typeof document === 'undefined') return null
    if (!this.guestAudioEl) {
      const el = document.createElement('audio')
      el.id = 'syncspace-live-receiver'
      el.autoplay = true
      el.setAttribute('playsinline', 'true')
      el.setAttribute('webkit-playsinline', 'true')
      ;(el as any).playsInline = true
      el.style.position = 'fixed'
      el.style.left = '-9999px'
      el.style.width = '1px'
      el.style.height = '1px'
      el.style.opacity = '0.001'
      el.style.pointerEvents = 'none'
      document.body.appendChild(el)
      this.guestAudioEl = el
    }
    this.guestAudioEl.muted = this.guestMuted
    this.guestAudioEl.volume = this.guestMuted ? 0 : this.guestVolume / 100
    return this.guestAudioEl
  }

  public startGuestReceiver(sessionId: string) {
    if (this.guestSessionId === sessionId && this.guestChannel) {
      return
    }
    this.stopGuestReceiver()

    const guestUid = getCurrentUid()
    this.guestSessionId = sessionId
    this.guestUid = guestUid
    this.setStatus('connecting')

    const audioEl = this.ensureGuestAudioElement()
    const channel = supabase.channel(`live_audio:${sessionId}`)
    this.guestChannel = channel

    const requestOffer = () => {
      if (!this.guestChannel || !this.guestUid) return
      this.guestChannel
        .send({
          type: 'broadcast',
          event: 'live_guest_ready',
          payload: { guestUid: this.guestUid },
        })
        .catch(() => {})
    }

    const handleOffer = async (payload: any) => {
      if (!payload || payload.targetUid !== guestUid || !payload.sdp) return

      if (this.guestPc) {
        try {
          this.guestPc.close()
        } catch {}
      }
      this.guestPendingCandidates = []

      const pc = new RTCPeerConnection(ICE_CONFIG)
      this.guestPc = pc

      pc.ontrack = (ev) => {
        const remoteStream = ev.streams?.[0] || new MediaStream([ev.track])
        if (audioEl) {
          audioEl.srcObject = remoteStream
          audioEl.muted = this.guestMuted
          audioEl.volume = this.guestMuted ? 0 : this.guestVolume / 100
          if (this.guestUnlocked) {
            audioEl.play().catch(() => {})
          }
        }
        this.setStatus('receiving')
      }

      pc.onicecandidate = (ev) => {
        if (ev.candidate && this.guestChannel) {
          this.guestChannel
            .send({
              type: 'broadcast',
              event: 'live_ice',
              payload: {
                fromUid: guestUid,
                targetUid: payload.hostUid,
                candidate: ev.candidate.toJSON(),
              },
            })
            .catch(() => {})
        }
      }

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          this.setStatus('receiving')
        } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
          if (this.guestSessionId === sessionId) {
            this.setStatus('connecting')
            requestOffer()
          }
        }
      }

      try {
        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp))
        for (const c of this.guestPendingCandidates) {
          await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {})
        }
        this.guestPendingCandidates = []

        const answer = await pc.createAnswer()
        await pc.setLocalDescription(answer)
        await channel.send({
          type: 'broadcast',
          event: 'live_answer',
          payload: {
            guestUid,
            sdp: { type: answer.type, sdp: answer.sdp },
          },
        })
      } catch (err) {
        console.warn('Guest live WebRTC handshake error:', err)
      }
    }

    channel
      .on('broadcast', { event: 'live_started' }, () => {
        this.setStatus('connecting')
        requestOffer()
      })
      .on('broadcast', { event: 'live_offer' }, ({ payload }) => {
        handleOffer(payload).catch(() => {})
      })
      .on('broadcast', { event: 'live_ice' }, async ({ payload }) => {
        if (!payload || payload.targetUid !== guestUid || !payload.candidate) return
        if (this.guestPc?.remoteDescription) {
          await this.guestPc.addIceCandidate(new RTCIceCandidate(payload.candidate)).catch(() => {})
        } else {
          this.guestPendingCandidates.push(payload.candidate)
        }
      })
      .on('broadcast', { event: 'live_stopped' }, () => {
        if (audioEl) audioEl.srcObject = null
        if (this.guestPc) {
          try {
            this.guestPc.close()
          } catch {}
          this.guestPc = null
        }
        this.setStatus('idle')
      })
      .subscribe((subStatus) => {
        if (subStatus === 'SUBSCRIBED') {
          requestOffer()
        }
      })

    // Retry offer request periodically until WebRTC audio track arrives
    this.guestRetryTimer = window.setInterval(() => {
      if (this.status === 'connecting' && this.guestSessionId === sessionId) {
        requestOffer()
      }
    }, 3000)
  }

  public unlockGuestAudio() {
    this.guestUnlocked = true
    const el = this.ensureGuestAudioElement()
    if (el) {
      el.muted = this.guestMuted
      el.volume = this.guestMuted ? 0 : this.guestVolume / 100
      if (el.srcObject) {
        el.play().catch(() => {})
      }
    }
  }

  public setGuestVolume(percent: number) {
    this.guestVolume = Math.max(0, Math.min(100, percent))
    if (this.guestAudioEl && !this.guestMuted) {
      this.guestAudioEl.volume = this.guestVolume / 100
    }
  }

  public setGuestMuted(muted: boolean) {
    this.guestMuted = muted
    if (this.guestAudioEl) {
      this.guestAudioEl.muted = muted
      this.guestAudioEl.volume = muted ? 0 : this.guestVolume / 100
    }
  }

  public stopGuestReceiver() {
    if (this.guestRetryTimer) {
      clearInterval(this.guestRetryTimer)
      this.guestRetryTimer = null
    }

    if (this.guestChannel) {
      if (this.guestUid) {
        this.guestChannel
          .send({
            type: 'broadcast',
            event: 'live_guest_left',
            payload: { guestUid: this.guestUid },
          })
          .catch(() => {})
      }
      try {
        supabase.removeChannel(this.guestChannel)
      } catch {}
      this.guestChannel = null
    }

    if (this.guestPc) {
      try {
        this.guestPc.close()
      } catch {}
      this.guestPc = null
    }

    if (this.guestAudioEl) {
      try {
        this.guestAudioEl.pause()
        this.guestAudioEl.srcObject = null
      } catch {}
    }

    this.guestPendingCandidates = []
    this.guestSessionId = null
    this.guestUid = null
    if (this.status === 'connecting' || this.status === 'receiving') {
      this.setStatus('idle')
    }
  }
}

export const liveAudioBroadcast = new LiveAudioBroadcastManager()
