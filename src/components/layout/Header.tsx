import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Music2, Users, Home, LogOut, Download, MessageSquarePlus } from 'lucide-react'
import { useAuthStore } from '../../store/authStore'
import { usePWAInstall } from '../../hooks/usePWAInstall'
import InstallAppModal from '../ui/InstallAppModal'
import FeedbackModal from '../ui/FeedbackModal'

interface HeaderProps {
  showNav?: boolean
}

export default function Header({ showNav = true }: HeaderProps) {
  const location = useLocation()
  const { sessionId, leaveSession } = useAuthStore()
  const { isInstalled, isInstallable, triggerInstall } = usePWAInstall()
  const [showInstallModal, setShowInstallModal] = useState(false)
  const [showFeedbackModal, setShowFeedbackModal] = useState(false)

  const handleInstallClick = async () => {
    if (isInstallable) {
      await triggerInstall()
    }
    setShowInstallModal(true)
  }

  return (
    <header className="sticky top-0 z-40 bg-surface/80 backdrop-blur-md border-b border-border">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
        {/* Logo */}
        <Link to="/" className="flex items-center gap-2 group">
          <div className="w-8 h-8 rounded-lg bg-accent flex items-center justify-center glow-accent-sm">
            <Music2 size={16} className="text-black" />
          </div>
          <span className="font-bold text-lg text-gradient">SyncSpace</span>
        </Link>

        {/* Right side controls */}
        <div className="flex items-center gap-2">
          {/* Report Issue / Feedback button */}
          <button
            onClick={() => setShowFeedbackModal(true)}
            className="flex items-center gap-1.5 text-xs bg-surface hover:bg-card text-muted hover:text-white font-medium px-2.5 py-1.5 rounded-xl border border-border transition-all"
            title="Report a problem or suggest an improvement"
          >
            <MessageSquarePlus size={13} className="text-accent" />
            <span className="hidden sm:inline">Feedback</span>
          </button>

          {/* Install App button for Mobile & Desktop */}
          {!isInstalled && (
            <button
              onClick={handleInstallClick}
              className="flex items-center gap-1.5 text-xs bg-accent/15 hover:bg-accent text-accent hover:text-black font-semibold px-3 py-1.5 rounded-xl border border-accent/30 transition-all shadow-sm active:scale-95"
              title="Install SyncSpace as an App on Phone or PC"
            >
              <Download size={13} />
              <span className="hidden sm:inline">Install App</span>
              <span className="sm:hidden">Install</span>
            </button>
          )}

          {/* Nav */}
          {showNav && (
            <nav className="hidden md:flex items-center gap-1">
              {sessionId ? (
                <button
                  onClick={leaveSession}
                  className="flex items-center gap-2 text-sm text-muted hover:text-destructive transition-colors px-3 py-2 rounded-xl hover:bg-destructive/10"
                >
                  <LogOut size={15} />
                  Leave Session
                </button>
              ) : (
                <>
                  <NavLink to="/" icon={<Home size={15} />} label="Home" current={location.pathname} />
                  <NavLink to="/join" icon={<Users size={15} />} label="Join" current={location.pathname} />
                </>
              )}
            </nav>
          )}
        </div>
      </div>

      <InstallAppModal
        isOpen={showInstallModal}
        onClose={() => setShowInstallModal(false)}
      />
      <FeedbackModal
        isOpen={showFeedbackModal}
        onClose={() => setShowFeedbackModal(false)}
      />
    </header>
  )
}

function NavLink({
  to,
  icon,
  label,
  current,
}: {
  to: string
  icon: React.ReactNode
  label: string
  current: string
}) {
  const active = current === to
  return (
    <Link
      to={to}
      className={`flex items-center gap-1.5 text-sm px-3 py-2 rounded-xl transition-colors ${
        active ? 'text-accent bg-accent/10' : 'text-muted hover:text-white hover:bg-white/5'
      }`}
    >
      {icon}
      {label}
    </Link>
  )
}
