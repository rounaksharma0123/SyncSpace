import { useEffect, useState } from 'react'
import { CheckCircle, XCircle, Info } from 'lucide-react'
import type { Toast } from '../../types'

interface ToastProps {
  toast: Toast
  onDismiss: (id: string) => void
}

function ToastItem({ toast, onDismiss }: ToastProps) {
  useEffect(() => {
    const t = setTimeout(() => onDismiss(toast.id), 3500)
    return () => clearTimeout(t)
  }, [toast.id, onDismiss])

  const icons = {
    success: <CheckCircle size={16} className="text-accent" />,
    error: <XCircle size={16} className="text-destructive" />,
    info: <Info size={16} className="text-blue-400" />,
  }

  const borders = {
    success: 'border-accent/30',
    error: 'border-destructive/30',
    info: 'border-blue-400/30',
  }

  return (
    <div
      className={`flex items-center gap-3 bg-card border ${borders[toast.type]} rounded-xl px-4 py-3 shadow-xl fade-in`}
    >
      {icons[toast.type]}
      <span className="text-sm text-white">{toast.message}</span>
      <button
        onClick={() => onDismiss(toast.id)}
        className="ml-2 text-muted hover:text-white transition-colors"
      >
        ×
      </button>
    </div>
  )
}

// Simple global toast state (for Stage 1)
let _toasts: Toast[] = []
let _listeners: Array<(t: Toast[]) => void> = []

function notify(listeners: typeof _listeners, toasts: Toast[]) {
  listeners.forEach((l) => l([...toasts]))
}

export function showToast(message: string, type: Toast['type'] = 'info') {
  const t: Toast = { id: `toast-${Date.now()}`, message, type }
  _toasts = [t, ..._toasts].slice(0, 4)
  notify(_listeners, _toasts)
}

export function ToastContainer() {
  const [toasts, setToasts] = useState<Toast[]>([])

  useEffect(() => {
    _listeners.push(setToasts)
    return () => {
      _listeners = _listeners.filter((l) => l !== setToasts)
    }
  }, [])

  const dismiss = (id: string) => {
    _toasts = _toasts.filter((t) => t.id !== id)
    setToasts([..._toasts])
  }

  if (!toasts.length) return null

  return (
    <div className="fixed bottom-6 right-4 z-50 flex flex-col gap-2 max-w-sm">
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} onDismiss={dismiss} />
      ))}
    </div>
  )
}
