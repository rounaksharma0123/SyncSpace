import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, Plus, Users, QrCode, ChevronRight, Music, Loader2, Globe, Upload, Copy, Wifi, ListPlus, LogOut, Trash2, Youtube, Radio, Square, Link as LinkIcon } from 'lucide-react'
import Header from '../components/layout/Header'
import BottomNav from '../components/layout/BottomNav'
import NowPlaying from '../components/player/NowPlaying'
import ParticipantList from '../components/session/ParticipantList'
import QRCodeDisplay from '../components/session/QRCodeDisplay'
import SessionCode from '../components/session/SessionCode'
import QueueList from '../components/queue/QueueList'
import SongSuggestions from '../components/player/SongSuggestions'
import Button from '../components/ui/Button'
import Input from '../components/ui/Input'
import Modal from '../components/ui/Modal'
import { ToastContainer, showToast } from '../components/ui/Toast'
import { useAuthStore } from '../store/authStore'
import { usePlayerStore } from '../store/playerStore'
import { useSession } from '../hooks/useSession'
import { useQueue } from '../hooks/useQueue'
import { usePresence } from '../hooks/usePresence'
import {
  updateSessionPlayback,
  vanishSession,
  addToSessionQueue,
  removeFromSessionQueue,
  subscribeToSessionQueue,
  getSessionOnce,
} from '../supabase/db'
import { formatDuration } from '../data/mockData'
import { searchTracks } from '../services/musicService'
import { saveRoomToHistory, removeRoomFromHistory } from '../services/roomHistoryService'
import { registerLocalAudioFile, startHostWebRTCSharing } from '../services/localAudioShare'
import { liveAudioBroadcast, isLiveAudioCaptureSupported } from '../services/liveAudioBroadcast'
import { isYouTubeUrl, resolveYouTubeTrack } from '../services/youtubeService'
import { masterAudio } from '../services/masterAudioEngine'
import type { Track, QueueItem } from '../types'

type Tab = 'player' | 'queue' | 'participants'

export default function DashboardPage() {
  const navigate = useNavigate()
  const { sessionId, isHost, createSession, approveRequest, rejectRequest } = useAuthStore()
  const { track: currentTrack, isPlaying, setTrackSilent } = usePlayerStore()

  // Live Firebase data
  const { session, participants, loading } = useSession(sessionId)
  const requests = useQueue(sessionId)

  // Register presence (marks online/offline in Firebase)
  usePresence(sessionId)

  const [tab, setTab] = useState<Tab>('player')
  const [showQR, setShowQR] = useState(false)
  const [showSearch, setShowSearch] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [loadingLocalFile, setLoadingLocalFile] = useState(false)

  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<Track[]>([])
  const [searching, setSearching] = useState(false)
  const [sessionQueue, setSessionQueue] = useState<QueueItem[]>([])
  const [showVanishModal, setShowVanishModal] = useState(false)
  const [vanishLoading, setVanishLoading] = useState(false)

  const [hostName, setHostName] = useState('')
  const [creating, setCreating] = useState(false)
  const [createLoading, setCreateLoading] = useState(false)

  // YouTube & Live Laptop Audio Broadcast state
  const [showYouTubeModal, setShowYouTubeModal] = useState(false)
  const [ytInput, setYtInput] = useState('')
  const [ytResolving, setYtResolving] = useState(false)
  const [ytResolvedTrack, setYtResolvedTrack] = useState<Track | null>(null)
  const [liveTitleInput, setLiveTitleInput] = useState('')
  const [isBroadcasting, setIsBroadcasting] = useState(() => liveAudioBroadcast.isHostBroadcasting())
  const [liveAudioLevel, setLiveAudioLevel] = useState(0)
  const [startingBroadcast, setStartingBroadcast] = useState(false)
  const pendingShareYtRef = useRef<{ url: string; title?: string } | null>(null)

  // Worldwide Public Cloud vs Local Wi-Fi Mode
  const [shareMode, setShareMode] = useState<'cloud' | 'local'>('cloud')
  const defaultPublicUrl =
    import.meta.env.VITE_PUBLIC_APP_URL || 'https://syncspace-live.web.app'
  const [customDomain, setCustomDomain] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('syncspace_custom_domain')
      if (!saved || saved === 'https://rony-7ea58.web.app') {
        localStorage.setItem('syncspace_custom_domain', defaultPublicUrl)
        return defaultPublicUrl
      }
      return saved
    } catch {
      return defaultPublicUrl
    }
  })
  const [editingDomain, setEditingDomain] = useState(false)

  // Network IP configuration for mobile QR code
  const defaultNetworkHost = import.meta.env.VITE_DEV_NETWORK_HOST || '172.20.76.100'
  const [selectedHostIp, setSelectedHostIp] = useState<string>(
    window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
      ? defaultNetworkHost
      : window.location.hostname
  )

  // 1. Start WebRTC P2P file-sharing listener so guests can download host local audio files
  useEffect(() => {
    if (!sessionId || !isHost) return
    const stopSharing = startHostWebRTCSharing(sessionId)
    return stopSharing
  }, [sessionId, isHost])

  // 2. Broadcast immediate Host state changes (play, pause, seek, track change) to Firebase
  useEffect(() => {
    if (!sessionId || !isHost) return

    const unsub = masterAudio.subscribeHostSync((state) => {
      setTrackSilent(state.track)
      updateSessionPlayback(sessionId, {
        track: state.track,
        isPlaying: state.isPlaying,
        progressMs: state.progressMs,
      }).catch(() => {})
    })

    return unsub
  }, [sessionId, isHost, setTrackSilent])

  // 3. Live heartbeat sync to Firebase (runs every 1s with exact HTML5 audio time + foreground wake)
  useEffect(() => {
    if (!sessionId || !isHost || !isPlaying || !currentTrack) return
    const interval = setInterval(() => {
      const currentMs = masterAudio.getCurrentTimeMs()
      updateSessionPlayback(sessionId, {
        track: currentTrack,
        isPlaying: true,
        progressMs: currentMs,
      }).catch(() => {})
    }, 1000)

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        const currentMs = masterAudio.getCurrentTimeMs()
        updateSessionPlayback(sessionId, {
          track: currentTrack,
          isPlaying: true,
          progressMs: currentMs,
        }).catch(() => {})
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [sessionId, isHost, isPlaying, currentTrack])

  // Auto-restore host session from localStorage if session was closed or refreshed
  useEffect(() => {
    if (!sessionId) {
      const savedHostSession = localStorage.getItem('syncspace_active_host_session')
      if (savedHostSession) {
        getSessionOnce(savedHostSession)
          .then((s) => {
            if (s && s.isActive !== false) {
              useAuthStore.setState({
                sessionId: savedHostSession,
                isHost: true,
                displayName: s.hostName || 'Host',
              })
            } else {
              localStorage.removeItem('syncspace_active_host_session')
            }
          })
          .catch(() => {})
      }
    }
  }, [sessionId])

  // Subscribe to live session queue
  useEffect(() => {
    if (!sessionId) return
    const unsub = subscribeToSessionQueue(sessionId, (items) => {
      setSessionQueue(items)
      // Keep local player store queue aligned with Firebase session queue
      usePlayerStore.getState().setQueue(items.map((i) => i.track))
    })
    return unsub
  }, [sessionId])

  // Consume queue item from Firebase when a track completes and next queued song plays
  useEffect(() => {
    if (!sessionId || !isHost) return
    const onQueueConsumed = () => {
      if (sessionQueue.length > 0) {
        removeFromSessionQueue(sessionId, sessionQueue[0].id).catch(() => {})
      }
    }
    window.addEventListener('syncspace:queue-consumed', onQueueConsumed)
    return () => window.removeEventListener('syncspace:queue-consumed', onQueueConsumed)
  }, [sessionId, isHost, sessionQueue])

  // Save room to History whenever session details are known
  useEffect(() => {
    if (session && isHost) {
      saveRoomToHistory({
        sessionId: session.id,
        code: session.code,
        name: session.name,
        hostName: session.hostName,
        role: 'host',
      })
      try {
        localStorage.setItem('syncspace_active_host_session', session.id)
      } catch {}
    }
  }, [session, isHost])

  // Show create form if not in a session
  useEffect(() => {
    if (!sessionId) setCreating(true)
    else setCreating(false)
  }, [sessionId])

  const handleCreate = async () => {
    if (!hostName.trim()) return
    setCreateLoading(true)
    try {
      const newId = await createSession(hostName.trim())
      try {
        localStorage.setItem('syncspace_active_host_session', newId)
      } catch {}
      showToast('Session created! Share the code with your friends.', 'success')
    } catch (err: any) {
      showToast(err.message ?? 'Failed to create session', 'error')
    } finally {
      setCreateLoading(false)
    }
  }

  const handleVanishRoom = async () => {
    if (!sessionId) return
    setVanishLoading(true)
    try {
      await liveAudioBroadcast.stopHostBroadcast(false)
      setIsBroadcasting(false)
      await vanishSession(sessionId)
      removeRoomFromHistory(sessionId)
      try {
        localStorage.removeItem('syncspace_active_host_session')
      } catch {}
      useAuthStore.setState({ sessionId: null, isHost: false })
      showToast('Room has been vanished permanently.', 'info')
      navigate('/')
    } catch (err: any) {
      showToast(err.message || 'Failed to vanish room', 'error')
    } finally {
      setVanishLoading(false)
      setShowVanishModal(false)
    }
  }

  const handleLeaveRoom = async () => {
    await liveAudioBroadcast.stopHostBroadcast(false)
    setIsBroadcasting(false)
    // Leave room page, but room stays 100% alive in Supabase!
    useAuthStore.setState({ sessionId: null, isHost: false })
    showToast('Left room. The room is still live and waiting for you in History!', 'info')
    navigate('/')
  }

  // Listen for live audio broadcast stop, status & volume meter
  useEffect(() => {
    const unsubStatus = liveAudioBroadcast.subscribeStatus((st) => {
      setIsBroadcasting(st === 'broadcasting')
    })
    const unsubLevel = liveAudioBroadcast.subscribeHostLevel(setLiveAudioLevel)
    const unsubStop = liveAudioBroadcast.subscribeHostStopped(() => {
      setIsBroadcasting(false)
      if (usePlayerStore.getState().track?.source === 'livestream') {
        usePlayerStore.setState({ track: null, isPlaying: false, progressMs: 0 })
        if (sessionId) {
          updateSessionPlayback(sessionId, {
            track: null,
            isPlaying: false,
            progressMs: 0,
          }).catch(() => {})
        }
      }
      showToast('Live laptop audio stream stopped.', 'info')
    })
    return () => {
      unsubStatus()
      unsubLevel()
      unsubStop()
    }
  }, [sessionId])

  // Capture shared YouTube URL from PWA Share Target or query string (?yt=... / ?url=... / ?text=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const rawUrl = params.get('yt') || params.get('url') || params.get('text') || ''
    const rawTitle = params.get('title') || undefined
    if (rawUrl && isYouTubeUrl(rawUrl)) {
      pendingShareYtRef.current = { url: rawUrl, title: rawTitle }
      window.history.replaceState({}, '', window.location.pathname)
    }
  }, [])

  // Auto-play pending shared YouTube track once host session is ready
  useEffect(() => {
    if (!sessionId || !isHost || !pendingShareYtRef.current) return
    const pending = pendingShareYtRef.current
    pendingShareYtRef.current = null
    resolveYouTubeTrack(pending.url, pending.title).then((ytTrack) => {
      if (ytTrack) {
        playSelectedTrack(ytTrack)
      }
    })
  }, [sessionId, isHost])

  // Auto-resolve YouTube link pasted inside YouTube & Live Audio modal
  useEffect(() => {
    const val = ytInput.trim()
    if (!val || !isYouTubeUrl(val)) {
      setYtResolvedTrack(null)
      setYtResolving(false)
      return
    }

    let cancelled = false
    setYtResolving(true)
    const timer = setTimeout(async () => {
      try {
        const resolved = await resolveYouTubeTrack(val)
        if (!cancelled) {
          setYtResolvedTrack(resolved)
        }
      } finally {
        if (!cancelled) setYtResolving(false)
      }
    }, 250)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [ytInput])

  // Handle Search: Free Full-Length Hindi + Audius + Pasted YouTube Link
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
      } catch (err: any) {
        showToast(err.message || 'Search failed — check connection', 'error')
      } finally {
        setSearching(false)
      }
    }, 300)

    return () => clearTimeout(timer)
  }, [searchQuery])

  const handleAddToQueue = async (track: Track) => {
    usePlayerStore.getState().addToQueue(track)
    if (sessionId) {
      await addToSessionQueue(sessionId, track, 'Host')
    }
    showToast(`"${track.name}" added to Up Next queue!`, 'success')
  }

  const handleStartLiveBroadcast = async () => {
    if (!sessionId) return
    setStartingBroadcast(true)
    try {
      const liveTrack = await liveAudioBroadcast.startHostBroadcast(
        sessionId,
        liveTitleInput.trim() || undefined
      )
      setIsBroadcasting(true)
      setLiveTitleInput(liveTrack.name)
      setShowYouTubeModal(false)

      setTrackSilent(liveTrack)
      usePlayerStore.setState({ track: liveTrack, isPlaying: true, progressMs: 0 })
      await masterAudio.playTrack(liveTrack, 0)

      await updateSessionPlayback(sessionId, {
        track: liveTrack,
        isPlaying: true,
        progressMs: 0,
      })

      showToast('Streaming live laptop audio to everyone! Keep playing YouTube.', 'success')
    } catch (err: any) {
      showToast(err.message || 'Could not start live audio broadcast', 'error')
    } finally {
      setStartingBroadcast(false)
    }
  }

  const handleStopLiveBroadcast = async () => {
    await liveAudioBroadcast.stopHostBroadcast(false)
    setIsBroadcasting(false)
    if (usePlayerStore.getState().track?.source === 'livestream') {
      usePlayerStore.setState({ track: null, isPlaying: false, progressMs: 0 })
      if (sessionId) {
        updateSessionPlayback(sessionId, {
          track: null,
          isPlaying: false,
          progressMs: 0,
        }).catch(() => {})
      }
    }
    showToast('Stopped live laptop audio broadcast.', 'info')
  }

  const handleUpdateLiveTitle = (newTitle: string) => {
    setLiveTitleInput(newTitle)
    const cur = usePlayerStore.getState().track
    if (!cur || cur.source !== 'livestream' || !sessionId) return
    const updated: Track = {
      ...cur,
      name: newTitle.trim() || 'Live YouTube / Laptop Audio',
    }
    setTrackSilent(updated)
    updateSessionPlayback(sessionId, {
      track: updated,
      isPlaying: true,
      progressMs: masterAudio.getCurrentTimeMs(),
    }).catch(() => {})
  }

  const playSelectedTrack = async (selected: Track) => {
    setShowSearch(false)
    setShowYouTubeModal(false)

    if (selected.source !== 'livestream' && liveAudioBroadcast.isHostBroadcasting()) {
      await liveAudioBroadcast.stopHostBroadcast(false)
      setIsBroadcasting(false)
    }

    setTrackSilent(selected)
    usePlayerStore.setState({ isPlaying: true, progressMs: 0 })
    showToast(`Now playing: ${selected.name}`, 'success')

    try {
      await masterAudio.playTrack(selected, 0)
    } catch (err: any) {
      showToast(err.message || 'Audio playback error', 'error')
    }

    if (sessionId) {
      updateSessionPlayback(sessionId, {
        track: selected,
        isPlaying: true,
        progressMs: masterAudio.getCurrentTimeMs(),
      }).catch(console.error)
    }
  }

  const handleLocalFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''

    setLoadingLocalFile(true)
    try {
      const localTrack = await registerLocalAudioFile(file)
      await playSelectedTrack(localTrack)
      showToast(`Sharing "${localTrack.name}" P2P with session!`, 'success')
    } catch (err: any) {
      showToast(err.message || 'Failed to read audio file', 'error')
    } finally {
      setLoadingLocalFile(false)
    }
  }

  // Calculate join URL (Worldwide Public Cloud or Local Wi-Fi)
  const port = window.location.port ? `:${window.location.port}` : ''
  const isLocalhost =
    window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  const publicCloudHost = customDomain.startsWith('http')
    ? customDomain
    : `https://${customDomain}`
  const localWifiHost = `${window.location.protocol}//${selectedHostIp}${port}`

  const currentBaseUrl = isLocalhost
    ? (shareMode === 'cloud' ? publicCloudHost : localWifiHost)
    : window.location.origin

  const joinUrl = session ? `${currentBaseUrl}/join?code=${session.code}` : ''

  const pendingCount = requests.filter((r) => r.status === 'pending').length

  // ── Create session overlay ────────────────────────────────────────────────
  if (creating) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="card p-8 w-full max-w-sm space-y-6 slide-up">
          <div className="text-center">
            <div className="w-14 h-14 rounded-2xl bg-accent/10 border border-accent/20 flex items-center justify-center mx-auto mb-4">
              <Music size={24} className="text-accent" />
            </div>
            <h1 className="text-2xl font-bold">Host a Session</h1>
            <p className="text-muted text-sm mt-1">Create a live room and invite your friends</p>
          </div>
          <div className="space-y-4">
            <Input
              label="Your name"
              placeholder="e.g. Alex"
              value={hostName}
              onChange={(e) => setHostName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
              autoFocus
            />
            <Button
              className="w-full"
              onClick={handleCreate}
              disabled={!hostName.trim() || createLoading}
            >
              {createLoading ? (
                <><Loader2 size={16} className="mr-2 animate-spin" />Creating…</>
              ) : (
                'Create Session'
              )}
            </Button>
            <Button variant="ghost" className="w-full" onClick={() => navigate('/')}>
              Back to Home
            </Button>
          </div>
        </div>
        <ToastContainer />
      </div>
    )
  }

  // ── Loading ───────────────────────────────────────────────────────────────
  if (loading || !session) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 size={32} className="animate-spin text-accent" />
      </div>
    )
  }

  // ── Dashboard ─────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-background pb-32 md:pb-24">
      <Header />
      <div className="max-w-7xl mx-auto px-4 py-6">
        {/* Session header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold">{session.name}</h1>
            <p className="text-muted text-sm flex items-center gap-2 mt-0.5">
              <Users size={14} />
              {participants.filter((p) => p.isOnline).length} of {participants.length} online
              <span className="flex items-center gap-1 text-accent text-xs">
                <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
                Live
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* Hidden Local Audio File Input */}
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              onChange={handleLocalFileChange}
              className="hidden"
            />

            {/* YouTube / Live Laptop Audio Button */}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowYouTubeModal(true)}
              className={
                isBroadcasting
                  ? 'border-red-500/60 bg-red-500/20 text-white animate-pulse'
                  : 'border-red-500/40 bg-red-500/10 hover:bg-red-500/20 text-white'
              }
            >
              {isBroadcasting ? (
                <>
                  <Radio size={15} className="mr-1.5 text-red-400 animate-ping" />
                  Live Audio On
                </>
              ) : (
                <>
                  <Youtube size={15} className="mr-1.5 text-red-400" />
                  YouTube / Live
                </>
              )}
            </Button>

            {/* Upload / Play Local MP3 Button */}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={loadingLocalFile}
              className="border-accent/30 text-white"
            >
              {loadingLocalFile ? (
                <Loader2 size={15} className="mr-1.5 animate-spin text-accent" />
              ) : (
                <Upload size={15} className="mr-1.5 text-accent" />
              )}
              {loadingLocalFile ? 'Loading MP3…' : 'Local MP3'}
            </Button>

            <Button variant="secondary" size="sm" onClick={() => setShowQR(true)}>
              <QrCode size={16} className="mr-1.5" />
              QR Code
            </Button>

            <Button size="sm" onClick={() => setShowSearch(true)}>
              <Plus size={16} className="mr-1.5" />
              Add Song
            </Button>

            <Button variant="ghost" size="sm" onClick={handleLeaveRoom} title="Leave room temporarily (stays alive in History)">
              <LogOut size={15} className="mr-1.5 text-muted" />
              Leave
            </Button>

            <Button
              variant="destructive"
              size="sm"
              onClick={() => setShowVanishModal(true)}
              className="border-destructive/40 bg-destructive/15 text-destructive hover:bg-destructive/25"
              title="Vanish this room permanently for all users"
            >
              <Trash2 size={15} className="mr-1.5" />
              Vanish Room
            </Button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 bg-surface p-1 rounded-xl mb-6 max-w-xs">
          {(['player', 'queue', 'participants'] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium capitalize transition-all ${
                tab === t ? 'bg-card text-white shadow' : 'text-muted hover:text-white'
              }`}
            >
              {t === 'queue' && pendingCount > 0 && (
                <span className="inline-flex w-4 h-4 rounded-full bg-accent text-black text-[10px] font-bold items-center justify-center mr-1">
                  {pendingCount}
                </span>
              )}
              {t}
            </button>
          ))}
        </div>

        {/* Content grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {tab === 'player' && (
              <div className="space-y-4">
                {isBroadcasting && (
                  <div className="card p-4 border-red-500/40 bg-gradient-to-r from-red-500/15 via-card to-surface space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-red-500/20 border border-red-500/40 flex items-center justify-center flex-shrink-0">
                          <Radio size={18} className="text-red-400 animate-pulse" />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-white flex items-center gap-2">
                            Live Laptop Audio Active
                            <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-red-500 text-white font-bold">
                              ON AIR
                            </span>
                          </p>
                          <p className="text-xs text-muted">
                            Keep playing YouTube or any music app on your laptop — guests hear it live!
                          </p>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={handleStopLiveBroadcast}
                        className="bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-red-300 font-semibold flex-shrink-0"
                      >
                        <Square size={13} className="mr-1.5 fill-current" />
                        Stop Broadcast
                      </Button>
                    </div>

                    {/* Live Input Signal Meter */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-muted">
                        <span>Captured Audio Level</span>
                        <span className={liveAudioLevel > 4 ? 'text-accent font-semibold' : 'text-amber-400'}>
                          {liveAudioLevel > 4 ? 'Audio Signal Flowing ⚡' : 'Waiting for sound…'}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-surface overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-accent to-emerald-400 transition-all duration-150"
                          style={{ width: `${Math.max(4, liveAudioLevel)}%` }}
                        />
                      </div>
                    </div>

                    {/* Optional Track Title Editor */}
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={liveTitleInput}
                        onChange={(e) => handleUpdateLiveTitle(e.target.value)}
                        placeholder="Label what's playing (e.g. Kesariya - YouTube)..."
                        className="flex-1 bg-surface border border-border focus:border-accent text-white rounded-xl px-3 py-1.5 text-xs outline-none"
                      />
                    </div>
                  </div>
                )}

                <NowPlaying variant="card" />
                <SongSuggestions
                  onSelectTrack={playSelectedTrack}
                  onAddToQueue={handleAddToQueue}
                  isHost={true}
                />
              </div>
            )}
            {tab === 'queue' && (
              <div className="card p-5">
                <QueueList
                  requests={requests}
                  queueItems={sessionQueue}
                  isHost={isHost}
                  onApprove={async (id, playImmediately) => {
                    const req = requests.find((r) => r.id === id)
                    await approveRequest(sessionId!, id)
                    if (req?.track) {
                      if (playImmediately || (!isPlaying && !currentTrack)) {
                        await playSelectedTrack(req.track)
                        showToast(`Playing "${req.track.name}" now!`, 'success')
                      } else {
                        // Add to player queue and Firebase session queue so it plays next!
                        usePlayerStore.getState().addToQueue(req.track)
                        await addToSessionQueue(sessionId!, req.track, req.requestedBy)
                        showToast(`"${req.track.name}" added to Up Next queue!`, 'success')
                      }
                    }
                  }}
                  onReject={async (id) => {
                    await rejectRequest(sessionId!, id)
                    showToast('Song suggestion rejected', 'info')
                  }}
                  onRemoveFromQueue={async (id, idx) => {
                    if (sessionId && !id.startsWith('local-')) {
                      await removeFromSessionQueue(sessionId, id)
                    }
                    usePlayerStore.getState().removeFromQueue(idx)
                    showToast('Removed from queue', 'info')
                  }}
                  onPlayQueueTrack={async (track, id) => {
                    await playSelectedTrack(track)
                    if (sessionId && id && !id.startsWith('local-')) {
                      await removeFromSessionQueue(sessionId, id)
                    }
                  }}
                  onAddToQueueManual={handleAddToQueue}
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
          <div className="hidden lg:block space-y-5">
            <div className="card p-5 space-y-4">
              <SessionCode code={session.code} />
              <QRCodeDisplay value={joinUrl} size={150} />
              <p className="text-[11px] text-muted text-center flex items-center justify-center gap-1">
                <Globe size={12} className="text-accent" />
                {shareMode === 'cloud' ? (
                  <span className="text-accent font-medium">Worldwide Cloud Link 🌐</span>
                ) : (
                  <>
                    Network IP: <span className="font-mono text-white">{selectedHostIp}</span>
                  </>
                )}
              </p>
            </div>
            <div className="card p-5">
              <ParticipantList participants={participants} />
            </div>
            {pendingCount > 0 && (
              <button
                onClick={() => setTab('queue')}
                className="card w-full p-4 flex items-center justify-between text-left hover:border-accent/30 transition-colors"
              >
                <div>
                  <p className="text-sm font-semibold">Song Requests</p>
                  <p className="text-xs text-muted mt-0.5">{pendingCount} pending approval</p>
                </div>
                <ChevronRight size={16} className="text-muted" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* QR Modal with Worldwide Public vs Local Wi-Fi Mode */}
      <Modal isOpen={showQR} onClose={() => setShowQR(false)} title="Invite Jam Participants" maxWidth="max-w-md">
        <div className="space-y-5">
          {/* Mode Selector */}
          <div className="flex bg-surface p-1 rounded-xl border border-border">
            <button
              onClick={() => setShareMode('cloud')}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                shareMode === 'cloud'
                  ? 'bg-accent text-black font-bold shadow'
                  : 'text-muted hover:text-white'
              }`}
            >
              <Globe size={14} />
              Worldwide (4G / 5G / Global)
            </button>
            <button
              onClick={() => setShareMode('local')}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                shareMode === 'local'
                  ? 'bg-accent text-black font-bold shadow'
                  : 'text-muted hover:text-white'
              }`}
            >
              <Wifi size={14} />
              Local Wi-Fi Only
            </button>
          </div>

          <QRCodeDisplay value={joinUrl} size={190} />
          <SessionCode code={session.code} />

          {/* Share Action */}
          <div className="space-y-2">
            <button
              onClick={() => {
                navigator.clipboard.writeText(joinUrl)
                showToast('Join link copied to clipboard!', 'success')
              }}
              className="w-full btn-primary py-2.5 text-xs font-bold flex items-center justify-center gap-2 shadow-lg"
            >
              <Copy size={14} />
              Copy {shareMode === 'cloud' ? 'Worldwide' : 'Wi-Fi'} Join Link
            </button>
            <p className="text-[11px] text-muted text-center leading-relaxed">
              {shareMode === 'cloud'
                ? 'Anyone anywhere in the world on mobile data or Wi-Fi can scan this QR or open the link to join.'
                : 'Only devices connected to the same home Wi-Fi router can open this local link.'}
            </p>
          </div>

          {shareMode === 'cloud' && (
            <div className="bg-surface p-3 rounded-xl border border-border space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs text-muted flex items-center gap-1.5 font-medium">
                  <Globe size={13} className="text-accent" />
                  Public Web Domain:
                </label>
                <button
                  onClick={() => setEditingDomain((v) => !v)}
                  className="text-[11px] text-accent hover:underline font-medium"
                >
                  {editingDomain ? 'Done' : 'Change Domain'}
                </button>
              </div>

              {editingDomain ? (
                <div className="space-y-1.5">
                  <input
                    type="text"
                    value={customDomain}
                    onChange={(e) => {
                      setCustomDomain(e.target.value)
                      try {
                        localStorage.setItem('syncspace_custom_domain', e.target.value)
                      } catch {}
                    }}
                    placeholder="e.g. syncspace.app or mysite.com"
                    className="w-full bg-card border border-border focus:border-accent text-white rounded-lg px-2.5 py-1.5 text-xs font-mono outline-none"
                  />
                  <div className="flex gap-1.5 flex-wrap">
                    {['https://syncspace-live.web.app', 'https://syncspace.app', 'https://rony-7ea58.web.app'].map((d) => (
                      <button
                        key={d}
                        onClick={() => {
                          setCustomDomain(d)
                          try {
                            localStorage.setItem('syncspace_custom_domain', d)
                          } catch {}
                        }}
                        className="text-[10px] px-2 py-0.5 bg-card/80 hover:bg-card border border-border/80 rounded text-muted hover:text-white font-mono"
                      >
                        {d.replace('https://', '')}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between text-xs bg-card/60 p-2 rounded-lg border border-border/50">
                  <span className="font-mono text-accent truncate">{publicCloudHost}</span>
                  <span className="text-[10px] text-muted ml-2">Active</span>
                </div>
              )}
            </div>
          )}

          {shareMode === 'local' && (
            <div className="bg-surface p-3 rounded-xl border border-border space-y-2">
              <label className="text-xs text-muted flex items-center gap-1.5 font-medium">
                <Globe size={13} className="text-accent" />
                Select Wi-Fi IP:
              </label>
              <div className="flex gap-1.5 flex-wrap">
                {[defaultNetworkHost, '192.168.137.1', 'localhost'].map((ip) => (
                  <button
                    key={ip}
                    onClick={() => setSelectedHostIp(ip)}
                    className={`text-xs px-2.5 py-1 rounded-lg border font-mono transition-colors ${
                      selectedHostIp === ip
                        ? 'bg-accent/20 border-accent text-accent font-bold'
                        : 'bg-card border-border text-muted hover:text-white'
                    }`}
                  >
                    {ip}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* Search Modal */}
      <Modal isOpen={showSearch} onClose={() => setShowSearch(false)} title="Add Music (Free · No Login)" maxWidth="max-w-lg">
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-accent/10 border border-accent/20">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white">Have an MP3 / Audio file on this device?</p>
              <p className="text-[11px] text-muted">Streams directly P2P to everyone in ~0-cut sync.</p>
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setShowSearch(false)
                fileInputRef.current?.click()
              }}
              className="flex-shrink-0 border-accent/40 text-accent"
            >
              <Upload size={13} className="mr-1.5" />
              Pick File
            </Button>
          </div>

          <Input
            placeholder="Search Hindi, Bollywood, or paste any YouTube URL…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            icon={<Search size={16} />}
            autoFocus
          />

          {searching && (
            <div className="flex items-center justify-center py-6 text-muted text-sm gap-2">
              <Loader2 size={16} className="animate-spin text-accent" />
              Searching Hindi, YouTube & Global tracks…
            </div>
          )}

          {!searching && searchQuery && (
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {searchResults.length === 0 ? (
                <div className="text-center text-muted text-sm py-6 space-y-1">
                  <p>No tracks found for "{searchQuery}"</p>
                  <p className="text-xs text-muted/70">Paste any YouTube link or click "Pick File" above!</p>
                </div>
              ) : (
                searchResults.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-surface hover:bg-card border border-border/50 transition-colors"
                  >
                    <img src={t.artworkUrl} alt={t.album} className="w-10 h-10 rounded-lg object-cover flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{t.name}</p>
                      <p className="text-xs text-muted truncate">{t.artist} · {formatDuration(t.durationMs)}</p>
                      {t.source === 'hindi' && (
                        <span className="text-[10px] text-accent font-medium">🇮🇳 Hindi Hit</span>
                      )}
                      {t.source === 'youtube' && (
                        <span className="text-[10px] text-red-400 font-medium">▶ YouTube Sync</span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <button
                        onClick={() => handleAddToQueue(t)}
                        className="px-2.5 py-1.5 rounded-lg bg-surface hover:bg-card border border-border text-muted hover:text-white text-xs font-semibold flex items-center gap-1"
                        title="Add to Up Next queue"
                      >
                        <ListPlus size={13} />
                        Queue
                      </button>
                      <button
                        onClick={() => playSelectedTrack(t)}
                        className="px-3 py-1.5 rounded-lg bg-accent text-black text-xs font-bold hover:bg-accent/90"
                      >
                        Play
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {!searching && !searchQuery && (
            <div className="text-center text-muted text-sm py-6 space-y-2">
              <p>Type any song title, Hindi song, artist, or mood</p>
              <p className="text-xs text-accent">
                Full-Length Streaming · Hindi Superhits & Global Catalog
              </p>
            </div>
          )}
        </div>
      </Modal>

      {/* YouTube & Live Laptop Audio Modal */}
      <Modal
        isOpen={showYouTubeModal}
        onClose={() => setShowYouTubeModal(false)}
        title="Host from YouTube or Laptop Audio"
        maxWidth="max-w-lg"
      >
        <div className="space-y-5">
          {/* Option A: Live Laptop / Tab Audio Capture (WebRTC) */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-red-500/15 via-surface to-card border border-red-500/30 space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-500/20 border border-red-500/30 flex items-center justify-center flex-shrink-0 text-red-400">
                <Radio size={20} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">
                  1. Stream Live Laptop / Tab Audio
                </h3>
                <p className="text-xs text-muted mt-0.5 leading-relaxed">
                  Playing YouTube, YouTube Music, or any player in another tab on your laptop? Broadcast its live audio directly to all listeners!
                </p>
              </div>
            </div>

            {isLiveAudioCaptureSupported() ? (
              <div className="space-y-2.5">
                <Input
                  placeholder="Optional song/mix label (e.g. YouTube Lo-Fi Mix)…"
                  value={liveTitleInput}
                  onChange={(e) => setLiveTitleInput(e.target.value)}
                />
                <div className="flex gap-2">
                  {isBroadcasting ? (
                    <Button
                      variant="destructive"
                      className="w-full bg-red-500/25 border border-red-500/40 text-red-200 font-bold"
                      onClick={handleStopLiveBroadcast}
                    >
                      <Square size={14} className="mr-2 fill-current" />
                      Stop Live Audio Broadcast
                    </Button>
                  ) : (
                    <Button
                      className="w-full font-bold bg-red-500 hover:bg-red-600 text-white border-0"
                      onClick={handleStartLiveBroadcast}
                      disabled={startingBroadcast}
                    >
                      {startingBroadcast ? (
                        <>
                          <Loader2 size={15} className="mr-2 animate-spin" />
                          Starting Live Stream…
                        </>
                      ) : (
                        <>
                          <Radio size={15} className="mr-2" />
                          Share YouTube Tab / Laptop Audio
                        </>
                      )}
                    </Button>
                  )}
                </div>
                <p className="text-[11px] text-amber-300/90 bg-amber-500/10 border border-amber-500/20 rounded-lg px-2.5 py-1.5">
                  💡 Tip: In the browser popup, select your <strong>YouTube tab</strong> (or Entire Screen) and make sure <strong>&quot;Also share tab audio&quot;</strong> is turned ON.
                </p>
              </div>
            ) : (
              <div className="text-xs text-amber-300/90 bg-amber-500/10 border border-amber-500/20 rounded-xl p-3">
                Mobile browsers cannot capture audio from other apps directly. Use <strong>Sync Any YouTube Link</strong> below — it works on both phones and laptops!
              </div>
            )}
          </div>

          {/* Option B: Paste Any YouTube Link (Laptop + Phone) */}
          <div className="p-4 rounded-2xl bg-surface border border-border space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-accent/15 border border-accent/30 flex items-center justify-center flex-shrink-0 text-accent">
                <Youtube size={20} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">
                  2. Sync Any YouTube Song Link (Laptop &amp; Phone)
                </h3>
                <p className="text-xs text-muted mt-0.5 leading-relaxed">
                  Paste any YouTube or YouTube Music link (or tap Share → SyncSpace from the YouTube app) to play and sync the exact song across everyone&apos;s devices.
                </p>
              </div>
            </div>

            <Input
              placeholder="Paste YouTube link (https://youtu.be/... or youtube.com/watch?v=...)"
              value={ytInput}
              onChange={(e) => setYtInput(e.target.value)}
              icon={<LinkIcon size={15} />}
            />

            {ytResolving && (
              <div className="flex items-center gap-2 text-xs text-muted py-2">
                <Loader2 size={14} className="animate-spin text-accent" />
                Fetching YouTube track details…
              </div>
            )}

            {!ytResolving && ytResolvedTrack && (
              <div className="p-3 rounded-xl bg-card border border-accent/30 space-y-3">
                <div className="flex items-center gap-3">
                  <img
                    src={ytResolvedTrack.artworkUrl}
                    alt={ytResolvedTrack.name}
                    className="w-14 h-10 rounded-lg object-cover flex-shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-white truncate">{ytResolvedTrack.name}</p>
                    <p className="text-xs text-muted truncate">{ytResolvedTrack.artist}</p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    className="flex-1"
                    onClick={() => {
                      handleAddToQueue(ytResolvedTrack)
                      setYtInput('')
                      setYtResolvedTrack(null)
                      setShowYouTubeModal(false)
                    }}
                  >
                    <ListPlus size={14} className="mr-1.5" />
                    Add to Queue
                  </Button>
                  <Button
                    size="sm"
                    className="flex-1 font-bold"
                    onClick={() => {
                      const t = ytResolvedTrack
                      setYtInput('')
                      setYtResolvedTrack(null)
                      playSelectedTrack(t)
                    }}
                  >
                    <Youtube size={14} className="mr-1.5" />
                    Play Now
                  </Button>
                </div>
              </div>
            )}

            {!ytResolving && ytInput.trim() && !ytResolvedTrack && (
              <p className="text-xs text-destructive">
                Could not find a valid YouTube video ID in that link. Try copying the full YouTube share URL.
              </p>
            )}
          </div>
        </div>
      </Modal>

      {/* Vanish Room Confirmation Modal */}
      <Modal
        isOpen={showVanishModal}
        onClose={() => setShowVanishModal(false)}
        title="Vanish Room Permanently?"
      >
        <div className="space-y-4">
          <p className="text-sm text-muted">
            Are you sure you want to vanish this room? All participants will be disconnected, and the room will be permanently closed.
          </p>
          <div className="p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs space-y-1">
            <p className="font-bold">⚠️ Warning: This will permanently delete the room.</p>
            <p>
              If you just want to exit temporarily, click <strong>"Leave"</strong> in the top bar so the room remains live in your Active Rooms History.
            </p>
          </div>
          <div className="flex gap-2 justify-end pt-2">
            <Button
              variant="secondary"
              onClick={() => setShowVanishModal(false)}
              disabled={vanishLoading}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleVanishRoom}
              disabled={vanishLoading}
              className="bg-destructive text-white border-destructive hover:bg-destructive/90 font-bold"
            >
              {vanishLoading ? (
                <>
                  <Loader2 size={14} className="mr-1.5 animate-spin" />
                  Vanishing…
                </>
              ) : (
                'Yes, Vanish Room'
              )}
            </Button>
          </div>
        </div>
      </Modal>

      <BottomNav />
      <ToastContainer />
    </div>
  )
}
