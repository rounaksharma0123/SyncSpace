/**
 * sessionStore.ts — DEPRECATED in Stage 2.
 * All session state now lives in authStore.ts (Zustand) and
 * useSession / useQueue hooks (Firebase Realtime Database).
 *
 * This file is kept as an empty re-export to avoid breaking
 * any stale imports during the transition.
 */
export { useAuthStore as useSessionStore } from './authStore'
