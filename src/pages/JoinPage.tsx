import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Hash, ArrowRight, Loader2 } from 'lucide-react'
import Header from '../components/layout/Header'
import BottomNav from '../components/layout/BottomNav'
import Button from '../components/ui/Button'
import Input from '../components/ui/Input'
import QRScanner from '../components/session/QRScanner'
import { ToastContainer, showToast } from '../components/ui/Toast'
import { useAuthStore } from '../store/authStore'

type JoinMethod = 'code' | 'qr'

export default function JoinPage() {
  const navigate = useNavigate()
  const { joinSession } = useAuthStore()

  const [method, setMethod] = useState<JoinMethod>('code')
  const [code, setCode] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  // Pre-fill code from URL query param (?code=FUNK42)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const c = params.get('code')
    if (c) setCode(c.toUpperCase())
  }, [])

  const handleJoin = async () => {
    setError('')
    if (!displayName.trim()) { setError('Please enter your display name'); return }
    if (code.trim().length < 4) { setError('Please enter a valid session code (at least 4 characters)'); return }

    setLoading(true)
    try {
      const result = await joinSession(code.trim().toUpperCase(), displayName.trim())
      if (result.ok && result.sessionId) {
        showToast(`Joined session! Welcome, ${displayName}.`, 'success')
        navigate(`/session/${result.sessionId}`)
      } else {
        setError(result.error ?? 'Session not found')
      }
    } catch (err: any) {
      setError(err.message ?? 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  // Called when the QR scanner reads a code
  const handleQRResult = (scannedCode: string) => {
    setCode(scannedCode)
    setMethod('code') // switch to code tab so user can confirm + add name
    showToast(`Code scanned: ${scannedCode}`, 'success')
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <div className="flex items-center justify-center min-h-[calc(100vh-64px)] px-4 py-12">
        <div className="w-full max-w-sm space-y-6 fade-in">
          <div className="text-center space-y-2">
            <h1 className="text-3xl font-bold">Join a Session</h1>
            <p className="text-muted">Enter the code or scan the QR code</p>
          </div>

          {/* Method toggle */}
          <div className="flex gap-1 bg-surface p-1 rounded-xl">
            {(['code', 'qr'] as JoinMethod[]).map((m) => (
              <button
                key={m}
                onClick={() => setMethod(m)}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-medium transition-all ${
                  method === m ? 'bg-card text-white shadow' : 'text-muted hover:text-white'
                }`}
              >
                <Hash size={14} />
                {m === 'code' ? 'Enter Code' : 'Scan QR'}
              </button>
            ))}
          </div>

          <div className="card p-6 space-y-5">
            {method === 'code' ? (
              <>
                <Input
                  label="Your display name"
                  placeholder="e.g. Jordan"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  autoFocus
                />

                <div className="space-y-2">
                  <label className="block text-sm font-medium text-muted">Session code</label>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => {
                      setCode(e.target.value.toUpperCase().slice(0, 8))
                      setError('')
                    }}
                    onKeyDown={(e) => e.key === 'Enter' && handleJoin()}
                    placeholder="e.g. FUNK42"
                    maxLength={8}
                    className="input-field text-center text-2xl font-bold font-mono tracking-widest uppercase"
                  />
                  {error && <p className="text-destructive text-xs">{error}</p>}
                </div>

                <Button
                  className="w-full"
                  onClick={handleJoin}
                  disabled={!code || !displayName || loading}
                >
                  {loading ? (
                    <><Loader2 size={16} className="mr-2 animate-spin" />Joining…</>
                  ) : (
                    <>Join Session <ArrowRight size={16} className="ml-2" /></>
                  )}
                </Button>
              </>
            ) : (
              <QRScanner
                onResult={handleQRResult}
                onError={(err) => showToast(`Scanner error: ${err}`, 'error')}
              />
            )}
          </div>

          <p className="text-center text-sm text-muted">
            Want to host?{' '}
            <button
              onClick={() => navigate('/dashboard')}
              className="text-accent hover:underline font-medium"
            >
              Create a session
            </button>
          </p>
        </div>
      </div>

      <BottomNav />
      <ToastContainer />
    </div>
  )
}
