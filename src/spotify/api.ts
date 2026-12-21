import { getValidAccessToken } from './auth'
import type { Track } from '../types'

const SPOTIFY_API_BASE = 'https://api.spotify.com/v1'

async function spotifyFetch(endpoint: string, options: RequestInit = {}) {
  const token = await getValidAccessToken()
  if (!token) throw new Error('Not authenticated with Spotify')

  const res = await fetch(`${SPOTIFY_API_BASE}${endpoint}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  })

  if (res.status === 204) return null
  if (!res.ok) {
    const errorBody = await res.json().catch(() => ({}))
    throw new Error(errorBody.error?.message || `Spotify API Error: ${res.status}`)
  }

  return res.json()
}

export async function searchSpotifyTracks(query: string): Promise<Track[]> {
  if (!query.trim()) return []
  const data = await spotifyFetch(`/search?type=track&q=${encodeURIComponent(query)}&limit=10`)
  if (!data?.tracks?.items) return []

  return data.tracks.items.map((item: any): Track => ({
    id: item.uri, // use spotify uri (e.g. spotify:track:...) for playback
    name: item.name,
    artist: item.artists.map((a: any) => a.name).join(', '),
    album: item.album.name,
    artworkUrl: item.album.images?.[0]?.url || 'https://picsum.photos/300/300',
    durationMs: item.duration_ms,
    previewUrl: item.preview_url,
  }))
}

export async function playSpotifyTrack(deviceId: string, trackUri: string, positionMs = 0) {
  return spotifyFetch(`/me/player/play?device_id=${deviceId}`, {
    method: 'PUT',
    body: JSON.stringify({
      uris: [trackUri],
      position_ms: positionMs,
    }),
  })
}

export async function pauseSpotifyPlayback(deviceId?: string) {
  const query = deviceId ? `?device_id=${deviceId}` : ''
  return spotifyFetch(`/me/player/pause${query}`, { method: 'PUT' })
}

export async function resumeSpotifyPlayback(deviceId?: string) {
  const query = deviceId ? `?device_id=${deviceId}` : ''
  return spotifyFetch(`/me/player/play${query}`, { method: 'PUT' })
}

export async function seekSpotifyPlayback(positionMs: number, deviceId?: string) {
  const query = `?position_ms=${positionMs}${deviceId ? `&device_id=${deviceId}` : ''}`
  return spotifyFetch(`/me/player/seek${query}`, { method: 'PUT' })
}

export async function setSpotifyVolume(volumePercent: number, deviceId?: string) {
  const query = `?volume_percent=${volumePercent}${deviceId ? `&device_id=${deviceId}` : ''}`
  return spotifyFetch(`/me/player/volume${query}`, { method: 'PUT' })
}

export async function getCurrentUserProfile() {
  return spotifyFetch('/me')
}
