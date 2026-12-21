import { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { Search, Send, Users, Crown, LogOut, Loader2, Volume2, VolumeX, Sliders, Zap } from 'lucide-react'
import Header from '../components/layout/Header'
import BottomNav from '../components/layout/BottomNav'
import NowPlaying from '../components/player/NowPlaying'
import ParticipantList from '../components/session/ParticipantList'
import QueueList from '../components/queue/QueueList'
import SongSuggestions from '../components/player/SongSuggestions'
import Button from '../components/ui/Button'
import Input from '../components/ui/Input'
import Modal from '../components/ui/Modal'
import Badge from '../components/ui/Badge'
import { ToastContainer, showToast } from '../components/ui/Toast'
import { useAuthStore } from '../store/authStore'
import { usePlayerStore } from '../store/playerStore'
import { useSession } from '../hooks/useSession'
import { useQueue } from '../hooks/useQueue'
import { usePresence } from '../hooks/usePresence'
import { usePlayback } from '../hooks/usePlayback'
import { masterAudio } from '../services/masterAudioEngine'
import { searchTracks } from '../services/musicService'
import { getLocalAudioUrl, requestLocalAudioViaWebRTC } from '../services/localAudioShare'
import { liveAudioBroadcast, type LiveBroadcastStatus } from '../services/liveAudioBroadcast'
import { getEstimatedServerTime, subscribeToSessionQueue } from '../supabase/db'
import { saveRoomToHistory } from '../services/roomHistoryService'
import { formatDuration } from '../data/mockData'
import type { Track, QueueItem } from '../types'

type Tab = 'now-playing' | 'queue' | 'participants'

export default function ParticipantPage() {
  const { id: sessionId } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { uid, displayName, isHost, leaveSession, requestSong, approveRequest, rejectRequest } =
    useAuthStore()
  const { setTrackSilent, setProgress } = usePlayerStore()

  // Live Firebase data
  const { session, participants, loading } = useSession(sessionId ?? null)
  const requests = useQueue(sessionId ?? null)
  const livePlayback = usePlayback(sessionId ?? null)
  const livePlaybackRef = useRef(livePlayback)
  livePlaybackRef.current = livePlayback

  // Register presence
  usePresence(sessionId ?? null)

  const [tab, setTab] = useState<Tab>('now-playing')
  const [showRequestModal, setShowRequestModal] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<Track[]>([])
  const [searching, setSearching] = useState(false)
  const [audioUnlocked, setAudioUnlocked] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [syncOffset, setSyncOffset] = useState<number>(masterAudio.getSyncOffsetMs())
  const [measuredDrift, setMeasuredDrift] = useState<number | null>(masterAudio.getLastDriftMs())
  const [showTuner, setShowTuner] = useState(false)
  const [p2pProgress, setP2pProgress] = useState<number | null>(null)
  const [sessionQueue, setSessionQueue] = useState<QueueItem[]>([])
  const [liveStatus, setLiveStatus] = useState<LiveBroadcastStatus>('idle')

  useEffect(() => {
    return liveAudioBroadcast.subscribeStatus(setLiveStatus)
  }, [])

  // Join or leave WebRTC Live Laptop Audio stream whenever host track switches to/from livestream
  const isHostLiveStream =
    livePlayback?.track?.source === 'livestream' || Boolean(livePlayback?.track?.isLiveStream)

  useEffect(() => {
    if (!sessionId || !isHostLiveStream) {
      liveAudioBroadcast.stopGuestReceiver()
      return
    }
    liveAudioBroadcast.startGuestReceiver(sessionId)
    return () => {
      liveAudioBroadcast.stopGuestReceiver()
    }
  }, [sessionId, isHostLiveStream])

  // Subscribe to live session queue
  useEffect(() => {
    if (!sessionId) return
    const unsub = subscribeToSessionQueue(sessionId, (items) => {
      setSessionQueue(items)
    })
    return unsub
  }, [sessionId])

  // Save room to History whenever session is loaded
  useEffect(() => {
    if (session && sessionId) {
      saveRoomToHistory({
        sessionId,
        code: session.code,
        name: session.name,
        hostName: session.hostName,
        role: 'participant',
      })
    }
  }, [session, sessionId])

  useEffect(() => {
    return masterAudio.subscribeDrift(setMeasuredDrift)
  }, [])

  const syncTrackWithP2PIfNeeded = async (
    track: Track,
    isPlaying: boolean,
    progressMs: number,
    updatedAt: number
  ) => {
    let playableTrack = track
    if (track.isLocalFile && !getLocalAudioUrl(track.id) && sessionId) {
      try {
        setP2pProgress(1)
        const guestId = uid || `guest-${Math.random().toString(36).slice(2, 8)}`
        const localBlobUrl = await requestLocalAudioViaWebRTC(
          sessionId,
          guestId,
          track,
          (pct) => setP2pProgress(pct)
        )
        setP2pProgress(null)
        playableTrack = { ...track, audioUrl: localBlobUrl }
      } catch (err: any) {
        setP2pProgress(null)
        showToast(err.message || 'Could not receive shared audio file from host', 'error')
        return
      }
    }

    const latest = livePlaybackRef.current
    if (latest && latest.track?.id === track.id) {
      await masterAudio.syncWithHost(
        playableTrack,
        latest.isPlaying,
        latest.progressMs,
        latest.updatedAt
      )
    } else {
      await masterAudio.syncWithHost(playableTrack, isPlaying, progressMs, updatedAt)
    }
  }

  const handleResync = async () => {
    if (livePlayback?.track) {
      await masterAudio.resyncNow(
        livePlayback.track,
        livePlayback.isPlaying,
        livePlayback.progressMs,
        livePlayback.updatedAt
      )
      showToast('Aligned to host! ⚡', 'success')
    }
  }

  const handleAdjustOffset = (delta: number) => {
    const next = syncOffset + delta
    setSyncOffset(next)
    masterAudio.setSyncOffsetMs(next)
    if (livePlayback?.track) {
      masterAudio.resyncNow(
        livePlayback.track,
        livePlayback.isPlaying,
        livePlayback.progressMs,
        livePlayback.updatedAt
      )
    }
    showToast(`Calibration offset: ${next > 0 ? `+${next}` : next}ms`, 'info')
  }

  // Real-time Audio & Playback Synchronization from Host
  useEffect(() => {
    if (!livePlayback) return

    const currentStore = usePlayerStore.getState()

    if (livePlayback.track && livePlayback.track.id !== currentStore.track?.id) {
      setTrackSilent(livePlayback.track)
    }

    if (typeof livePlayback.progressMs === 'number' && (!audioUnlocked || !livePlayback.isPlaying)) {
      const elapsed = livePlayback.isPlaying
        ? Math.max(0, getEstimatedServerTime() - livePlayback.updatedAt)
        : 0
      setProgress(livePlayback.progressMs + elapsed)
    }

    if (typeof livePlayback.isPlaying === 'boolean' && livePlayback.isPlaying !== currentStore.isPlaying) {
      usePlayerStore.setState({ isPlaying: livePlayback.isPlaying })
    }

    if (livePlayback.track) {
      if (audioUnlocked || livePlayback.track.source === 'youtube') {
        syncTrackWithP2PIfNeeded(
          livePlayback.track,
          livePlayback.isPlaying,
          livePlayback.progressMs,
          livePlayback.updatedAt
        )
      }
    }
  }, [livePlayback, audioUnlocked, setTrackSilent, setProgress])

  // Instant re-alignment when participant returns to the app from the background
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && audioUnlocked) {
        const lp = livePlaybackRef.current
        if (lp?.track) {
          syncTrackWithP2PIfNeeded(lp.track, lp.isPlaying, lp.progressMs, lp.updatedAt)
        }
      }
    }
    document.addEventListener('visibilitychange', handleVisibility)
    return () => document.removeEventListener('visibilitychange', handleVisibility)
  }, [audioUnlocked])

  // Free Hindi + Audius Search for Guest Song Suggestions
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([])
      return
    }

    const timer = setTimeout(async () => {
      setSearching(true)
      try {
        const results = await searchTracks(searchQuery)
        setSearchResults(results)
      } catch (err) {
        console.error('Track Search error:', err)
      } finally {
        setSearching(false)
      }
    }, 300)

    return () => clearTimeout(timer)
  }, [searchQuery])

  const handleUnlockAudio = () => {
    setAudioUnlocked(true)
    const track = livePlayback?.track
    if (track && (!track.isLocalFile || getLocalAudioUrl(track.id))) {
      masterAudio.unlockAudioSync(
        track,
        livePlayback.isPlaying,
        livePlayback.progressMs,
        livePlayback.updatedAt
      )
    } else {
      masterAudio.unlockAudioSync()
      if (track) {
        syncTrackWithP2PIfNeeded(
          track,
          livePlayback.isPlaying,
          livePlayback.progressMs,
          livePlayback.updatedAt
        )
      }
    }
    showToast('Audio unlocked & synchronized!', 'success')
  }

  const handleToggleMute = () => {
    const muted = masterAudio.toggleMute()
    setIsMuted(muted)
    showToast(muted ? 'Local Audio Muted' : 'Local Audio Unmuted', 'info')
  }

  const handleRequest = async (track: Track) => {
    if (!sessionId) return
    try {
      await requestSong(sessionId, track, displayName ?? 'Guest')
      setShowRequestModal(false)
      setSearchQuery('')
      showToast(`"${track.name}" requested — waiting for host approval.`, 'info')
    } catch {
      showToast('Failed to send request', 'error')
    }
  }

  const handleLeave = async () => {
    liveAudioBroadcast.stopGuestReceiver()
    masterAudio.pause()
    await leaveSession()
    navigate('/')
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 size={32} className="animate-spin text-accent" />
      </div>
    )
  }

  if (!session || session.isActive === false) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-4 p-4 text-center">
        <p className="text-xl font-bold">Room Vanished or Ended</p>
        <p className="text-muted text-sm max-w-sm">
          The host has vanished this room or it has ended.
        </p>
        <Button onClick={() => navigate('/')}>Go to Home</Button>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background pb-32 md:pb-24">
      <Header />

      {/* Mobile Audio Sync Activation Banner */}
      <div className="bg-gradient-to-r from-accent/20 via-accent/30 to-emerald-500/20 border-b border-accent/30 px-4 py-2.5">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Volume2 size={18} className="text-accent flex-shrink-0 animate-pulse" />
            <p className="text-xs sm:text-sm text-white font-medium truncate">
              {p2pProgress !== null
                ? `Receiving shared audio from host (${p2pProgress}%)…`
                : isHostLiveStream
                ? !audioUnlocked
                  ? 'Host is streaming live audio — tap Sync Sound to listen!'
                  : liveStatus === 'receiving'
                  ? 'Listening to Host Live Audio ⚡'
                  : 'Connecting to Host live audio stream…'
                : audioUnlocked
                ? `In Sync ⚡ (${syncOffset >= 0 ? `+${syncOffset}` : syncOffset}ms${
                    measuredDrift !== null
                      ? ` · Drift ${measuredDrift >= 0 ? `+${measuredDrift}` : measuredDrift}ms`
                      : ''
                  })`
                : 'Tap once to start zero-delay synced audio on this device!'}
            </p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {!audioUnlocked ? (
              <button
                onClick={handleUnlockAudio}
                className="btn-primary px-3.5 py-1.5 text-xs font-bold whitespace-nowrap shadow-lg"
              >
                Sync Sound 🎧
              </button>
            ) : (
              <>
                <button
                  onClick={handleResync}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-accent/20 hover:bg-accent/30 border border-accent/40 text-accent transition-all active:scale-95"
                  title="Snap back into zero-delay lock"
                >
                  <Zap size={13} />
                  Re-Sync ⚡
                </button>
                <button
                  onClick={() => setShowTuner((v) => !v)}
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                    showTuner ? 'bg-accent text-black border-accent' : 'bg-card border-border text-muted hover:text-white'
                  }`}
                  title="Fine-tune audio delay"
                >
                  <Sliders size={13} />
                  Tune
                </button>
                <button
                  onClick={handleToggleMute}
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                    isMuted ? 'bg-destructive/20 border-destructive/40 text-destructive' : 'bg-card border-border text-white'
                  }`}
                  title="Mute to test without audio echo"
                >
                  {isMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
                  {isMuted ? 'Muted' : 'Mute'}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Expandable Precision Delay Tuner */}
        {audioUnlocked && showTuner && (
          <div className="max-w-5xl mx-auto mt-2 pt-2 border-t border-accent/20 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-muted flex items-center gap-1.5">
              <Sliders size={13} className="text-accent" />
              Hardware Speaker Calibration:
            </span>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => handleAdjustOffset(-50)}
                className="px-2 py-1 bg-surface hover:bg-card border border-border rounded font-mono text-[11px] text-white active:scale-95"
              >
                -50ms
              </button>
              <button
                onClick={() => handleAdjustOffset(-20)}
                className="px-2 py-1 bg-surface hover:bg-card border border-border rounded font-mono text-[11px] text-white active:scale-95"
              >
                -20ms
              </button>
              <button
                onClick={() => {
                  setSyncOffset(0)
                  masterAudio.setSyncOffsetMs(0)
                  handleResync()
                }}
                className="px-2.5 py-1 bg-accent/20 border border-accent/30 rounded font-mono text-[11px] text-accent font-bold"
              >
                Reset (0ms)
              </button>
              <button
                onClick={() => handleAdjustOffset(20)}
                className="px-2 py-1 bg-surface hover:bg-card border border-border rounded font-mono text-[11px] text-white active:scale-95"
              >
                +20ms
              </button>
              <button
                onClick={() => handleAdjustOffset(50)}
                className="px-2 py-1 bg-surface hover:bg-card border border-border rounded font-mono text-[11px] text-white active:scale-95"
              >
                +50ms
              </button>
            </div>
            <p className="text-[11px] text-muted w-full sm:w-auto">
              Playback automatically phase-locks via smooth tempo adjustment with zero cuts.
            </p>
          </div>
        )}
      </div>

      <div className="max-w-5xl mx-auto px-4 py-6">
        {/* Session banner */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <div>
            <div className="flex items-center gap-2 mb-0.5">
              <h1 className="text-xl font-bold">{session.name}</h1>
              <Badge variant="online">
                <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                Live Sync
              </Badge>
            </div>
            <p className="text-sm text-muted flex items-center gap-2">
              <Crown size={13} className="text-amber-400" />
              Hosted by {session.hostName}
              <span className="text-border">·</span>
              <Users size={13} />
              {participants.filter((p) => p.isOnline).length} listening
            </p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => setShowRequestModal(true)}>
              <Search size={15} className="mr-1.5" />
              Request Song
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleLeave}
              className="text-muted hover:text-destructive"
            >
              <LogOut size={15} className="mr-1.5" />
              Leave
            </Button>
          </div>
        </div>

        {/* Prominent Mobile Start Listening Call-to-Action Card */}
        {!audioUnlocked && (
          <div
            onClick={handleUnlockAudio}
            className="mb-6 p-5 rounded-2xl bg-gradient-to-br from-accent/20 via-card to-surface border-2 border-accent/50 shadow-xl cursor-pointer hover:border-accent transition-all flex flex-col sm:flex-row items-center justify-between gap-4"
          >
            <div className="flex items-center gap-4 text-center sm:text-left">
              <div className="w-12 h-12 rounded-2xl bg-accent text-black flex items-center justify-center flex-shrink-0 shadow-lg animate-bounce">
                <Volume2 size={24} />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Tap to Start Listening</h3>
                <p className="text-xs text-muted mt-0.5">
                  Zero login required. Activates audio & locks cleanly to the host&apos;s playback.
                </p>
              </div>
            </div>
            <Button size="lg" className="w-full sm:w-auto font-bold shadow-lg">
              Sync &amp; Play Audio 🔊
            </Button>
          </div>
        )}

        {/* Tabs */}
        <div className="flex gap-1 bg-surface p-1 rounded-xl mb-6 max-w-sm">
          {(['now-playing', 'queue', 'participants'] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 py-2 px-2 rounded-lg text-xs sm:text-sm font-medium capitalize transition-all ${
                tab === t ? 'bg-card text-white shadow' : 'text-muted hover:text-white'
              }`}
            >
              {t === 'now-playing' ? 'Player' : t}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            {tab === 'now-playing' && (
              <div className="space-y-4">
                <NowPlaying variant="card" />
                <SongSuggestions
                  isHost={false}
                  onSelectTrack={handleRequest}
                  onRequestTrack={handleRequest}
                />
                <div className="card p-4 flex items-center justify-between bg-surface/50">
                  <div>
                    <p className="text-sm font-medium text-white">
                      Room Code: <span className="font-mono text-accent font-bold tracking-widest">{session.code}</span>
                    </p>
                    <p className="text-xs text-muted mt-0.5">
                      Full-length free streaming &amp; P2P audio sharing with smooth phase lock.
                    </p>
                  </div>
                </div>
              </div>
            )}
            {tab === 'queue' && (
              <div className="card p-5 space-y-4">
                <QueueList
                  requests={requests}
                  queueItems={sessionQueue}
                  isHost={false}
                  onApprove={() => {}}
                  onReject={() => {}}
                />
              </div>
            )}
            {tab === 'participants' && (
              <div className="card p-5">
                <ParticipantList participants={participants} />
              </div>
            )}
          </div>

          {/* Sidebar */}
          <div className="hidden lg:block space-y-4">
            <div className="card p-5">
              <ParticipantList participants={participants} />
            </div>
            <div className="card p-5">
              <QueueList
                requests={requests.slice(0, 4)}
                isHost={isHost}
                onApprove={async (id) => { await approveRequest(sessionId!, id) }}
                onReject={async (id) => { await rejectRequest(sessionId!, id) }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Request Song Modal */}
      <Modal
        isOpen={showRequestModal}
        onClose={() => setShowRequestModal(false)}
        title="Request a Song or YouTube Link"
        maxWidth="max-w-lg"
      >
        <div className="space-y-4">
          <Input
            placeholder="Search Hindi, Bollywood, English, or paste YouTube URL…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            icon={<Search size={16} />}
            autoFocus
          />

          {searching && (
            <div className="flex items-center justify-center py-6 text-muted text-sm gap-2">
              <Loader2 size={16} className="animate-spin text-accent" />
              Searching Hindi & Global tracks…
            </div>
          )}

          {!searching && searchQuery.length > 0 && (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {searchResults.length === 0 ? (
                <p className="text-center text-muted text-sm py-6">No results found</p>
              ) : (
                searchResults.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => handleRequest(t)}
                    className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-white/5 transition-colors text-left"
                  >
                    <img src={t.artworkUrl} alt={t.album} className="w-10 h-10 rounded-lg object-cover flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold truncate">{t.name}</p>
                      <p className="text-xs text-muted truncate">
                        {t.artist} · {formatDuration(t.durationMs)}
                      </p>
                    </div>
                    <Badge variant="muted">
                      <Send size={10} />
                      Request
                    </Badge>
                  </button>
                ))
              )}
            </div>
          )}

          {!searching && !searchQuery && (
            <div className="text-center text-muted text-sm py-6 space-y-1">
              <p>Type to search free full-length songs on Audius</p>
              <p className="text-xs text-muted">100% Free · No Login Required</p>
            </div>
          )}
        </div>
      </Modal>

      <BottomNav />
      <ToastContainer />
    </div>
  )
}
