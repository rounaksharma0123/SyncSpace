interface BadgeProps {
  children: React.ReactNode
  variant?: 'accent' | 'muted' | 'destructive' | 'online'
  className?: string
}

export default function Badge({ children, variant = 'muted', className = '' }: BadgeProps) {
  const variants = {
    accent: 'bg-accent/20 text-accent border border-accent/30',
    muted: 'bg-white/5 text-muted border border-border',
    destructive: 'bg-destructive/20 text-destructive border border-destructive/30',
    online: 'bg-green-500/20 text-green-400 border border-green-500/30',
  }
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${variants[variant]} ${className}`}>
      {children}
    </span>
  )
}
