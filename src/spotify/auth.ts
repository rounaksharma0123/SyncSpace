import { generatePKCE } from './pkce'

const SPOTIFY_AUTH_ENDPOINT = 'https://accounts.spotify.com/authorize'
const SPOTIFY_TOKEN_ENDPOINT = 'https://accounts.spotify.com/api/token'

const SCOPES = [
  'streaming',
  'user-read-email',
  'user-read-private',
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-read-currently-playing',
].join(' ')

const STORAGE_KEY_VERIFIER = 'syncspace_spotify_code_verifier'
const STORAGE_KEY_ACCESS_TOKEN = 'syncspace_spotify_access_token'
const STORAGE_KEY_REFRESH_TOKEN = 'syncspace_spotify_refresh_token'
const STORAGE_KEY_EXPIRES_AT = 'syncspace_spotify_expires_at'
const STORAGE_KEY_CLIENT_ID = 'syncspace_spotify_custom_client_id'

export function getSpotifyClientId(): string {
  return (
    import.meta.env.VITE_SPOTIFY_CLIENT_ID ||
    localStorage.getItem(STORAGE_KEY_CLIENT_ID) ||
    ''
  )
}

export function setSpotifyClientId(clientId: string) {
  if (clientId.trim()) {
    localStorage.setItem(STORAGE_KEY_CLIENT_ID, clientId.trim())
  } else {
    localStorage.removeItem(STORAGE_KEY_CLIENT_ID)
  }
}

export function getRedirectUri(): string {
  if (
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1'
  ) {
    return 'http://127.0.0.1:5173/dashboard'
  }

  return `${window.location.origin}/dashboard`
}

export async function redirectToSpotifyLogin(customClientId?: string) {
  const clientId = customClientId || getSpotifyClientId()
  if (!clientId) {
    throw new Error('Spotify Client ID is required')
  }

  const { codeVerifier, codeChallenge } = await generatePKCE()
  localStorage.setItem(STORAGE_KEY_VERIFIER, codeVerifier)

  if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/dashboard')) {
    localStorage.setItem('syncspace_oauth_return_to', window.location.pathname + window.location.search)
  } else {
    localStorage.removeItem('syncspace_oauth_return_to')
  }

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    scope: SCOPES,
    code_challenge_method: 'S256',
    code_challenge: codeChallenge,
    redirect_uri: getRedirectUri(),
  })

  window.location.href = `${SPOTIFY_AUTH_ENDPOINT}?${params.toString()}`
}

export async function exchangeCodeForToken(code: string): Promise<string> {
  const clientId = getSpotifyClientId()
  const codeVerifier = localStorage.getItem(STORAGE_KEY_VERIFIER)

  if (!codeVerifier) {
    throw new Error('Code verifier not found in localStorage')
  }

  const response = await fetch(SPOTIFY_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      client_id: clientId,
      grant_type: 'authorization_code',
      code,
      redirect_uri: getRedirectUri(),
      code_verifier: codeVerifier,
    }),
  })

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}))
    throw new Error(errorData.error_description || 'Failed to exchange authorization code')
  }

  const data = await response.json()
  saveTokens(data.access_token, data.refresh_token, data.expires_in)
  localStorage.removeItem(STORAGE_KEY_VERIFIER)
  return data.access_token
}

export async function refreshAccessToken(): Promise<string | null> {
  const clientId = getSpotifyClientId()
  const refreshToken = localStorage.getItem(STORAGE_KEY_REFRESH_TOKEN)

  if (!refreshToken || !clientId) return null

  try {
    const response = await fetch(SPOTIFY_TOKEN_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_id: clientId,
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
      }),
    })

    if (!response.ok) {
      logoutSpotify()
      return null
    }

    const data = await response.json()
    saveTokens(data.access_token, data.refresh_token || refreshToken, data.expires_in)
    return data.access_token
  } catch {
    return null
  }
}

function saveTokens(accessToken: string, refreshToken: string | undefined, expiresIn: number) {
  localStorage.setItem(STORAGE_KEY_ACCESS_TOKEN, accessToken)
  if (refreshToken) {
    localStorage.setItem(STORAGE_KEY_REFRESH_TOKEN, refreshToken)
  }
  const expiresAt = Date.now() + expiresIn * 1000 - 60000 // 1 minute buffer
  localStorage.setItem(STORAGE_KEY_EXPIRES_AT, expiresAt.toString())
}

export async function getValidAccessToken(): Promise<string | null> {
  const token = localStorage.getItem(STORAGE_KEY_ACCESS_TOKEN)
  const expiresAt = Number(localStorage.getItem(STORAGE_KEY_EXPIRES_AT) || 0)

  if (!token) return null

  if (Date.now() >= expiresAt) {
    return refreshAccessToken()
  }

  return token
}

export function isSpotifyConnected(): boolean {
  return !!localStorage.getItem(STORAGE_KEY_ACCESS_TOKEN)
}

export function logoutSpotify() {
  localStorage.removeItem(STORAGE_KEY_ACCESS_TOKEN)
  localStorage.removeItem(STORAGE_KEY_REFRESH_TOKEN)
  localStorage.removeItem(STORAGE_KEY_EXPIRES_AT)
}
