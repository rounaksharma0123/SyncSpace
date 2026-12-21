interface AvatarProps {
  src?: string
  name?: string | null
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

const SIZES = {
  sm: 'w-7 h-7 text-xs',
  md: 'w-9 h-9 text-sm',
  lg: 'w-12 h-12 text-base',
}

function getInitials(rawName?: string | null) {
  const name = (rawName || 'Guest').trim() || 'Guest'
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0] || '')
    .join('')
    .toUpperCase() || 'G'
}

function getColor(rawName?: string | null) {
  const name = (rawName || 'Guest').trim() || 'Guest'
  const colors = [
    'from-violet-500 to-purple-600',
    'from-blue-500 to-cyan-600',
    'from-green-500 to-emerald-600',
    'from-orange-500 to-amber-600',
    'from-pink-500 to-rose-600',
    'from-accent to-emerald-600',
  ]
  const charCode = name.charCodeAt(0) || 0
  const idx = Math.abs(charCode) % colors.length
  return colors[idx]
}

export default function Avatar({ src, name, size = 'md', className = '' }: AvatarProps) {
  const safeName = (name || 'Guest').trim() || 'Guest'
  return (
    <div
      className={`${SIZES[size]} rounded-full flex-shrink-0 overflow-hidden flex items-center justify-center bg-gradient-to-br ${getColor(safeName)} font-bold text-white ${className}`}
    >
      {src ? (
        <img src={src} alt={safeName} className="w-full h-full object-cover" onError={(e) => {
          (e.target as HTMLImageElement).style.display = 'none'
        }} />
      ) : (
        getInitials(safeName)
      )}
    </div>
  )
}
