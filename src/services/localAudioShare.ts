import { supabase } from '../supabase/config'
import type { Track } from '../types'

interface StoredLocalFile {
  buffer: ArrayBuffer
  blobUrl: string
  mimeType: string
  name: string
}

const hostLocalFiles = new Map<string, StoredLocalFile>()
const guestReceivedUrls = new Map<string, string>()
const activeGuestTransfers = new Map<string, Promise<string>>()

const ICE_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
}

const DEFAULT_LOCAL_ARTWORK =
  'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=600&q=80'

function simpleHash(input: string): string {
  let h = 0
  for (let i = 0; i < input.length; i++) {
    h = ((h << 5) - h + input.charCodeAt(i)) | 0
  }
  return Math.abs(h).toString(36)
}

function stripExtension(filename: string): string {
  return filename.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim()
}

function readAudioDurationMs(blobUrl: string): Promise<number> {
  return new Promise((resolve) => {
    const audio = new Audio()
    const timer = setTimeout(() => {
      cleanup()
      resolve(180000)
    }, 3000)

    const cleanup = () => {
      clearTimeout(timer)
      audio.src = ''
    }

    audio.addEventListener('loadedmetadata', () => {
      const dur = isFinite(audio.duration) && audio.duration > 0 ? Math.round(audio.duration * 1000) : 180000
      cleanup()
      resolve(dur)
    })
    audio.addEventListener('error', () => {
      cleanup()
      resolve(180000)
    })
    audio.src = blobUrl
  })
}

/**
 * Host helper: Loads a local audio file (.mp3, .m4a, .wav, .ogg, .flac) into memory
 * and returns a Track ready for playback + P2P WebRTC sharing.
 */
export async function registerLocalAudioFile(file: File): Promise<Track> {
  const buffer = await file.arrayBuffer()
  const mimeType = file.type || 'audio/mpeg'
  const blobUrl = URL.createObjectURL(new Blob([buffer], { type: mimeType }))
  const durationMs = await readAudioDurationMs(blobUrl)

  const trackId = `local-${simpleHash(`${file.name}-${file.size}`)}`
  hostLocalFiles.set(trackId, {
    buffer,
    blobUrl,
    mimeType,
    name: file.name,
  })

  // Parse "Artist - Title" if filename uses standard dash format
  const cleanTitle = stripExtension(file.name)
  let name = cleanTitle || 'Local Audio'
  let artist = 'Shared by Host'
  if (cleanTitle.includes(' - ')) {
    const parts = cleanTitle.split(' - ')
    if (parts.length >= 2) {
      artist = parts[0].trim()
      name = parts.slice(1).join(' - ').trim()
    }
  }

  return {
    id: trackId,
    name,
    artist,
    album: 'Local Audio File',
    artworkUrl: DEFAULT_LOCAL_ARTWORK,
    durationMs,
    audioUrl: blobUrl,
    genre: 'Local File',
    source: 'local',
    isLocalFile: true,
    fileSize: buffer.byteLength,
    mimeType,
  }
}

export function getLocalAudioUrl(trackId: string): string | null {
  return hostLocalFiles.get(trackId)?.blobUrl || guestReceivedUrls.get(trackId) || null
}

/**
 * Host-side WebRTC P2P sender: listens for guest file requests via Supabase Realtime
 * broadcast and streams local audio chunks directly P2P.
 */
export function startHostWebRTCSharing(sessionId: string): () => void {
  const activePeers = new Map<string, RTCPeerConnection>()
  const channel = supabase.channel(`p2p_signals:${sessionId}`)

  const sendFileOverChannel = (dataChannel: RTCDataChannel, fileData: StoredLocalFile, trackId: string) => {
    const CHUNK_SIZE = 16 * 1024
    dataChannel.bufferedAmountLowThreshold = 64 * 1024

    let offset = 0
    const total = fileData.buffer.byteLength

    const pump = () => {
      try {
        if (dataChannel.readyState !== 'open') return
        while (offset < total) {
          if (dataChannel.bufferedAmount > 256 * 1024) return
          const end = Math.min(offset + CHUNK_SIZE, total)
          dataChannel.send(fileData.buffer.slice(offset, end))
          offset = end
        }
        if (dataChannel.readyState === 'open') {
          dataChannel.send(
            JSON.stringify({
              type: 'done',
              trackId,
              totalBytes: total,
              mimeType: fileData.mimeType,
            })
          )
        }
      } catch (err) {
        console.warn('WebRTC chunk send error:', err)
      }
    }

    dataChannel.onerror = (e) => {
      console.warn('DataChannel peer disconnected:', e)
    }
    dataChannel.onclose = () => {
      // Peer closed cleanly
    }

    dataChannel.onbufferedamountlow = pump
    if (dataChannel.readyState === 'open') {
      pump()
    } else {
      dataChannel.onopen = pump
    }
  }

  channel
    .on('broadcast', { event: 'p2p_request' }, async ({ payload }) => {
      if (!payload || !payload.reqId || !payload.offer || !payload.trackId) return
      const { reqId, offer, trackId } = payload
      const fileData = hostLocalFiles.get(trackId)
      if (!fileData) return

      const prev = activePeers.get(reqId)
      if (prev) {
        try {
          prev.close()
        } catch {}
      }

      const pc = new RTCPeerConnection(ICE_CONFIG)
      activePeers.set(reqId, pc)

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          channel.send({
            type: 'broadcast',
            event: 'p2p_candidate',
            payload: { reqId, from: 'host', candidate: ev.candidate.toJSON() },
          }).catch(() => {})
        }
      }

      pc.ondatachannel = (ev) => {
        const dc = ev.channel
        dc.binaryType = 'arraybuffer'
        sendFileOverChannel(dc, fileData, trackId)
      }

      try {
        await pc.setRemoteDescription(new RTCSessionDescription(offer))
        const answer = await pc.createAnswer()
        await pc.setLocalDescription(answer)
        channel.send({
          type: 'broadcast',
          event: 'p2p_response',
          payload: { reqId, answer: { type: answer.type, sdp: answer.sdp } },
        }).catch(() => {})
      } catch (err) {
        console.warn('Host WebRTC handshake error:', err)
      }
    })
    .on('broadcast', { event: 'p2p_candidate' }, ({ payload }) => {
      if (!payload || payload.from !== 'guest' || !payload.candidate) return
      const pc = activePeers.get(payload.reqId)
      if (pc) {
        pc.addIceCandidate(new RTCIceCandidate(payload.candidate)).catch(() => {})
      }
    })
    .subscribe()

  return () => {
    supabase.removeChannel(channel)
    activePeers.forEach((pc) => {
      try {
        pc.close()
      } catch {}
    })
    activePeers.clear()
  }
}

/**
 * Participant-side WebRTC P2P receiver: fetches a Host's local audio file cleanly
 * over WebRTC DataChannel via Supabase Realtime broadcast.
 */
export function requestLocalAudioViaWebRTC(
  sessionId: string,
  guestUid: string,
  track: Track,
  onProgress?: (percent: number) => void
): Promise<string> {
  const cached = guestReceivedUrls.get(track.id)
  if (cached) {
    onProgress?.(100)
    return Promise.resolve(cached)
  }

  const inflightKey = `${sessionId}:${track.id}`
  const existing = activeGuestTransfers.get(inflightKey)
  if (existing) return existing

  const promise = new Promise<string>(async (resolve, reject) => {
    const reqId = `${guestUid}_${Date.now()}`
    const pc = new RTCPeerConnection(ICE_CONFIG)
    const chunks: ArrayBuffer[] = []
    let receivedBytes = 0
    const expectedTotal = track.fileSize || 0
    const channel = supabase.channel(`p2p_signals:${sessionId}`)

    const cleanup = () => {
      try {
        pc.close()
        supabase.removeChannel(channel)
      } catch {}
      activeGuestTransfers.delete(inflightKey)
    }

    const timeout = setTimeout(() => {
      cleanup()
      reject(new Error('Local audio P2P transfer timed out'))
    }, 35000)

    const dc = pc.createDataChannel('audio-file', { ordered: true })
    dc.binaryType = 'arraybuffer'

    dc.onmessage = (ev) => {
      if (typeof ev.data === 'string') {
        try {
          const msg = JSON.parse(ev.data)
          if (msg.type === 'done') {
            clearTimeout(timeout)
            const blob = new Blob(chunks, { type: msg.mimeType || track.mimeType || 'audio/mpeg' })
            const blobUrl = URL.createObjectURL(blob)
            guestReceivedUrls.set(track.id, blobUrl)
            onProgress?.(100)
            cleanup()
            resolve(blobUrl)
          }
        } catch {}
        return
      }

      if (ev.data instanceof ArrayBuffer) {
        chunks.push(ev.data)
        receivedBytes += ev.data.byteLength
        if (expectedTotal > 0) {
          onProgress?.(Math.min(99, Math.round((receivedBytes / expectedTotal) * 100)))
        }
      }
    }

    dc.onerror = () => {
      clearTimeout(timeout)
      cleanup()
      reject(new Error('WebRTC DataChannel transfer failed'))
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        channel.send({
          type: 'broadcast',
          event: 'p2p_candidate',
          payload: { reqId, from: 'guest', candidate: ev.candidate.toJSON() },
        }).catch(() => {})
      }
    }

    channel
      .on('broadcast', { event: 'p2p_response' }, async ({ payload }) => {
        if (!payload || payload.reqId !== reqId || !payload.answer) return
        if (!pc.currentRemoteDescription) {
          await pc.setRemoteDescription(new RTCSessionDescription(payload.answer)).catch(() => {})
        }
      })
      .on('broadcast', { event: 'p2p_candidate' }, ({ payload }) => {
        if (!payload || payload.reqId !== reqId || payload.from !== 'host' || !payload.candidate) return
        pc.addIceCandidate(new RTCIceCandidate(payload.candidate)).catch(() => {})
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          try {
            const offer = await pc.createOffer()
            await pc.setLocalDescription(offer)
            channel.send({
              type: 'broadcast',
              event: 'p2p_request',
              payload: {
                reqId,
                trackId: track.id,
                guestUid,
                offer: { type: offer.type, sdp: offer.sdp },
              },
            }).catch(() => {})
          } catch (err) {
            clearTimeout(timeout)
            cleanup()
            reject(err)
          }
        }
      })
  })

  activeGuestTransfers.set(inflightKey, promise)
  return promise
}
