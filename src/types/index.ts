// ─── Core Entities ──────────────────────────────────────────────────────────

export interface User {
  id: string
  displayName: string
  email: string
  avatarUrl?: string
  spotifyConnected: boolean
}

export interface Participant {
  id: string
  displayName: string
  avatarUrl?: string
  joinedAt: number
  isHost: boolean
  isOnline: boolean
}

export interface Session {
  id: string
  code: string           // 6-character human-readable code e.g. "FUNK42"
  hostId: string
  hostName: string
  name: string
  createdAt: number
  isActive: boolean
  participants: Participant[]
}

// ─── Music ──────────────────────────────────────────────────────────────────

export interface Track {
  id: string
  name: string
  artist: string
  album: string
  artworkUrl: string
  durationMs: number
  audioUrl?: string
  previewUrl?: string
  genre?: string
  source?: 'audius' | 'local' | 'hindi' | 'archive' | 'demo' | 'youtube' | 'livestream'
  isLocalFile?: boolean
  fileSize?: number
  mimeType?: string
  youtubeId?: string
  isLiveStream?: boolean
}

export interface QueueItem {
  id: string
  track: Track
  addedBy: string
  addedAt: number
}

export interface PlayerState {
  track: Track | null
  isPlaying: boolean
  progressMs: number
  volumePercent: number
  shuffle: boolean
  repeat: 'off' | 'track' | 'context'
}

// ─── Queue ───────────────────────────────────────────────────────────────────

export type RequestStatus = 'pending' | 'approved' | 'rejected'

export interface SongRequest {
  id: string
  track: Track
  requestedBy: string      // participant displayName
  requestedById: string
  status: RequestStatus
  requestedAt: number
}

// ─── UI Helpers ──────────────────────────────────────────────────────────────

export type ToastType = 'success' | 'error' | 'info'

export interface Toast {
  id: string
  message: string
  type: ToastType
}
