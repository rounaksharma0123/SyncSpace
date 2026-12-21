import type { Track } from '../types'

const DEFAULT_YT_ARTWORK =
  'https://images.unsplash.com/photo-1611162617474-5b21e879e113?w=600&q=80'

/**
 * Extracts an 11-character YouTube video ID from any YouTube URL, YouTube Music URL,
 * Shorts link, Share Sheet text, or raw ID string.
 */
export function extractYouTubeId(input: string): string | null {
  const trimmed = (input || '').trim()
  if (!trimmed) return null

  // Direct 11-char ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed
  }

  // Extract first URL if wrapped in share text (e.g. "Song Title https://youtu.be/abc123")
  const urlMatch = trimmed.match(/https?:\/\/[^\s]+/i)
  const target = urlMatch ? urlMatch[0] : trimmed

  try {
    const normalized = target.startsWith('http') ? target : `https://${target}`
    const parsed = new URL(normalized)
    const host = parsed.hostname.replace(/^www\./, '').replace(/^m\./, '').toLowerCase()

    if (host === 'youtu.be') {
      const seg = parsed.pathname.split('/').filter(Boolean)[0]
      if (seg && /^[a-zA-Z0-9_-]{11}$/.test(seg)) return seg
    }

    if (
      host === 'youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      const v = parsed.searchParams.get('v')
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v

      const parts = parsed.pathname.split('/').filter(Boolean)
      if (
        parts.length >= 2 &&
        ['embed', 'shorts', 'live', 'v'].includes(parts[0]) &&
        /^[a-zA-Z0-9_-]{11}$/.test(parts[1])
      ) {
        return parts[1]
      }
    }
  } catch {
    // Fallback regex scan across arbitrary strings
    const rx = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/))([a-zA-Z0-9_-]{11})/i
    const m = trimmed.match(rx)
    if (m?.[1]) return m[1]
  }

  return null
}

/**
 * Checks whether an input string appears to contain a YouTube link.
 */
export function isYouTubeUrl(input: string): boolean {
  return extractYouTubeId(input) !== null
}

/**
 * Resolves track title, channel/artist, and thumbnail from a YouTube URL or ID
 * using CORS-friendly oEmbed metadata (no API key required).
 */
export async function resolveYouTubeTrack(
  urlOrId: string,
  fallbackTitle?: string
): Promise<Track | null> {
  const videoId = extractYouTubeId(urlOrId)
  if (!videoId) return null

  const cleanFallback = fallbackTitle
    ?.replace(/https?:\/\/[^\s]+/gi, '')
    .trim()

  let title = cleanFallback || `YouTube Song (${videoId})`
  let artist = 'YouTube'
  let artworkUrl = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`

  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 4500)
    const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`
    const res = await fetch(
      `https://noembed.com/embed?url=${encodeURIComponent(canonicalUrl)}`,
      { signal: controller.signal }
    )
    clearTimeout(timer)

    if (res.ok) {
      const data = await res.json()
      if (data && !data.error) {
        if (typeof data.title === 'string' && data.title.trim()) {
          title = data.title.trim()
        }
        if (typeof data.author_name === 'string' && data.author_name.trim()) {
          artist = data.author_name.trim()
        }
        if (typeof data.thumbnail_url === 'string' && data.thumbnail_url.trim()) {
          artworkUrl = data.thumbnail_url.trim()
        }
      }
    }
  } catch {
    // Metadata fetch failed or timed out; fallback thumbnail + title still work
  }

  return {
    id: `yt-${videoId}`,
    name: title,
    artist,
    album: 'YouTube Sync',
    artworkUrl: artworkUrl || DEFAULT_YT_ARTWORK,
    durationMs: 240000, // Updated automatically once YouTube player reads real duration
    genre: 'YouTube',
    source: 'youtube',
    youtubeId: videoId,
  }
}

let ytApiPromise: Promise<any> | null = null

/**
 * Lazily loads the official YouTube IFrame Player API script once.
 */
export function loadYouTubeIframeAPI(): Promise<any> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('YouTube API requires a browser environment'))
  }

  const win = window as any
  if (win.YT && typeof win.YT.Player === 'function') {
    return Promise.resolve(win.YT)
  }

  if (ytApiPromise) return ytApiPromise

  ytApiPromise = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      ytApiPromise = null
      reject(new Error('YouTube player script load timed out'))
    }, 12000)

    const previousReady = win.onYouTubeIframeAPIReady
    win.onYouTubeIframeAPIReady = () => {
      clearTimeout(timeout)
      if (typeof previousReady === 'function') {
        try {
          previousReady()
        } catch {}
      }
      resolve(win.YT)
    }

    if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
      const tag = document.createElement('script')
      tag.src = 'https://www.youtube.com/iframe_api'
      tag.async = true
      tag.onerror = () => {
        clearTimeout(timeout)
        ytApiPromise = null
        reject(new Error('Could not load YouTube IFrame API'))
      }
      document.head.appendChild(tag)
    }
  })

  return ytApiPromise
}
