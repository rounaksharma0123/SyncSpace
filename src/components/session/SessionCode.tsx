import { useState } from 'react'
import { Copy, Check } from 'lucide-react'

interface SessionCodeProps {
  code: string
}

export default function SessionCode({ code }: SessionCodeProps) {
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Fallback: select text
    }
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <p className="text-sm text-muted">Session code</p>
      <div className="flex items-center gap-3">
        <div className="flex gap-1.5">
          {code.split('').map((char, i) => (
            <div
              key={i}
              className="w-10 h-12 bg-card border border-border rounded-xl flex items-center justify-center text-xl font-bold font-mono text-accent shadow-inner"
            >
              {char}
            </div>
          ))}
        </div>
        <button
          onClick={copy}
          className="p-2 rounded-xl bg-card border border-border text-muted hover:text-accent hover:border-accent/50 transition-all"
          title="Copy code"
        >
          {copied ? <Check size={16} className="text-accent" /> : <Copy size={16} />}
        </button>
      </div>
    </div>
  )
}
