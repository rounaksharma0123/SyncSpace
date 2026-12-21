# SyncSpace

A real-time, multi-device collaborative music listening app built with **React**, **TypeScript**, **Vite**, **Tailwind CSS**, **Supabase Realtime**, and **WebRTC**.

Host a live room in one click and let anyone join via QR code or 6-character room code — no login or paid music subscription required.

---

## Live Application

- **App URL:** [https://syncspace-live.web.app](https://syncspace-live.web.app)
- **Creator Insights & Issue Tracker:** `/admin`

---

## Features

### Playback & Audio Sources
- **Hindi & Global Streaming:** Built-in Hindi/Bollywood catalog plus global Audius search and trending tracks.
- **YouTube Link Sync (Laptop & Mobile):** Paste any YouTube / YouTube Music link (or share directly from the Android YouTube app via PWA Share Target) to play and sync across all listeners using the YouTube IFrame Player API.
- **Live Laptop / Tab Audio Broadcast (WebRTC):** Capture live audio from another YouTube tab, Spotify, or media player on your desktop (`getDisplayMedia`) and stream stereo Opus audio (`128 kbps`) peer-to-peer to all room participants.
- **Local MP3 P2P Sharing:** Select an audio file from your device and transfer it peer-to-peer over a WebRTC `RTCDataChannel` to connected listeners.

### Real-Time Synchronization
- **Zero-Cut Phase Lock:** Smooth `playbackRate` micro-nudging (`0.96x` – `1.04x` for HTML5 audio, `0.95x` – `1.05x` for YouTube) keeps phones and laptops aligned without mid-song audio cuts.
- **Server Clock Calibration & Delay Tuner:** Estimates clock offset via Supabase response headers and lets participants fine-tune per-device speaker calibration (`ms` offset + manual Re-Sync).
- **Mobile Background & Lock-Screen Controls:** Integrates the Media Session API and Screen Wake Lock API for reliable mobile listening.

### Room Collaboration & Insights
- **Collaborative Up Next Queue:** Guests request songs or YouTube links; the host approves tracks into **Up Next** or plays them immediately.
- **Installable PWA:** Supports 1-tap home screen / desktop installation, offline fallback shell, and Android Share Target.
- **Feedback & Auto Error Telemetry:** Built-in **Feedback** modal, React `ErrorBoundary`, global crash/audio error logging, and an owner `/admin` dashboard to monitor live rooms, user reports, and action items.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 18, TypeScript, Vite 5, Tailwind CSS |
| **State Management** | Zustand |
| **Backend & Realtime** | Supabase (PostgreSQL, Anonymous Auth, Realtime `postgres_changes` & Broadcast channels) |
| **Peer-to-Peer Audio** | WebRTC (`RTCPeerConnection`, `RTCDataChannel`, `getDisplayMedia`) |
| **Video/Audio Sync** | HTML5 Audio, YouTube IFrame Player API, `noembed.com` oEmbed |
| **Hosting & PWA** | Firebase Hosting, Service Worker, Web App Manifest, `html5-qrcode`, `qrcode.react` |

---

## Project Structure

```text
SyncSpace/
├── public/
│   ├── favicon.svg
│   ├── icon-192.png / icon-512.png
│   ├── manifest.json                 # PWA manifest & Android YouTube share_target
│   └── sw.js                         # Network-first service worker
├── supabase/
│   └── schema.sql                    # Complete PostgreSQL schema, RLS & Realtime setup
├── src/
│   ├── components/
│   │   ├── history/
│   │   │   └── ActiveRoomsHistory.tsx
│   │   ├── layout/
│   │   │   ├── BottomNav.tsx
│   │   │   └── Header.tsx
│   │   ├── player/
│   │   │   ├── GlobalAudioHost.tsx   # Persistent audio + docked YouTube iframe wrapper
│   │   │   ├── NowPlaying.tsx
│   │   │   ├── PlayerControls.tsx
│   │   │   ├── ProgressBar.tsx
│   │   │   ├── SongSuggestions.tsx
│   │   │   └── VolumeControl.tsx
│   │   ├── queue/
│   │   │   └── QueueList.tsx
│   │   ├── session/
│   │   │   ├── ParticipantList.tsx
│   │   │   ├── QRCodeDisplay.tsx
│   │   │   ├── QRScanner.tsx
│   │   │   └── SessionCode.tsx
│   │   └── ui/
│   │       ├── Avatar.tsx
│   │       ├── Badge.tsx
│   │       ├── Button.tsx
│   │       ├── ErrorBoundary.tsx
│   │       ├── FeedbackModal.tsx
│   │       ├── Input.tsx
│   │       ├── InstallAppModal.tsx
│   │       ├── Modal.tsx
│   │       └── Toast.tsx
│   ├── hooks/
│   │   ├── usePlayback.ts
│   │   ├── usePresence.ts
│   │   ├── usePWAInstall.ts
│   │   ├── useQueue.ts
│   │   └── useSession.ts
│   ├── pages/
│   │   ├── HomePage.tsx              # Landing page & active rooms history
│   │   ├── DashboardPage.tsx         # Host player, live audio broadcast & QR sharing
│   │   ├── JoinPage.tsx              # Join via room code or camera QR scanner
│   │   ├── ParticipantPage.tsx       # Listener view with mobile sync & song requests
│   │   └── AdminPage.tsx             # Owner insights dashboard (/admin)
│   ├── services/
│   │   ├── liveAudioBroadcast.ts     # WebRTC live laptop/tab audio streaming
│   │   ├── localAudioShare.ts        # WebRTC P2P local MP3 file transfer
│   │   ├── masterAudioEngine.ts      # Unified HTML5, YouTube & Live Stream engine
│   │   ├── musicService.ts           # Hindi catalog & Audius API integration
│   │   ├── roomHistoryService.ts     # Local active room history
│   │   ├── telemetryService.ts       # User feedback & automatic error telemetry
│   │   └── youtubeService.ts         # YouTube ID parser, oEmbed & IFrame API loader
│   ├── store/
│   │   ├── authStore.ts
│   │   └── playerStore.ts
│   ├── supabase/
│   │   ├── auth.ts
│   │   ├── config.ts
│   │   └── db.ts
│   ├── types/
│   │   └── index.ts
│   ├── App.tsx
│   └── main.tsx
├── .env.example
├── firebase.json
├── package.json
└── vite.config.ts
```

---

## Local Development Setup

### 1. Prerequisites
- **Node.js** `18+`
- A free **[Supabase](https://supabase.com)** project

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env.local` and fill in your Supabase credentials:

```bash
cp .env.example .env.local
```

| Variable | Description |
|---|---|
| `VITE_SUPABASE_URL` | Your Supabase Project URL |
| `VITE_SUPABASE_ANON_KEY` | Your Supabase Publishable / `anon` key |
| `VITE_PUBLIC_APP_URL` | Public URL used inside generated QR join links |
| `VITE_DEV_NETWORK_HOST` | Local Wi-Fi IP for testing on mobile devices |
| `VITE_ADMIN_PASSCODE` | Passcode for the `/admin` Creator Insights dashboard |

### 4. Set Up Supabase Database & Auth
1. In your Supabase Dashboard, go to **Authentication -> Sign In / Providers** and enable **Anonymous Sign-Ins**.
2. Open **SQL Editor -> New query**, paste the contents of [`supabase/schema.sql`](./supabase/schema.sql), and run it.

### 5. Run Locally
```bash
npm run dev
```
Open `http://127.0.0.1:5173` in your browser.

---

## Build & Deployment

```bash
# Typecheck and create production build in dist/
npm run build

# Deploy to Firebase Hosting
npx firebase deploy --only hosting
```
