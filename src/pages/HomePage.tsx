import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Music2, Users, Zap, Shield, Smartphone, Globe, MessageSquarePlus, BarChart3, Share2 } from 'lucide-react'
import Header from '../components/layout/Header'
import BottomNav from '../components/layout/BottomNav'
import Button from '../components/ui/Button'
import FeedbackModal from '../components/ui/FeedbackModal'
import { ToastContainer, showToast } from '../components/ui/Toast'
import ActiveRoomsHistory from '../components/history/ActiveRoomsHistory'

const features = [
  {
    icon: Music2,
    title: '100% Free Full Audio',
    desc: 'Stream Audius tracks or share your own MP3 files in real time.',
    color: 'text-accent',
    bg: 'bg-accent/10',
  },
  {
    icon: Users,
    title: 'Collaborative Queue',
    desc: 'Participants suggest songs. The host approves them.',
    color: 'text-blue-400',
    bg: 'bg-blue-400/10',
  },
  {
    icon: Zap,
    title: 'Zero-Cut Phase Sync',
    desc: 'Smooth tempo lock keeps phones and speakers synchronized.',
    color: 'text-amber-400',
    bg: 'bg-amber-400/10',
  },
  {
    icon: Shield,
    title: 'No Login Required',
    desc: 'Join and listen instantly with zero subscriptions or API keys.',
    color: 'text-purple-400',
    bg: 'bg-purple-400/10',
  },
  {
    icon: Smartphone,
    title: 'Mobile-First',
    desc: 'Works on phones, tablets, and desktops.',
    color: 'text-pink-400',
    bg: 'bg-pink-400/10',
  },
  {
    icon: Globe,
    title: 'QR Joining',
    desc: 'Scan a QR code to join instantly — no app required.',
    color: 'text-cyan-400',
    bg: 'bg-cyan-400/10',
  },
]

export default function HomePage() {
  const [showFeedback, setShowFeedback] = useState(false)

  const handleShareApp = async () => {
    const shareUrl = 'https://syncspace-live.web.app'
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'SyncSpace — Listen Together',
          text: 'Join my SyncSpace music room and listen in real-time sync!',
          url: shareUrl,
        })
        return
      } catch {}
    }
    try {
      await navigator.clipboard.writeText(shareUrl)
      showToast('App link copied: https://syncspace-live.web.app', 'success')
    } catch {
      showToast('Share link: https://syncspace-live.web.app', 'info')
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />

      {/* Hero */}
      <section className="relative overflow-hidden pt-16 pb-24 px-4">
        {/* Background glow */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-96 h-96 bg-accent/10 rounded-full blur-3xl" />
          <div className="absolute top-1/3 left-1/4 w-64 h-64 bg-purple-500/5 rounded-full blur-3xl" />
        </div>

        <div className="relative max-w-4xl mx-auto text-center space-y-8 fade-in">
          {/* Badge */}
          <div className="inline-flex items-center gap-2 bg-accent/10 border border-accent/20 rounded-full px-4 py-2 text-sm text-accent">
            <span className="w-1.5 h-1.5 bg-accent rounded-full animate-pulse" />
            100% Free · No Account or Premium Required
          </div>

          {/* Heading */}
          <h1 className="text-5xl md:text-7xl font-extrabold leading-tight">
            Listen{' '}
            <span className="text-gradient">Together</span>,{' '}
            <br className="hidden md:block" />
            Everywhere
          </h1>

          <p className="text-lg md:text-xl text-muted max-w-2xl mx-auto leading-relaxed">
            SyncSpace lets one host play free online music or share local MP3 files while everyone else listens 
            together in tight sync — on any device, anywhere in the world.
          </p>

          {/* CTA Buttons */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link to="/dashboard">
              <Button size="lg" className="w-full sm:w-auto">
                <Music2 size={18} className="mr-2" />
                Host a Session
              </Button>
            </Link>
            <Link to="/join">
              <Button size="lg" variant="secondary" className="w-full sm:w-auto">
                <Users size={18} className="mr-2" />
                Join a Session
              </Button>
            </Link>
          </div>

          {/* Active Rooms History */}
          <div className="pt-2">
            <ActiveRoomsHistory />
          </div>

          {/* Preview card */}
          <div className="mt-12 max-w-sm mx-auto card p-5 space-y-4 glow-accent-sm text-left">
            <div className="flex items-center gap-3">
              <div className="w-14 h-14 rounded-xl overflow-hidden">
                <img
                  src="https://picsum.photos/seed/blinding/300/300"
                  alt="Album"
                  className="w-full h-full object-cover"
                />
              </div>
              <div>
                <p className="font-bold">Blinding Lights</p>
                <p className="text-sm text-muted">The Weeknd</p>
              </div>
              <div className="ml-auto flex items-end gap-0.5">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="eq-bar w-1 rounded-full bg-accent" style={{ animationDelay: `${i * 0.15}s` }} />
                ))}
              </div>
            </div>
            {/* Progress */}
            <div className="space-y-1">
              <div className="h-1.5 bg-border rounded-full overflow-hidden">
                <div className="w-2/5 h-full shimmer rounded-full" />
              </div>
              <div className="flex justify-between text-xs text-muted">
                <span>1:21</span>
                <span>3:20</span>
              </div>
            </div>
            <div className="flex items-center justify-between text-xs text-muted">
              <span className="flex items-center gap-1">
                <Users size={12} />
                5 listening
              </span>
              <span className="text-accent font-mono font-bold">FUNK42</span>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="px-4 pb-24 max-w-6xl mx-auto">
        <h2 className="text-3xl font-bold text-center mb-12">
          Everything you need to{' '}
          <span className="text-gradient">sync up</span>
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {features.map(({ icon: Icon, title, desc, color, bg }) => (
            <div key={title} className="card p-6 space-y-3 hover:border-white/10 transition-colors">
              <div className={`w-10 h-10 rounded-xl ${bg} flex items-center justify-center`}>
                <Icon size={20} className={color} />
              </div>
              <h3 className="font-semibold text-white">{title}</h3>
              <p className="text-sm text-muted">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border px-4 py-8 pb-24 md:pb-10 text-center text-xs text-muted space-y-3">
        <p>SyncSpace — Real-time synced audio across laptops, Android &amp; iPhone with zero login required.</p>
        <div className="flex flex-wrap items-center justify-center gap-4 text-xs">
          <button
            onClick={handleShareApp}
            className="inline-flex items-center gap-1.5 text-accent hover:underline font-medium"
          >
            <Share2 size={13} />
            Share App Link
          </button>
          <button
            onClick={() => setShowFeedback(true)}
            className="inline-flex items-center gap-1.5 text-white/80 hover:text-white hover:underline font-medium"
          >
            <MessageSquarePlus size={13} className="text-accent" />
            Report a Problem / Feedback
          </button>
          <Link
            to="/admin"
            className="inline-flex items-center gap-1.5 text-muted hover:text-white hover:underline"
          >
            <BarChart3 size={13} />
            Creator Insights
          </Link>
        </div>
      </footer>

      <FeedbackModal isOpen={showFeedback} onClose={() => setShowFeedback(false)} />
      <BottomNav />
      <ToastContainer />
    </div>
  )
}
