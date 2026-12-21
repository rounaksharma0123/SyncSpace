import { useState, useEffect } from 'react'
import { Bug, Headphones, Youtube, Lightbulb, Send, Loader2, CheckCircle2 } from 'lucide-react'
import Modal from './Modal'
import Button from './Button'
import Input from './Input'
import { showToast } from './Toast'
import { useAuthStore } from '../../store/authStore'
import {
  submitUserFeedback,
  getDeviceSnapshot,
  type FeedbackCategory,
} from '../../services/telemetryService'

interface FeedbackModalProps {
  isOpen: boolean
  onClose: () => void
  initialMessage?: string
  initialCategory?: FeedbackCategory
}

const CATEGORIES: { id: FeedbackCategory; label: string; icon: typeof Bug }[] = [
  { id: 'bug', label: 'Bug / Crash', icon: Bug },
  { id: 'audio_sync', label: 'Audio / Sync', icon: Headphones },
  { id: 'youtube', label: 'YouTube / Live', icon: Youtube },
  { id: 'feature', label: 'Suggestion', icon: Lightbulb },
]

export default function FeedbackModal({
  isOpen,
  onClose,
  initialMessage = '',
  initialCategory = 'bug',
}: FeedbackModalProps) {
  const { displayName, sessionId } = useAuthStore()
  const [category, setCategory] = useState<FeedbackCategory>(initialCategory)
  const [name, setName] = useState(displayName || '')
  const [message, setMessage] = useState(initialMessage)
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)

  useEffect(() => {
    if (isOpen) {
      setCategory(initialCategory)
      if (initialMessage) setMessage(initialMessage)
      if (displayName && !name) setName(displayName)
      setSent(false)
    }
  }, [isOpen, initialCategory, initialMessage, displayName])

  const device = getDeviceSnapshot()

  const handleSubmit = async () => {
    if (!message.trim()) {
      showToast('Please describe what happened or what needs improvement', 'error')
      return
    }
    setSending(true)
    try {
      await submitUserFeedback({
        userName: name.trim() || displayName || 'Listener',
        category,
        message: message.trim(),
        sessionId,
      })
      setSent(true)
      setMessage('')
      showToast('Report sent! Thank you for helping improve SyncSpace.', 'success')
      setTimeout(() => {
        onClose()
        setSent(false)
      }, 1200)
    } catch {
      showToast('Could not submit report right now.', 'error')
    } finally {
      setSending(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Report a Problem or Share Feedback"
      maxWidth="max-w-md"
    >
      {sent ? (
        <div className="py-8 text-center space-y-3">
          <CheckCircle2 size={40} className="text-accent mx-auto" />
          <h3 className="text-lg font-bold text-white">Thanks for the report!</h3>
          <p className="text-xs text-muted">
            The creator can now review this issue directly in the SyncSpace Insights dashboard.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Category selector */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted">What is this about?</label>
            <div className="grid grid-cols-2 gap-2">
              {CATEGORIES.map((c) => {
                const Icon = c.icon
                const active = category === c.id
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCategory(c.id)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-all ${
                      active
                        ? 'bg-accent/15 border-accent text-accent'
                        : 'bg-surface border-border text-muted hover:text-white'
                    }`}
                  >
                    <Icon size={14} />
                    {c.label}
                  </button>
                )
              })}
            </div>
          </div>

          <Input
            label="Your name (optional)"
            placeholder="e.g. Alex"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted">
              What problem did you face or what should we improve?
            </label>
            <textarea
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="e.g. Audio went out of sync when I locked my iPhone, or add Spotify playlist import..."
              className="w-full bg-surface border border-border focus:border-accent text-white rounded-xl px-3.5 py-2.5 text-sm outline-none resize-none placeholder:text-muted/60"
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-muted bg-surface/60 px-3 py-2 rounded-xl border border-border/60">
            <span>Auto-attached device info:</span>
            <span className="font-mono text-white/80">{device.label}</span>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="ghost" size="sm" onClick={onClose} disabled={sending}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleSubmit} disabled={sending || !message.trim()}>
              {sending ? (
                <>
                  <Loader2 size={14} className="mr-1.5 animate-spin" />
                  Sending…
                </>
              ) : (
                <>
                  <Send size={14} className="mr-1.5" />
                  Send Report
                </>
              )}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  )
}
