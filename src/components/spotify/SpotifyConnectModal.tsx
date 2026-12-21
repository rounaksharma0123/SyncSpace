import { useState, useEffect } from 'react'
import { Music, CheckCircle2, LogOut, AlertCircle, Headphones } from 'lucide-react'
import Modal from '../ui/Modal'
import Button from '../ui/Button'
import {
  getSpotifyClientId,
  redirectToSpotifyLogin,
  isSpotifyConnected,
  logoutSpotify,
  getRedirectUri,
} from '../../spotify/auth'
import { getCurrentUserProfile } from '../../spotify/api'

interface SpotifyConnectModalProps {
  isOpen: boolean
  onClose: () => void
}

export default function SpotifyConnectModal({ isOpen, onClose }: SpotifyConnectModalProps) {
  const [connected, setConnected] = useState(isSpotifyConnected())
  const [userProfile, setUserProfile] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const clientId = getSpotifyClientId()
  const redirectUri = getRedirectUri()

  useEffect(() => {
    if (connected) {
      getCurrentUserProfile()
        .then(setUserProfile)
        .catch(() => {})
    }
  }, [connected])

  const handleConnect = async () => {
    setError('')
    if (!clientId) {
      setError('VITE_SPOTIFY_CLIENT_ID is not configured in .env')
      return
    }

    try {
      setLoading(true)
      await redirectToSpotifyLogin()
    } catch (err: any) {
      setError(err.message || 'Failed to initiate Spotify login')
      setLoading(false)
    }
  }

  const handleDisconnect = () => {
    logoutSpotify()
    setConnected(false)
    setUserProfile(null)
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Connect Spotify" maxWidth="max-w-md">
      <div className="space-y-5">
        {/* Spotify Brand Banner */}
        <div className="p-4 bg-[#1DB954]/10 border border-[#1DB954]/30 rounded-2xl flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#1DB954] text-black flex items-center justify-center font-bold flex-shrink-0 shadow-lg">
            <Music size={24} className="fill-black" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-white">Official Spotify Engine</h4>
            <p className="text-xs text-muted mt-0.5">
              Stream millions of songs across all genres with official Spotify playback.
            </p>
          </div>
        </div>

        {/* Connected State */}
        {connected ? (
          <div className="p-4 bg-surface rounded-2xl border border-border space-y-4">
            <div className="flex items-center gap-3">
              {userProfile?.images?.[0]?.url ? (
                <img
                  src={userProfile.images[0].url}
                  alt={userProfile.display_name}
                  className="w-12 h-12 rounded-full border border-border object-cover"
                />
              ) : (
                <div className="w-12 h-12 rounded-full bg-accent/20 text-accent flex items-center justify-center font-bold">
                  <Headphones size={20} />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-xs text-muted">Signed in as</p>
                <p className="text-sm font-bold text-white truncate">
                  {userProfile?.display_name || 'Spotify User'}
                </p>
                <p className="text-[11px] text-accent flex items-center gap-1 font-medium mt-0.5">
                  <CheckCircle2 size={12} /> Connected via Spotify PKCE
                </p>
              </div>
            </div>

            {userProfile?.product === 'premium' ? (
              <div className="p-2.5 bg-accent/10 border border-accent/20 rounded-xl text-xs text-accent">
                ✓ Spotify Premium active — Full in-browser web playback enabled!
              </div>
            ) : (
              <div className="p-2.5 bg-amber-500/10 border border-amber-500/20 rounded-xl text-xs text-amber-300">
                Note: Web Playback requires Spotify Premium. Free accounts can control external Spotify apps via Connect.
              </div>
            )}

            <Button variant="destructive" size="sm" className="w-full" onClick={handleDisconnect}>
              <LogOut size={14} className="mr-1.5" /> Disconnect Spotify
            </Button>
          </div>
        ) : (
          /* Not Connected State */
          <div className="space-y-4">
            <div className="p-4 bg-surface rounded-2xl border border-border space-y-3">
              <h5 className="font-semibold text-white text-sm">Listen in Sync with Spotify</h5>
              <p className="text-xs text-muted leading-relaxed">
                Connect your Spotify account using official OAuth 2.0 PKCE authentication.
                Your credentials are secure and never stored on any server.
              </p>

              {error && (
                <div className="p-2.5 bg-destructive/10 border border-destructive/30 rounded-xl text-xs text-destructive flex items-center gap-2">
                  <AlertCircle size={14} className="flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {!clientId && (
                <div className="p-3 bg-card border border-border/80 rounded-xl text-xs text-muted space-y-1">
                  <p className="font-semibold text-amber-400">Spotify Client ID Required:</p>
                  <p>Add your Spotify Client ID to <code className="bg-black/40 px-1 py-0.5 rounded text-white">.env.local</code>:</p>
                  <pre className="p-2 bg-black/60 rounded text-[11px] text-white font-mono overflow-x-auto">
                    VITE_SPOTIFY_CLIENT_ID=your_client_id_here
                  </pre>
                  <p className="text-[11px] pt-1">
                    Redirect URI in Spotify Dashboard: <code className="text-accent">{redirectUri}</code>
                  </p>
                </div>
              )}

              <Button
                onClick={handleConnect}
                disabled={loading}
                className="w-full bg-[#1DB954] hover:bg-[#1ed760] text-black font-bold py-3 text-sm shadow-md"
              >
                <Music size={16} className="mr-2 fill-black" />
                {loading ? 'Connecting…' : 'Connect with Spotify'}
              </Button>
            </div>
          </div>
        )}

        <Button variant="secondary" className="w-full" onClick={onClose}>
          Close
        </Button>
      </div>
    </Modal>
  )
}
