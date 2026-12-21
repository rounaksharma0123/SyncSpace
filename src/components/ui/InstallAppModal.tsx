import { useState } from 'react'
import {
  Download,
  Smartphone,
  Laptop,
  CheckCircle2,
  ExternalLink,
  Share2,
  MoreVertical,
  PlusSquare,
  Sparkles,
  ShieldCheck,
} from 'lucide-react'
import Modal from './Modal'
import Button from './Button'
import { usePWAInstall } from '../../hooks/usePWAInstall'

interface InstallAppModalProps {
  isOpen: boolean
  onClose: () => void
}

export default function InstallAppModal({ isOpen, onClose }: InstallAppModalProps) {
  const { isInstallable, triggerInstall } = usePWAInstall()
  const [activeTab, setActiveTab] = useState<'android' | 'ios' | 'pc'>('android')

  const handleNativeInstall = async () => {
    if (isInstallable) {
      await triggerInstall()
      onClose()
    }
  }

  // Pre-configured PWABuilder URL for generating/downloading signed Android APK
  const apkBuilderUrl = `https://www.pwabuilder.com/?url=${encodeURIComponent(
    window.location.origin || 'https://syncspace-live.web.app'
  )}`

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Install SyncSpace App" maxWidth="max-w-md">
      <div className="space-y-5">
        {/* App Banner */}
        <div className="flex items-center gap-3.5 p-3.5 bg-accent/10 border border-accent/25 rounded-2xl">
          <img
            src="/icon-192.png"
            alt="SyncSpace App Icon"
            className="w-12 h-12 rounded-xl border border-accent/30 shadow-md flex-shrink-0"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h4 className="font-bold text-white text-base">SyncSpace</h4>
              <span className="text-[10px] bg-accent/20 text-accent font-semibold px-2 py-0.5 rounded-full border border-accent/30">
                v1.0 Mobile & PC
              </span>
            </div>
            <p className="text-xs text-muted mt-0.5">
              Live zero-delay synchronized music app
            </p>
          </div>
        </div>

        {/* Platform Selector Tabs */}
        <div className="grid grid-cols-3 gap-1 bg-surface p-1 rounded-xl border border-border">
          <button
            onClick={() => setActiveTab('android')}
            className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
              activeTab === 'android'
                ? 'bg-accent text-black shadow-sm'
                : 'text-muted hover:text-white'
            }`}
          >
            <Smartphone size={14} />
            Android
          </button>
          <button
            onClick={() => setActiveTab('ios')}
            className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
              activeTab === 'ios'
                ? 'bg-accent text-black shadow-sm'
                : 'text-muted hover:text-white'
            }`}
          >
            <Share2 size={14} />
            iPhone / iPad
          </button>
          <button
            onClick={() => setActiveTab('pc')}
            className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
              activeTab === 'pc'
                ? 'bg-accent text-black shadow-sm'
                : 'text-muted hover:text-white'
            }`}
          >
            <Laptop size={14} />
            PC / Mac
          </button>
        </div>

        {/* ANDROID TAB */}
        {activeTab === 'android' && (
          <div className="space-y-4">
            {/* Primary Option: Instant WebAPK Install */}
            <div className="p-4 bg-surface rounded-2xl border border-accent/30 space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-1.5 text-accent font-bold text-sm">
                    <Sparkles size={16} />
                    <span>Method 1: Direct 1-Tap Install (Recommended)</span>
                  </div>
                  <p className="text-xs text-muted mt-1 leading-relaxed">
                    Installs the official <strong>Android WebAPK</strong> directly to your home screen & app drawer.
                    No "Unknown Sources" warnings, full background audio & zero storage used.
                  </p>
                </div>
              </div>

              <Button
                onClick={handleNativeInstall}
                className="w-full flex items-center justify-center gap-2 py-2.5"
              >
                <Download size={16} />
                <span>{isInstallable ? 'Install App on Phone' : 'Add to Home Screen'}</span>
              </Button>
            </div>

            {/* Manual Chrome 3-dot guide if browser didn't auto-prompt */}
            <div className="p-3.5 bg-surface/60 rounded-xl border border-border text-xs space-y-2">
              <p className="font-semibold text-white flex items-center gap-1.5">
                <MoreVertical size={14} className="text-accent" />
                If the install prompt didn't pop up:
              </p>
              <ol className="list-decimal list-inside space-y-1 text-muted pl-1">
                <li>Tap the <strong>3 dots (⋮)</strong> at top right of Chrome or browser.</li>
                <li>Tap <strong>"Install app"</strong> or <strong>"Add to Home screen"</strong>.</li>
                <li>Tap <strong>Install</strong> — it will appear in your phone's app list!</li>
              </ol>
            </div>

            {/* Option 2: Standalone APK Package */}
            <div className="p-3.5 bg-surface/40 rounded-xl border border-border space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white flex items-center gap-1.5">
                  <ShieldCheck size={14} className="text-accent" />
                  Method 2: Standalone .APK File
                </span>
              </div>
              <p className="text-muted leading-relaxed">
                Need a standalone <code>.apk</code> file for sideloading or sharing? Generate and download the signed Android APK package via PWABuilder:
              </p>
              <a
                href={apkBuilderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs text-accent hover:underline font-semibold pt-1"
              >
                <span>Download Standalone APK Package</span>
                <ExternalLink size={12} />
              </a>
            </div>
          </div>
        )}

        {/* IOS TAB */}
        {activeTab === 'ios' && (
          <div className="space-y-3 p-4 bg-surface rounded-2xl border border-border text-xs">
            <h5 className="font-bold text-white text-sm flex items-center gap-2">
              <Share2 size={16} className="text-accent" />
              How to Install on iPhone / iPad (Safari)
            </h5>
            <ol className="space-y-2.5 text-muted list-decimal list-inside pt-1">
              <li className="leading-relaxed">
                Open <strong className="text-white">Safari</strong> and visit this page.
              </li>
              <li className="leading-relaxed">
                Tap the <strong className="text-white">Share button</strong> (square with arrow pointing up) at the bottom.
              </li>
              <li className="leading-relaxed flex items-center gap-1.5 flex-wrap">
                <span>Scroll down and tap</span>
                <span className="inline-flex items-center gap-1 font-semibold text-white bg-white/10 px-2 py-0.5 rounded">
                  <PlusSquare size={13} /> Add to Home Screen
                </span>
              </li>
              <li className="leading-relaxed">
                Tap <strong className="text-white">Add</strong> at top right. SyncSpace will open full screen like a native iOS app!
              </li>
            </ol>
          </div>
        )}

        {/* PC / MAC TAB */}
        {activeTab === 'pc' && (
          <div className="space-y-3 p-4 bg-surface rounded-2xl border border-border text-xs">
            <h5 className="font-bold text-white text-sm flex items-center gap-2">
              <Laptop size={16} className="text-accent" />
              Desktop App (Windows, Mac, Linux)
            </h5>
            <p className="text-muted leading-relaxed">
              SyncSpace runs as a native desktop window with dedicated taskbar icon and media controls.
            </p>
            <div className="p-3 bg-card rounded-xl border border-border space-y-1.5">
              <p className="font-semibold text-white">In Google Chrome or Microsoft Edge:</p>
              <p className="text-muted">
                Look for the <strong>Install icon (🖥️ or ⊕)</strong> in the right corner of your address bar, or click Chrome menu (⋮) &rarr; <strong>"Install SyncSpace"</strong>.
              </p>
            </div>
            {isInstallable && (
              <Button onClick={handleNativeInstall} className="w-full">
                Install on Desktop
              </Button>
            )}
          </div>
        )}

        {/* Features preview */}
        <div className="grid grid-cols-2 gap-2 text-[11px] text-muted pt-1">
          <div className="flex items-center gap-1.5">
            <CheckCircle2 size={13} className="text-accent" />
            <span>Full-screen (no URL bar)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <CheckCircle2 size={13} className="text-accent" />
            <span>Background audio playback</span>
          </div>
          <div className="flex items-center gap-1.5">
            <CheckCircle2 size={13} className="text-accent" />
            <span>Lock-screen media controls</span>
          </div>
          <div className="flex items-center gap-1.5">
            <CheckCircle2 size={13} className="text-accent" />
            <span>0 MB storage taken</span>
          </div>
        </div>

        <Button variant="secondary" className="w-full" onClick={onClose}>
          Close
        </Button>
      </div>
    </Modal>
  )
}
