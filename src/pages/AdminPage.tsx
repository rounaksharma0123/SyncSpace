import { useState, useEffect, useCallback } from 'react'
import {
  ShieldCheck,
  Bug,
  Headphones,
  Youtube,
  Lightbulb,
  AlertTriangle,
  CheckCircle2,
  Clock,
  RefreshCw,
  Copy,
  ExternalLink,
  Trash2,
  Users,
  Radio,
  Database,
  Lock,
  CheckSquare,
} from 'lucide-react'
import Header from '../components/layout/Header'
import Button from '../components/ui/Button'
import Input from '../components/ui/Input'
import Badge from '../components/ui/Badge'
import { ToastContainer, showToast } from '../components/ui/Toast'
import {
  fetchAdminDashboardData,
  updateFeedbackStatus,
  deleteFeedbackItem,
  setErrorResolved,
  clearResolvedErrors,
  TELEMETRY_SETUP_SQL,
  type AdminDashboardData,
  type FeedbackStatus,
} from '../services/telemetryService'

const ADMIN_PASSCODE = import.meta.env.VITE_ADMIN_PASSCODE || 'rony2026'
const PASSCODE_STORAGE_KEY = 'syncspace_admin_unlocked'

type AdminTab = 'reports' | 'errors' | 'rooms' | 'todo'

const CATEGORY_META: Record<string, { label: string; color: string; icon: typeof Bug }> = {
  bug: { label: 'Bug / Crash', color: 'text-red-400 bg-red-500/15 border-red-500/30', icon: Bug },
  audio_sync: {
    label: 'Audio / Sync',
    color: 'text-amber-400 bg-amber-500/15 border-amber-500/30',
    icon: Headphones,
  },
  youtube: {
    label: 'YouTube / Live',
    color: 'text-rose-400 bg-rose-500/15 border-rose-500/30',
    icon: Youtube,
  },
  feature: {
    label: 'Suggestion',
    color: 'text-accent bg-accent/15 border-accent/30',
    icon: Lightbulb,
  },
  other: { label: 'Other', color: 'text-muted bg-surface border-border', icon: Bug },
}

export default function AdminPage() {
  const [unlocked, setUnlocked] = useState(() => {
    try {
      return sessionStorage.getItem(PASSCODE_STORAGE_KEY) === '1'
    } catch {
      return false
    }
  })
  const [passInput, setPassInput] = useState('')
  const [passError, setPassError] = useState('')

  const [tab, setTab] = useState<AdminTab>('reports')
  const [statusFilter, setStatusFilter] = useState<'all' | FeedbackStatus>('all')
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState<AdminDashboardData>({
    feedback: [],
    errors: [],
    sessions: [],
    tablesMissing: false,
  })
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({})

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetchAdminDashboardData()
      setData(res)
    } catch {
      showToast('Failed to load insights data', 'error')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (unlocked) {
      loadData()
    }
  }, [unlocked, loadData])

  const handleUnlock = () => {
    if (passInput.trim() === ADMIN_PASSCODE) {
      try {
        sessionStorage.setItem(PASSCODE_STORAGE_KEY, '1')
      } catch {}
      setUnlocked(true)
      setPassError('')
    } else {
      setPassError('Incorrect passcode. Default passcode is rony2026.')
    }
  }

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(TELEMETRY_SETUP_SQL)
      showToast('SQL copied! Paste & Run in Supabase SQL Editor.', 'success')
    } catch {
      showToast('Copy failed — please select and copy the SQL box manually.', 'error')
    }
  }

  const handleChangeStatus = async (id: string, nextStatus: FeedbackStatus) => {
    await updateFeedbackStatus(id, nextStatus, noteDrafts[id])
    setData((prev) => ({
      ...prev,
      feedback: prev.feedback.map((f) =>
        f.id === id
          ? { ...f, status: nextStatus, admin_note: noteDrafts[id] ?? f.admin_note }
          : f
      ),
    }))
    showToast(`Marked as ${nextStatus.replace('_', ' ')}`, 'success')
  }

  const handleSaveNote = async (id: string, status: FeedbackStatus) => {
    const note = noteDrafts[id] ?? ''
    await updateFeedbackStatus(id, status, note)
    setData((prev) => ({
      ...prev,
      feedback: prev.feedback.map((f) => (f.id === id ? { ...f, admin_note: note } : f)),
    }))
    showToast('Action note saved', 'success')
  }

  const handleDeleteReport = async (id: string) => {
    await deleteFeedbackItem(id)
    setData((prev) => ({
      ...prev,
      feedback: prev.feedback.filter((f) => f.id !== id),
    }))
    showToast('Report removed', 'info')
  }

  const handleToggleErrorResolved = async (id: string, resolved: boolean) => {
    await setErrorResolved(id, resolved)
    setData((prev) => ({
      ...prev,
      errors: prev.errors.map((e) => (e.id === id ? { ...e, resolved } : e)),
    }))
  }

  const handleClearResolvedErrors = async () => {
    await clearResolvedErrors()
    setData((prev) => ({
      ...prev,
      errors: prev.errors.filter((e) => !e.resolved),
    }))
    showToast('Cleared fixed error logs', 'info')
  }

  if (!unlocked) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <div className="flex items-center justify-center min-h-[calc(100vh-64px)] px-4">
          <div className="card p-7 w-full max-w-sm space-y-5">
            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-accent/15 border border-accent/30 flex items-center justify-center mx-auto text-accent">
                <Lock size={22} />
              </div>
              <h1 className="text-xl font-bold text-white">Creator Insights Dashboard</h1>
              <p className="text-xs text-muted">
                Enter your owner passcode to see live user problems, auto-detected errors, and app activity.
              </p>
            </div>
            <div className="space-y-3">
              <Input
                type="password"
                label="Owner Passcode"
                placeholder="Enter passcode…"
                value={passInput}
                onChange={(e) => setPassInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleUnlock()}
                error={passError}
                autoFocus
              />
              <Button className="w-full" onClick={handleUnlock}>
                <ShieldCheck size={16} className="mr-1.5" />
                Open Insights
              </Button>
            </div>
          </div>
        </div>
        <ToastContainer />
      </div>
    )
  }

  const openReports = data.feedback.filter((f) => f.status !== 'resolved')
  const resolvedReports = data.feedback.filter((f) => f.status === 'resolved')
  const unresolvedErrors = data.errors.filter((e) => !e.resolved)
  const activeSessions = data.sessions.filter((s) => s.is_active)
  const totalOnlineListeners = activeSessions.reduce((acc, s) => acc + s.online_count, 0)

  const filteredFeedback =
    statusFilter === 'all'
      ? data.feedback
      : data.feedback.filter((f) => f.status === statusFilter)

  // Group open issues by category for "What needs to be done"
  const categoryBreakdown = Object.entries(
    openReports.reduce<Record<string, number>>((acc, item) => {
      acc[item.category] = (acc[item.category] || 0) + 1
      return acc
    }, {})
  ).sort((a, b) => b[1] - a[1])

  const deviceBreakdown = Object.entries(
    [...openReports, ...unresolvedErrors].reduce<Record<string, number>>((acc, item) => {
      const os = item.device_info?.os || 'Unknown'
      acc[os] = (acc[os] || 0) + 1
      return acc
    }, {})
  ).sort((a, b) => b[1] - a[1])

  return (
    <div className="min-h-screen bg-background pb-20">
      <Header />

      <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        {/* Top Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-white">SyncSpace Insights &amp; Issues</h1>
              <Badge variant="online">Owner View</Badge>
            </div>
            <p className="text-xs text-muted mt-1">
              Track user-reported problems, automatic runtime crashes, and live room usage across{' '}
              <span className="text-accent font-mono">syncspace-live.web.app</span>
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={loadData} disabled={loading}>
            <RefreshCw size={14} className={`mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Data
          </Button>
        </div>

        {/* One-time SQL setup banner if telemetry tables aren't in Supabase yet */}
        {data.tablesMissing && (
          <div className="card p-5 border-amber-400/40 bg-amber-500/10 space-y-3">
            <div className="flex items-start gap-3">
              <Database size={20} className="text-amber-400 flex-shrink-0 mt-0.5" />
              <div className="space-y-1 flex-1">
                <h2 className="text-sm font-bold text-white">
                  1-Time Setup Needed to Save All User Reports &amp; Errors in Cloud
                </h2>
                <p className="text-xs text-muted leading-relaxed">
                  Live Rooms already work! To start collecting feedback reports and automatic error logs from all users worldwide, paste &amp; run this SQL once in your Supabase SQL Editor:
                </p>
              </div>
            </div>
            <pre className="bg-background/80 border border-border rounded-xl p-3 text-[11px] font-mono text-accent overflow-x-auto max-h-44">
              {TELEMETRY_SETUP_SQL}
            </pre>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={handleCopySql}>
                <Copy size={13} className="mr-1.5" />
                Copy SQL
              </Button>
              <a
                href="https://supabase.com/dashboard/project/bfwewndqgjavuqykwosv/sql/new"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-card border border-border text-xs font-semibold text-white hover:border-accent/40"
              >
                <ExternalLink size={13} />
                Open Supabase SQL Editor
              </a>
              <Button size="sm" variant="secondary" onClick={loadData}>
                I Ran It — Check Now
              </Button>
            </div>
          </div>
        )}

        {/* Overview KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="card p-4 space-y-1">
            <p className="text-xs text-muted flex items-center gap-1.5">
              <Bug size={13} className="text-red-400" />
              Open User Problems
            </p>
            <p className="text-2xl font-extrabold text-white">{openReports.length}</p>
            <p className="text-[11px] text-muted">{resolvedReports.length} resolved</p>
          </div>
          <div className="card p-4 space-y-1">
            <p className="text-xs text-muted flex items-center gap-1.5">
              <AlertTriangle size={13} className="text-amber-400" />
              Auto-Detected Errors
            </p>
            <p className="text-2xl font-extrabold text-white">{unresolvedErrors.length}</p>
            <p className="text-[11px] text-muted">{data.errors.length} total logged</p>
          </div>
          <div className="card p-4 space-y-1">
            <p className="text-xs text-muted flex items-center gap-1.5">
              <Radio size={13} className="text-accent" />
              Live Active Rooms
            </p>
            <p className="text-2xl font-extrabold text-white">{activeSessions.length}</p>
            <p className="text-[11px] text-muted">{data.sessions.length} recent rooms</p>
          </div>
          <div className="card p-4 space-y-1">
            <p className="text-xs text-muted flex items-center gap-1.5">
              <Users size={13} className="text-blue-400" />
              Online Listeners
            </p>
            <p className="text-2xl font-extrabold text-white">{totalOnlineListeners}</p>
            <p className="text-[11px] text-muted">Connected right now</p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-1.5 bg-surface p-1.5 rounded-xl border border-border w-fit">
          {(
            [
              { id: 'reports', label: `User Reports (${data.feedback.length})` },
              { id: 'errors', label: `Auto Errors (${unresolvedErrors.length})` },
              { id: 'todo', label: `What Needs To Be Done (${openReports.length + unresolvedErrors.length})` },
              { id: 'rooms', label: `Live Rooms (${activeSessions.length})` },
            ] as { id: AdminTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                tab === t.id ? 'bg-accent text-black shadow' : 'text-muted hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* TAB 1: User Reports */}
        {tab === 'reports' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {(['all', 'open', 'in_progress', 'resolved'] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1 rounded-full text-xs font-medium border capitalize transition-colors ${
                    statusFilter === st
                      ? 'bg-accent/15 border-accent text-accent'
                      : 'bg-surface border-border text-muted hover:text-white'
                  }`}
                >
                  {st.replace('_', ' ')}
                </button>
              ))}
            </div>

            {filteredFeedback.length === 0 ? (
              <div className="card p-10 text-center text-muted text-sm space-y-2">
                <CheckCircle2 size={28} className="mx-auto text-accent opacity-60" />
                <p>No user problem reports in this view yet.</p>
                <p className="text-xs">
                  When users tap <strong>Feedback</strong> in the header or report a crash, it appears right here!
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredFeedback.map((item) => {
                  const meta = CATEGORY_META[item.category] || CATEGORY_META.other
                  const Icon = meta.icon
                  const noteVal = noteDrafts[item.id] ?? item.admin_note ?? ''
                  return (
                    <div key={item.id} className="card p-4 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${meta.color}`}
                          >
                            <Icon size={12} />
                            {meta.label}
                          </span>
                          <span className="text-xs font-semibold text-white">{item.user_name}</span>
                          <span className="text-[11px] text-muted font-mono bg-surface px-2 py-0.5 rounded border border-border">
                            {item.device_info?.label || 'Unknown Device'}
                          </span>
                          <span className="text-[11px] text-muted">{item.route}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-[11px] px-2 py-0.5 rounded-full font-semibold uppercase ${
                              item.status === 'resolved'
                                ? 'bg-green-500/15 text-green-400'
                                : item.status === 'in_progress'
                                ? 'bg-amber-500/15 text-amber-400'
                                : 'bg-red-500/15 text-red-400'
                            }`}
                          >
                            {item.status.replace('_', ' ')}
                          </span>
                          <span className="text-[11px] text-muted">
                            {new Date(item.created_at).toLocaleString()}
                          </span>
                        </div>
                      </div>

                      <p className="text-sm text-white/95 bg-surface/60 p-3 rounded-xl border border-border/60 whitespace-pre-wrap">
                        {item.message}
                      </p>

                      {/* Action note + Status actions */}
                      <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                        <input
                          type="text"
                          value={noteVal}
                          onChange={(e) =>
                            setNoteDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          placeholder="Add action note / fix plan (e.g. Fix iOS audio unlock)…"
                          className="flex-1 bg-surface border border-border focus:border-accent text-white rounded-xl px-3 py-1.5 text-xs outline-none"
                        />
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => handleSaveNote(item.id, item.status)}
                          >
                            Save Note
                          </Button>
                          {item.status !== 'in_progress' && (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => handleChangeStatus(item.id, 'in_progress')}
                            >
                              <Clock size={12} className="mr-1 text-amber-400" />
                              In Progress
                            </Button>
                          )}
                          {item.status !== 'resolved' && (
                            <Button
                              size="sm"
                              onClick={() => handleChangeStatus(item.id, 'resolved')}
                            >
                              <CheckCircle2 size={12} className="mr-1" />
                              Resolve
                            </Button>
                          )}
                          <button
                            onClick={() => handleDeleteReport(item.id)}
                            className="p-2 rounded-xl text-muted hover:text-destructive hover:bg-destructive/10 transition-colors"
                            title="Delete report"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: Auto-Detected Runtime & Audio Errors */}
        {tab === 'errors' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted">
                Crashes, playback errors, and unhandled rejections are captured automatically even if users don&apos;t file a report.
              </p>
              {data.errors.some((e) => e.resolved) && (
                <Button size="sm" variant="ghost" onClick={handleClearResolvedErrors}>
                  Clear Fixed Errors
                </Button>
              )}
            </div>

            {data.errors.length === 0 ? (
              <div className="card p-10 text-center text-muted text-sm space-y-2">
                <ShieldCheck size={28} className="mx-auto text-accent opacity-60" />
                <p>Zero runtime or audio errors recorded so far!</p>
              </div>
            ) : (
              <div className="space-y-3">
                {data.errors.map((err) => (
                  <div
                    key={err.id}
                    className={`card p-4 space-y-2 ${err.resolved ? 'opacity-55' : 'border-amber-500/30'}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={err.resolved ? 'muted' : 'online'}>{err.error_type}</Badge>
                        <span className="text-[11px] font-mono text-muted">
                          {err.device_info?.label || 'Unknown Device'}
                        </span>
                        <span className="text-[11px] text-muted">{err.route}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-muted">
                          {new Date(err.created_at).toLocaleString()}
                        </span>
                        <Button
                          size="sm"
                          variant={err.resolved ? 'ghost' : 'secondary'}
                          onClick={() => handleToggleErrorResolved(err.id, !err.resolved)}
                        >
                          {err.resolved ? 'Reopen' : 'Mark Fixed'}
                        </Button>
                      </div>
                    </div>
                    <p className="text-sm font-medium text-red-300">{err.message}</p>
                    {err.stack && (
                      <pre className="text-[10px] font-mono text-muted bg-surface p-2.5 rounded-lg overflow-x-auto max-h-28">
                        {err.stack}
                      </pre>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: What Needs To Be Done */}
        {tab === 'todo' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="card p-5 space-y-4">
              <div className="flex items-center gap-2">
                <CheckSquare size={18} className="text-accent" />
                <h3 className="font-bold text-white">Prioritized Action Checklist</h3>
              </div>

              {openReports.length === 0 && unresolvedErrors.length === 0 ? (
                <p className="text-sm text-muted py-4">
                  Everything looks healthy! No pending user bugs or errors right now.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {openReports.map((item) => (
                    <div
                      key={item.id}
                      className="p-3 rounded-xl bg-surface border border-border/70 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-accent uppercase tracking-wide">
                          {(CATEGORY_META[item.category] || CATEGORY_META.other).label} ·{' '}
                          {item.device_info?.os || 'Web'}
                        </p>
                        <p className="text-sm text-white mt-0.5">{item.message}</p>
                        {item.admin_note && (
                          <p className="text-xs text-amber-300 mt-1">Plan: {item.admin_note}</p>
                        )}
                      </div>
                      <Button
                        size="sm"
                        onClick={() => handleChangeStatus(item.id, 'resolved')}
                        className="flex-shrink-0"
                      >
                        Done
                      </Button>
                    </div>
                  ))}
                  {unresolvedErrors.slice(0, 8).map((err) => (
                    <div
                      key={err.id}
                      className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/20 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-amber-400 uppercase tracking-wide">
                          Auto Error ({err.error_type}) · {err.device_info?.os || 'Web'}
                        </p>
                        <p className="text-xs text-white/90 mt-0.5 truncate">{err.message}</p>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleToggleErrorResolved(err.id, true)}
                        className="flex-shrink-0"
                      >
                        Fix
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-5">
              <div className="card p-5 space-y-3">
                <h3 className="font-bold text-white text-sm">Top Problem Areas</h3>
                {categoryBreakdown.length === 0 ? (
                  <p className="text-xs text-muted">No open issue categories yet.</p>
                ) : (
                  <div className="space-y-2">
                    {categoryBreakdown.map(([cat, count]) => (
                      <div key={cat} className="flex items-center justify-between text-xs">
                        <span className="text-white/90">
                          {(CATEGORY_META[cat] || CATEGORY_META.other).label}
                        </span>
                        <Badge variant="accent">{count} open</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="card p-5 space-y-3">
                <h3 className="font-bold text-white text-sm">Affected Platforms</h3>
                {deviceBreakdown.length === 0 ? (
                  <p className="text-xs text-muted">No platform issues reported yet.</p>
                ) : (
                  <div className="space-y-2">
                    {deviceBreakdown.map(([os, count]) => (
                      <div key={os} className="flex items-center justify-between text-xs">
                        <span className="text-white/90">{os}</span>
                        <Badge variant="muted">{count} issue(s)</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: Live Rooms Monitor */}
        {tab === 'rooms' && (
          <div className="card p-5 space-y-3">
            <h3 className="font-bold text-white">Recent &amp; Active Listening Rooms</h3>
            {data.sessions.length === 0 ? (
              <p className="text-sm text-muted py-4">No sessions created yet.</p>
            ) : (
              <div className="divide-y divide-border/60">
                {data.sessions.map((s) => (
                  <div
                    key={s.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white text-sm">{s.name}</span>
                        <span className="font-mono text-xs text-accent bg-accent/10 px-2 py-0.5 rounded">
                          {s.code}
                        </span>
                        <Badge variant={s.is_active ? 'online' : 'muted'}>
                          {s.is_active ? 'Live' : 'Ended'}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted mt-0.5">
                        Host: {s.host_name} · Created {new Date(s.created_at).toLocaleString()}
                      </p>
                    </div>
                    <div className="text-xs text-white font-medium flex items-center gap-1.5">
                      <Users size={13} className="text-accent" />
                      {s.online_count} online / {s.total_participants} joined
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <ToastContainer />
    </div>
  )
}
