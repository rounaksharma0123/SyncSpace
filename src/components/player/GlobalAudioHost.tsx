import { useEffect, useRef } from 'react'
import { masterAudio } from '../../services/masterAudioEngine'
import { usePlayerStore } from '../../store/playerStore'

/**
 * Global Audio Host
 * Stays permanently mounted in App.tsx.
 * Keeps both the HTML5 Audio element and the persistent YouTube IFrame container
 * mounted so switching tabs or routes never interrupts or reloads playback.
 */
export default function GlobalAudioHost() {
  const track = usePlayerStore((s) => s.track)
  const wrapperRef = useRef<HTMLDivElement | null>(null)
  const isYouTube = track?.source === 'youtube' && Boolean(track?.youtubeId)

  useEffect(() => {
    masterAudio.initPlayer().catch(() => {})
  }, [])

  // Align the persistent YouTube IFrame seamlessly into #syncspace-yt-slot when visible,
  // or dock it cleanly as a compact mini-player in the corner when browsing Queue/Participants.
  useEffect(() => {
    const el = wrapperRef.current
    if (!el) return

    if (!isYouTube) {
      el.style.left = '-9999px'
      el.style.top = '-9999px'
      el.style.right = 'auto'
      el.style.bottom = 'auto'
      el.style.width = '200px'
      el.style.height = '112px'
      el.style.opacity = '0.001'
      el.style.pointerEvents = 'none'
      return
    }

    let rafId = 0
    const syncPosition = () => {
      const slot = document.getElementById('syncspace-yt-slot')
      if (slot) {
        const rect = slot.getBoundingClientRect()
        if (rect.width > 20 && rect.height > 20) {
          el.style.left = `${Math.round(rect.left)}px`
          el.style.top = `${Math.round(rect.top)}px`
          el.style.right = 'auto'
          el.style.bottom = 'auto'
          el.style.width = `${Math.round(rect.width)}px`
          el.style.height = `${Math.round(rect.height)}px`
          el.style.borderRadius = '16px'
          el.style.opacity = '1'
          el.style.pointerEvents = 'auto'
          el.style.zIndex = '25'
          rafId = requestAnimationFrame(syncPosition)
          return
        }
      }

      // Dock as floating bottom-right mini-player when on Queue / Participants tabs
      el.style.left = 'auto'
      el.style.top = 'auto'
      el.style.right = '16px'
      el.style.bottom = '84px'
      el.style.width = '184px'
      el.style.height = '104px'
      el.style.borderRadius = '12px'
      el.style.opacity = '1'
      el.style.pointerEvents = 'auto'
      el.style.zIndex = '35'

      rafId = requestAnimationFrame(syncPosition)
    }

    rafId = requestAnimationFrame(syncPosition)
    return () => cancelAnimationFrame(rafId)
  }, [isYouTube])

  return (
    <div
      ref={wrapperRef}
      id="syncspace-yt-portal-wrapper"
      style={{
        position: 'fixed',
        left: '-9999px',
        top: '-9999px',
        width: '200px',
        height: '112px',
        opacity: 0.001,
        overflow: 'hidden',
        backgroundColor: '#000',
        boxShadow: isYouTube ? '0 12px 35px rgba(0, 0, 0, 0.7)' : 'none',
        border: isYouTube ? '1px solid rgba(255, 255, 255, 0.14)' : 'none',
      }}
    >
      <div id="syncspace-yt-iframe-target" className="w-full h-full" />
    </div>
  )
}
