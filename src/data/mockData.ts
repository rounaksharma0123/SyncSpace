import type { Track, Participant, SongRequest, Session } from '../types'

// ─── Demo Track Placeholders (Real tracks stream dynamically from Audius & Local MP3s) ───

export const MOCK_TRACKS: Track[] = [
  {
    id: 'demo-1',
    name: 'Ready to Stream',
    artist: 'Audius & Local Audio',
    album: 'SyncSpace',
    artworkUrl: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&q=80',
    durationMs: 180000,
    genre: 'Electronic',
  },
]

// ─── Mock Participants ───────────────────────────────────────────────────────

export const MOCK_PARTICIPANTS: Participant[] = [
  {
    id: 'host-1',
    displayName: 'Alex (Host)',
    avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Alex',
    joinedAt: Date.now() - 600000,
    isHost: true,
    isOnline: true,
  },
]

// ─── Mock Session ────────────────────────────────────────────────────────────

export const MOCK_SESSION: Session = {
  id: 'session-demo-001',
  code: 'FUNK42',
  hostId: 'host-1',
  hostName: 'Alex',
  name: "Alex's Jam Room",
  createdAt: Date.now() - 600000,
  isActive: true,
  participants: MOCK_PARTICIPANTS,
}

// ─── Mock Queue / Requests ───────────────────────────────────────────────────

export const MOCK_REQUESTS: SongRequest[] = []

// ─── Helpers ─────────────────────────────────────────────────────────────────

export function formatDuration(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
}

export function generateSessionCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)]
  }
  return code
}
