import { Link, useLocation } from 'react-router-dom'
import { Home, Users, Music2, QrCode } from 'lucide-react'

export default function BottomNav() {
  const location = useLocation()

  const links = [
    { to: '/', icon: Home, label: 'Home' },
    { to: '/join', icon: QrCode, label: 'Join' },
    { to: '/dashboard', icon: Music2, label: 'Host' },
    { to: '/session/demo', icon: Users, label: 'Listen' },
  ]

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface/90 backdrop-blur-md border-t border-border">
      <div className="flex">
        {links.map(({ to, icon: Icon, label }) => {
          const active = location.pathname === to || (to !== '/' && location.pathname.startsWith(to))
          return (
            <Link
              key={to}
              to={to}
              className={`flex-1 flex flex-col items-center gap-1 py-3 transition-colors ${
                active ? 'text-accent' : 'text-muted'
              }`}
            >
              <Icon size={20} />
              <span className="text-[10px] font-medium">{label}</span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
