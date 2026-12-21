import { getValidAccessToken } from './auth'

declare global {
  interface Window {
    onSpotifyWebPlaybackSDKReady: () => void
    Spotify: any
  }
}

let sdkLoadingPromise: Promise<void> | null = null

export function loadSpotifySDK(): Promise<void> {
  if (window.Spotify) return Promise.resolve()
  if (sdkLoadingPromise) return sdkLoadingPromise

  sdkLoadingPromise = new Promise((resolve) => {
    window.onSpotifyWebPlaybackSDKReady = () => {
      resolve()
    }

    const script = document.createElement('script')
    script.src = 'https://sdk.scdn.co/spotify-player.js'
    script.async = true
    document.body.appendChild(script)
  })

  return sdkLoadingPromise
}

export interface SpotifyPlayerCallbacks {
  onReady: (deviceId: string) => void
  onNotReady: (deviceId: string) => void
  onPlayerStateChanged: (state: any) => void
  onError: (type: string, message: string) => void
}

export async function createSpotifyPlayer(callbacks: SpotifyPlayerCallbacks) {
  await loadSpotifySDK()

  const player = new window.Spotify.Player({
    name: 'SyncSpace Web Player',
    getOAuthToken: async (cb: (token: string) => void) => {
      const token = await getValidAccessToken()
      if (token) cb(token)
    },
    volume: 0.8,
  })

  player.addListener('ready', ({ device_id }: { device_id: string }) => {
    callbacks.onReady(device_id)
  })

  player.addListener('not_ready', ({ device_id }: { device_id: string }) => {
    callbacks.onNotReady(device_id)
  })

  player.addListener('player_state_changed', (state: any) => {
    callbacks.onPlayerStateChanged(state)
  })

  player.addListener('initialization_error', ({ message }: { message: string }) => {
    callbacks.onError('initialization_error', message)
  })

  player.addListener('authentication_error', ({ message }: { message: string }) => {
    callbacks.onError('authentication_error', message)
  })

  player.addListener('account_error', ({ message }: { message: string }) => {
    callbacks.onError('account_error', `${message} (A Spotify Premium account is required for Web Playback)`)
  })

  player.addListener('playback_error', ({ message }: { message: string }) => {
    callbacks.onError('playback_error', message)
  })

  await player.connect()
  return player
}
