import { supabase } from '../supabase/config'
import { getCurrentUid } from '../supabase/auth'

export type FeedbackCategory = 'bug' | 'audio_sync' | 'youtube' | 'feature' | 'other'
export type FeedbackSeverity = 'high' | 'medium' | 'low'
export type FeedbackStatus = 'open' | 'in_progress' | 'resolved'

export interface DeviceSnapshot {
  os: string
  browser: string
  isPWA: boolean
  label: string
  screen: string
  appVersion: string
}

export interface FeedbackReport {
  id: string
  user_id: string
  user_name: string
  category: FeedbackCategory
  severity: FeedbackSeverity
  message: string
  device_info: DeviceSnapshot
  route: string
  session_id: string | null
  status: FeedbackStatus
  admin_note: string | null
  created_at: string
}

export interface AppErrorLog {
  id: string
  user_id: string
  error_type: string
  message: string
  stack: string | null
  device_info: DeviceSnapshot
  route: string
  session_id: string | null
  resolved: boolean
  created_at: string
}

export interface LiveSessionSummary {
  id: string
  code: string
  name: string
  host_name: string
  is_active: boolean
  created_at: string
  online_count: number
  total_participants: number
}

export interface AdminDashboardData {
  feedback: FeedbackReport[]
  errors: AppErrorLog[]
  sessions: LiveSessionSummary[]
  tablesMissing: boolean
}

export const TELEMETRY_SETUP_SQL = `-- SyncSpace User Feedback & Error Tracking Tables
create table if not exists public.app_feedback (
  id uuid primary key default uuid_generate_v4(),
  user_id text not null,
  user_name text default 'Anonymous',
  category text default 'bug',
  severity text default 'medium',
  message text not null,
  device_info jsonb,
  route text,
  session_id text,
  status text default 'open',
  admin_note text,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create table if not exists public.app_errors (
  id uuid primary key default uuid_generate_v4(),
  user_id text not null,
  error_type text default 'runtime',
  message text not null,
  stack text,
  device_info jsonb,
  route text,
  session_id text,
  resolved boolean default false,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.app_feedback enable row level security;
alter table public.app_errors enable row level security;

create policy "Allow all feedback ops" on public.app_feedback for all using (true) with check (true);
create policy "Allow all error log ops" on public.app_errors for all using (true) with check (true);`

const APP_VERSION = '1.2.0'
const recentErrorMap = new Map<string, number>()
let errorCountThisSession = 0
let globalTrackingInitialized = false

export function getDeviceSnapshot(): DeviceSnapshot {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') {
    return {
      os: 'Unknown',
      browser: 'Unknown',
      isPWA: false,
      label: 'Unknown',
      screen: '0x0',
      appVersion: APP_VERSION,
    }
  }

  const ua = navigator.userAgent || ''
  let os = 'Desktop'
  if (/Android/i.test(ua)) os = 'Android'
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS'
  else if (/Windows/i.test(ua)) os = 'Windows'
  else if (/Mac OS X/i.test(ua)) os = 'macOS'
  else if (/Linux/i.test(ua)) os = 'Linux'

  let browser = 'Browser'
  if (/Edg\//i.test(ua)) browser = 'Edge'
  else if (/SamsungBrowser/i.test(ua)) browser = 'Samsung Internet'
  else if (/Chrome|CriOS/i.test(ua)) browser = 'Chrome'
  else if (/Firefox|FxiOS/i.test(ua)) browser = 'Firefox'
  else if (/Safari/i.test(ua)) browser = 'Safari'

  const isPWA =
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    (navigator as any).standalone === true

  return {
    os,
    browser,
    isPWA,
    label: `${os} · ${browser}${isPWA ? ' · App' : ''}`,
    screen: `${window.innerWidth}x${window.innerHeight}`,
    appVersion: APP_VERSION,
  }
}

function isMissingTableError(error: any): boolean {
  if (!error) return false
  const msg = String(error.message || '')
  const code = String(error.code || '')
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    msg.includes('Could not find the table') ||
    msg.includes('does not exist')
  )
}

function saveLocalFeedbackBackup(entry: Omit<FeedbackReport, 'id' | 'created_at'>) {
  try {
    const key = 'syncspace_local_feedback_backup'
    const raw = localStorage.getItem(key)
    const list: FeedbackReport[] = raw ? JSON.parse(raw) : []
    list.unshift({
      ...entry,
      id: `local-${Date.now()}`,
      created_at: new Date().toISOString(),
    })
    localStorage.setItem(key, JSON.stringify(list.slice(0, 30)))
  } catch {}
}

export async function submitUserFeedback(params: {
  userName?: string
  category: FeedbackCategory
  severity?: FeedbackSeverity
  message: string
  sessionId?: string | null
}): Promise<{ ok: boolean; syncedToCloud: boolean }> {
  const uid = getCurrentUid()
  const payload = {
    user_id: uid,
    user_name: (params.userName || '').trim() || 'Listener',
    category: params.category,
    severity: params.severity || (params.category === 'bug' || params.category === 'audio_sync' ? 'high' : 'medium'),
    message: params.message.trim(),
    device_info: getDeviceSnapshot(),
    route: typeof window !== 'undefined' ? window.location.pathname : '/',
    session_id: params.sessionId || null,
    status: 'open' as FeedbackStatus,
    admin_note: null,
  }

  try {
    const { error } = await supabase.from('app_feedback').insert(payload)
    if (error) {
      if (isMissingTableError(error)) {
        saveLocalFeedbackBackup(payload)
        return { ok: true, syncedToCloud: false }
      }
      throw error
    }
    return { ok: true, syncedToCloud: true }
  } catch {
    saveLocalFeedbackBackup(payload)
    return { ok: true, syncedToCloud: false }
  }
}

export async function reportAutoError(
  errorType: string,
  message: string,
  stack?: string,
  sessionId?: string | null
): Promise<void> {
  if (!message || typeof window === 'undefined') return

  // Ignore benign noisy browser messages
  if (
    message.includes('ResizeObserver loop') ||
    message === 'Script error.' ||
    message.includes('AbortError')
  ) {
    return
  }

  if (errorCountThisSession >= 12) return

  const key = `${errorType}:${message.slice(0, 100)}`
  const now = Date.now()
  const lastSeen = recentErrorMap.get(key) || 0
  if (now - lastSeen < 30000) return

  recentErrorMap.set(key, now)
  errorCountThisSession++

  try {
    const uid = getCurrentUid()
    await supabase.from('app_errors').insert({
      user_id: uid,
      error_type: errorType,
      message: message.slice(0, 500),
      stack: stack ? stack.slice(0, 1500) : null,
      device_info: getDeviceSnapshot(),
      route: window.location.pathname,
      session_id: sessionId || null,
      resolved: false,
    })
  } catch {
    // Telemetry must never disrupt playback or throw
  }
}

export function initGlobalErrorTracking() {
  if (typeof window === 'undefined' || globalTrackingInitialized) return
  globalTrackingInitialized = true

  window.addEventListener('error', (event) => {
    const msg = event.message || event.error?.message || 'Uncaught window error'
    const stack = event.error?.stack || `${event.filename}:${event.lineno}:${event.colno}`
    reportAutoError('runtime_error', msg, stack)
  })

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason
    const msg =
      typeof reason === 'string'
        ? reason
        : reason?.message || 'Unhandled promise rejection'
    const stack = reason?.stack || undefined
    reportAutoError('promise_rejection', msg, stack)
  })
}

export async function fetchAdminDashboardData(): Promise<AdminDashboardData> {
  let feedback: FeedbackReport[] = []
  let errors: AppErrorLog[] = []
  let sessions: LiveSessionSummary[] = []
  let tablesMissing = false

  const [fbRes, errRes, sessRes, partRes] = await Promise.all([
    supabase
      .from('app_feedback')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('app_errors')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('sessions')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(30),
    supabase.from('participants').select('session_id, is_online'),
  ])

  if (isMissingTableError(fbRes.error) || isMissingTableError(errRes.error)) {
    tablesMissing = true
  }

  if (Array.isArray(fbRes.data)) {
    feedback = fbRes.data as FeedbackReport[]
  }
  if (Array.isArray(errRes.data)) {
    errors = errRes.data as AppErrorLog[]
  }

  // Merge any local backup feedback if cloud table wasn't ready yet
  try {
    const rawLocal = localStorage.getItem('syncspace_local_feedback_backup')
    if (rawLocal) {
      const localList: FeedbackReport[] = JSON.parse(rawLocal)
      if (tablesMissing && Array.isArray(localList)) {
        feedback = [...localList, ...feedback]
      }
    }
  } catch {}

  const partCounts = new Map<string, { online: number; total: number }>()
  if (Array.isArray(partRes.data)) {
    for (const p of partRes.data) {
      const cur = partCounts.get(p.session_id) || { online: 0, total: 0 }
      cur.total++
      if (p.is_online) cur.online++
      partCounts.set(p.session_id, cur)
    }
  }

  if (Array.isArray(sessRes.data)) {
    sessions = sessRes.data.map((s: any) => {
      const counts = partCounts.get(s.id) || { online: 0, total: 0 }
      return {
        id: s.id,
        code: s.code,
        name: s.name,
        host_name: s.host_name,
        is_active: s.is_active,
        created_at: s.created_at,
        online_count: counts.online,
        total_participants: counts.total,
      }
    })
  }

  return { feedback, errors, sessions, tablesMissing }
}

export async function updateFeedbackStatus(
  id: string,
  status: FeedbackStatus,
  adminNote?: string
): Promise<void> {
  if (id.startsWith('local-')) return
  const updatePayload: Record<string, any> = { status }
  if (adminNote !== undefined) {
    updatePayload.admin_note = adminNote
  }
  await supabase.from('app_feedback').update(updatePayload).eq('id', id)
}

export async function deleteFeedbackItem(id: string): Promise<void> {
  if (id.startsWith('local-')) return
  await supabase.from('app_feedback').delete().eq('id', id)
}

export async function setErrorResolved(id: string, resolved: boolean): Promise<void> {
  await supabase.from('app_errors').update({ resolved }).eq('id', id)
}

export async function clearResolvedErrors(): Promise<void> {
  await supabase.from('app_errors').delete().eq('resolved', true)
}
