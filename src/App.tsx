import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import HomePage from './pages/HomePage'
import DashboardPage from './pages/DashboardPage'
import JoinPage from './pages/JoinPage'
import ParticipantPage from './pages/ParticipantPage'
import AdminPage from './pages/AdminPage'
import { useAuthStore } from './store/authStore'
import GlobalAudioHost from './components/player/GlobalAudioHost'
import ErrorBoundary from './components/ui/ErrorBoundary'
import { initGlobalErrorTracking } from './services/telemetryService'

export default function App() {
  const init = useAuthStore((s) => s.init)

  useEffect(() => {
    init().catch(console.error)
    initGlobalErrorTracking()
  }, [init])

  return (
    <ErrorBoundary>
      <BrowserRouter>
        {/* Permanent Global Audio Host: Never unmounts on tab or page change */}
        <GlobalAudioHost />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/join" element={<JoinPage />} />
          <Route path="/session/:id" element={<ParticipantPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  )
}
