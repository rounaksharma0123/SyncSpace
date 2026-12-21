import type { Track } from '../types'
import { isYouTubeUrl, resolveYouTubeTrack } from './youtubeService'

const AUDIUS_APP_NAME = 'SyncSpace'
const DEFAULT_ARTWORK =
  'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&q=80'

// ─── Top Full-Length Hindi & Bollywood Superhits Collection ──────────────────
export const HINDI_SUPERHITS: Track[] = [
  {
    id: 'hindi-kesariya',
    name: 'Kesariya',
    artist: 'Arijit Singh, Pritam',
    album: 'Brahmāstra (2022)',
    artworkUrl: 'https://c.saavncdn.com/871/Brahmastra-Original-Motion-Picture-Soundtrack-Hindi-2022-20221006155213-500x500.jpg',
    durationMs: 268000,
    audioUrl: 'https://archive.org/download/best-of-2022-bollywood-songs/Brahmastra%20(2022)%20-%20Kesariya.mp3',
    genre: 'Bollywood Romantic',
    source: 'hindi',
  },
  {
    id: 'hindi-apna-bana-le',
    name: 'Apna Bana Le',
    artist: 'Arijit Singh, Sachin-Jigar',
    album: 'Bhediya (2022)',
    artworkUrl: 'https://c.saavncdn.com/816/Bhediya-Hindi-2022-20221125134706-500x500.jpg',
    durationMs: 261000,
    audioUrl: 'https://archive.org/download/best-of-2022-bollywood-songs/Bhediya%20(2022)%20-%20Apna%20Bana%20Le.mp3',
    genre: 'Bollywood Romantic',
    source: 'hindi',
  },
  {
    id: 'hindi-channa-mereya',
    name: 'Channa Mereya',
    artist: 'Arijit Singh, Pritam',
    album: 'Ae Dil Hai Mushkil',
    artworkUrl: 'https://c.saavncdn.com/257/Ae-Dil-Hai-Mushkil-Hindi-2016-500x500.jpg',
    durationMs: 289000,
    audioUrl: 'https://archive.org/download/channa-mereya-ae-dil-hai-mushkil-320-kbps-djmaza.-cool/Channa%20Mereya%20%28Ae%20Dil%20Hai%20Mushkil%29%20-320Kbps%20%5BDJMaza.Cool%5D.mp3',
    genre: 'Bollywood Soulful',
    source: 'hindi',
  },
  {
    id: 'hindi-deva-deva',
    name: 'Deva Deva',
    artist: 'Arijit Singh, Jonita Gandhi, Pritam',
    album: 'Brahmāstra (2022)',
    artworkUrl: 'https://c.saavncdn.com/871/Brahmastra-Original-Motion-Picture-Soundtrack-Hindi-2022-20221006155213-500x500.jpg',
    durationMs: 343000,
    audioUrl: 'https://archive.org/download/best-of-2022-bollywood-songs/Brahmastra%20(2022)%20-%20Deva%20Deva.mp3',
    genre: 'Bollywood Devotional',
    source: 'hindi',
  },
  {
    id: 'hindi-jhoome-jo-pathaan',
    name: 'Jhoome Jo Pathaan',
    artist: 'Arijit Singh, Sukriti Kakar, Vishal-Shekhar',
    album: 'Pathaan (2022)',
    artworkUrl: 'https://c.saavncdn.com/807/Pathaan-Hindi-2022-20221222104158-500x500.jpg',
    durationMs: 208000,
    audioUrl: 'https://archive.org/download/best-of-2022-bollywood-songs/Pathaan%20(2022)%20-%20Jhoome%20Jo%20Pathaan.mp3',
    genre: 'Bollywood Dance',
    source: 'hindi',
  },
  {
    id: 'hindi-besharam-rang',
    name: 'Besharam Rang',
    artist: 'Shilpa Rao, Caralisa Monteiro, Vishal-Shekhar',
    album: 'Pathaan (2022)',
    artworkUrl: 'https://c.saavncdn.com/807/Pathaan-Hindi-2022-20221222104158-500x500.jpg',
    durationMs: 258000,
    audioUrl: 'https://archive.org/download/best-of-2022-bollywood-songs/Pathaan%20(2022)%20-%20Besharam%20Rang.mp3',
    genre: 'Bollywood Dance',
    source: 'hindi',
  },
  {
    id: 'hindi-raataan-lambiyan',
    name: 'Raataan Lambiyan',
    artist: 'Jubin Nautiyal, Asees Kaur, Tanishk Bagchi',
    album: 'Shershaah',
    artworkUrl: 'https://c.saavncdn.com/238/Shershaah-Original-Motion-Picture-Soundtrack-Hindi-2021-20210815181610-500x500.jpg',
    durationMs: 230000,
    audioUrl: 'https://archive.org/download/raataan-lambiyan/Raataan%20Lambiyan.mp3',
    genre: 'Bollywood Romantic',
    source: 'hindi',
  },
  {
    id: 'hindi-kabira',
    name: 'Kabira',
    artist: 'Tochi Raina, Rekha Bhardwaj, Pritam',
    album: 'Yeh Jawaani Hai Deewani',
    artworkUrl: 'https://c.saavncdn.com/152/Yeh-Jawaani-Hai-Deewani-Hindi-2013-500x500.jpg',
    durationMs: 223000,
    audioUrl: 'https://archive.org/download/kabirafullsongyehjawaanihaideewaniranbirkapoordeepikapadukone/_Kabira_Full_Song_Yeh_Jawaani_Hai_Deewani___Ranbir_Kapoor_Deepika_Padukone.mp3',
    genre: 'Bollywood Sufi',
    source: 'hindi',
  },
  {
    id: 'hindi-dil-diyan-gallan',
    name: 'Dil Diyan Gallan',
    artist: 'Atif Aslam, Vishal-Shekhar',
    album: 'Tiger Zinda Hai',
    artworkUrl: 'https://c.saavncdn.com/694/Tiger-Zinda-Hai-Hindi-2017-20171212-500x500.jpg',
    durationMs: 260000,
    audioUrl: 'https://archive.org/download/dil-diyan-gallan-tiger-zinda-hai-128-kbps/Dil%20Diyan%20Gallan%20Tiger%20Zinda%20Hai%20128%20Kbps.mp3',
    genre: 'Bollywood Romantic',
    source: 'hindi',
  },
  {
    id: 'hindi-kun-faya-kun',
    name: 'Kun Faya Kun',
    artist: 'A.R. Rahman, Javed Ali, Mohit Chauhan',
    album: 'Rockstar',
    artworkUrl: 'https://c.saavncdn.com/396/Rockstar-Hindi-2011-20221212034015-500x500.jpg',
    durationMs: 473000,
    audioUrl: 'https://archive.org/download/channa-mereya-ae-dil-hai-mushkil-320-kbps-djmaza.-cool/04---Kun-Faaya-Kun-%28RockStar%29-%28PagalWorld.Com%29.mp3',
    genre: 'Sufi Spiritual',
    source: 'hindi',
  },
  {
    id: 'hindi-tum-mile',
    name: 'Tum Mile (Love Reprise)',
    artist: 'Neeraj Shridhar, Pritam',
    album: 'Tum Mile',
    artworkUrl: 'https://c.saavncdn.com/495/Tum-Mile-Hindi-2009-500x500.jpg',
    durationMs: 275000,
    audioUrl: 'https://archive.org/download/channa-mereya-ae-dil-hai-mushkil-320-kbps-djmaza.-cool/05%20-%20Tum%20Mile%20%28Love%20Reprise%29%20-%20www.downloadming.com.mp3',
    genre: 'Bollywood Romantic',
    source: 'hindi',
  },
  {
    id: 'hindi-tum-tak',
    name: 'Tum Tak',
    artist: 'Javed Ali, A.R. Rahman',
    album: 'Raanjhanaa',
    artworkUrl: 'https://c.saavncdn.com/264/Raanjhanaa-Hindi-2013-500x500.jpg',
    durationMs: 304000,
    audioUrl: 'https://archive.org/download/channa-mereya-ae-dil-hai-mushkil-320-kbps-djmaza.-cool/Tum_Tak_%28Raanjhanaa%29_%28Javed_Ali%29%28wapking.cc%29.mp3',
    genre: 'Bollywood Soulful',
    source: 'hindi',
  },
  {
    id: 'hindi-laal-ishq',
    name: 'Laal Ishq',
    artist: 'Arijit Singh, Sanjay Leela Bhansali',
    album: 'Goliyon Ki Raasleela Ram-Leela',
    artworkUrl: 'https://c.saavncdn.com/131/Goliyon-Ki-Raasleela-Ram-Leela-Hindi-2013-500x500.jpg',
    durationMs: 388000,
    audioUrl: 'https://archive.org/download/channa-mereya-ae-dil-hai-mushkil-320-kbps-djmaza.-cool/06_-_Laal_Ishq%28MyMp3Song.Com%29.mp3',
    genre: 'Bollywood Classical',
    source: 'hindi',
  },
  {
    id: 'hindi-tumse-hi',
    name: 'Tum Se Hi',
    artist: 'Mohit Chauhan, Pritam',
    album: 'Jab We Met',
    artworkUrl: 'https://c.saavncdn.com/979/Jab-We-Met-Hindi-2007-500x500.jpg',
    durationMs: 323000,
    audioUrl: 'https://archive.org/download/channa-mereya-ae-dil-hai-mushkil-320-kbps-djmaza.-cool/02%20%20Tumse%20Hi%20-%20www.downloadming.com%201.mp3',
    genre: 'Bollywood Classic',
    source: 'hindi',
  },
  {
    id: 'hindi-manike',
    name: 'Manike',
    artist: 'Yohani, Jubin Nautiyal, Tanishk Bagchi',
    album: 'Thank God (2022)',
    artworkUrl: 'https://c.saavncdn.com/393/Thank-God-Hindi-2022-20221021115814-500x500.jpg',
    durationMs: 197000,
    audioUrl: 'https://archive.org/download/best-of-2022-bollywood-songs/Thank%20God%20(2022)%20-%20Manike.mp3',
    genre: 'Bollywood Pop',
    source: 'hindi',
  },
  {
    id: 'hindi-fitoor',
    name: 'Fitoor',
    artist: 'Arijit Singh, Neeti Mohan, Mithoon',
    album: 'Shamshera (2022)',
    artworkUrl: 'https://c.saavncdn.com/463/Shamshera-Hindi-2022-20220718134547-500x500.jpg',
    durationMs: 308000,
    audioUrl: 'https://archive.org/download/best-of-2022-bollywood-songs/Shamshera%20(2022)%20-%20Fitoor.mp3',
    genre: 'Bollywood Romantic',
    source: 'hindi',
  },
]

let cachedDiscoveryHost: string | null = null
let cachedTrending: Track[] = []

async function getAudiusHost(): Promise<string> {
  if (cachedDiscoveryHost) return cachedDiscoveryHost
  try {
    const res = await fetch('https://api.audius.co')
    if (res.ok) {
      const json = await res.json()
      if (Array.isArray(json.data) && json.data.length > 0) {
        cachedDiscoveryHost = json.data[0]
        return cachedDiscoveryHost!
      }
    }
  } catch {}
  return 'https://api.audius.co'
}

function mapAudiusTrack(item: any, host: string): Track | null {
  if (!item?.id || !item?.title) return null
  const artwork =
    item.artwork?.['480x480'] ||
    item.artwork?.['1000x1000'] ||
    item.artwork?.['150x150'] ||
    DEFAULT_ARTWORK

  return {
    id: `audius-${item.id}`,
    name: item.title,
    artist: item.user?.name || item.user?.handle || 'Independent Artist',
    album: item.mood || item.genre || 'Audius',
    artworkUrl: artwork,
    durationMs: Math.max(30000, Math.round((item.duration || 180) * 1000)),
    audioUrl: `${host}/v1/tracks/${item.id}/stream?app_name=${AUDIUS_APP_NAME}`,
    genre: item.genre || 'Music',
    source: 'audius',
  }
}

/**
 * Filter Hindi Superhits by query terms.
 */
function searchLocalHindiSuperhits(query: string): Track[] {
  const q = query.toLowerCase().trim()
  if (!q) return []
  return HINDI_SUPERHITS.filter((t) => {
    return (
      t.name.toLowerCase().includes(q) ||
      t.artist.toLowerCase().includes(q) ||
      t.album.toLowerCase().includes(q) ||
      (t.genre && t.genre.toLowerCase().includes(q)) ||
      (q === 'hindi' || q === 'bollywood' || q === 'desi')
    )
  })
}

/**
 * Search full-length tracks across both Hindi/Bollywood catalog AND Audius global stream.
 */
export async function searchTracks(query: string): Promise<Track[]> {
  const q = query.trim()
  if (!q) return []

  // Fast-path: If user pasted a YouTube / YouTube Music link, resolve it directly
  if (isYouTubeUrl(q)) {
    const ytTrack = await resolveYouTubeTrack(q)
    if (ytTrack) return [ytTrack]
  }

  const hindiMatches = searchLocalHindiSuperhits(q)

  let audiusMatches: Track[] = []
  try {
    const host = await getAudiusHost()
    const url = `${host}/v1/tracks/search?query=${encodeURIComponent(q)}&app_name=${AUDIUS_APP_NAME}`
    const res = await fetch(url)
    if (res.ok) {
      const json = await res.json()
      const list = Array.isArray(json.data) ? json.data : []
      audiusMatches = list
        .map((item: any) => mapAudiusTrack(item, host))
        .filter((t: Track | null): t is Track => Boolean(t && t.audioUrl))
    }
  } catch (err) {
    console.warn('Audius search error:', err)
  }

  // De-duplicate and combine
  const seen = new Set<string>()
  const combined: Track[] = []

  // Prioritize Hindi superhit matches if search terms match
  for (const t of hindiMatches) {
    if (!seen.has(t.id)) {
      seen.add(t.id)
      combined.push(t)
    }
  }

  for (const t of audiusMatches) {
    if (!seen.has(t.id)) {
      seen.add(t.id)
      combined.push(t)
    }
  }

  return combined
}

/**
 * Backward compatibility alias for searchAudiusTracks
 */
export const searchAudiusTracks = searchTracks

/**
 * Returns trending Hindi / Bollywood hits.
 */
export function getHindiTrendingTracks(): Track[] {
  return HINDI_SUPERHITS
}

/**
 * Fetch trending full-length tracks on Audius for instant discovery & suggestions.
 */
export async function getTrendingAudiusTracks(limit = 15): Promise<Track[]> {
  if (cachedTrending.length > 0) return cachedTrending.slice(0, limit)

  try {
    const host = await getAudiusHost()
    const url = `${host}/v1/tracks/trending?app_name=${AUDIUS_APP_NAME}&limit=${limit}`
    const res = await fetch(url)
    if (!res.ok) return HINDI_SUPERHITS.slice(0, limit)

    const json = await res.json()
    const list = Array.isArray(json.data) ? json.data : []
    const tracks = list
      .map((item: any) => mapAudiusTrack(item, host))
      .filter((t: Track | null): t is Track => Boolean(t && t.audioUrl))

    if (tracks.length > 0) {
      cachedTrending = tracks
      return tracks
    }
  } catch {}

  // Fallback to Hindi superhits if Audius trending times out
  return HINDI_SUPERHITS.slice(0, limit)
}

/**
 * Combined trending pool for suggestions & queue autoplay.
 */
export function getCachedTrendingTracks(): Track[] {
  if (cachedTrending.length > 0) {
    return [...HINDI_SUPERHITS, ...cachedTrending]
  }
  return HINDI_SUPERHITS
}

/**
 * Picks the next autoplay track when current song ends and queue is empty.
 */
export function getNextAutoplayTrack(currentTrack: Track | null): Track | null {
  const pool = getCachedTrendingTracks()
  if (pool.length === 0) return null
  if (!currentTrack) return pool[0]
  const idx = pool.findIndex((t) => t.id === currentTrack.id)
  return pool[(idx + 1) % pool.length]
}
