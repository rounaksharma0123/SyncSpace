import { getSessionOnce } from '../supabase/db'

export interface SavedRoom {
  sessionId: string
  code: string
  name: string
  hostName: string
  role: 'host' | 'participant'
  lastJoinedAt: number
}

const STORAGE_KEY = 'syncspace_room_history'

/**
 * Saves or updates a room in the local room history.
 */
export function saveRoomToHistory(room: Omit<SavedRoom, 'lastJoinedAt'>): void {
  if (typeof window === 'undefined') return
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    let list: SavedRoom[] = raw ? JSON.parse(raw) : []
    // Remove existing entry for the same sessionId
    list = list.filter((r) => r.sessionId !== room.sessionId)
    // Add to top
    list.unshift({ ...room, lastJoinedAt: Date.now() })
    // Keep at most 20 entries
    list = list.slice(0, 20)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
  } catch {}
}

/**
 * Removes a room from history (e.g. when vanished or explicitly deleted).
 */
export function removeRoomFromHistory(sessionId: string): void {
  if (typeof window === 'undefined') return
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return
    const list: SavedRoom[] = JSON.parse(raw)
    const updated = list.filter((r) => r.sessionId !== sessionId)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated))
  } catch {}
}

/**
 * Fetches saved rooms and validates them against Firebase.
 * ONLY returns rooms that are STILL existing and active (isActive !== false).
 * Automatically cleans up vanished/deleted rooms from storage.
 */
export async function getActiveRoomsHistory(): Promise<SavedRoom[]> {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const list: SavedRoom[] = JSON.parse(raw)
    if (!Array.isArray(list) || list.length === 0) return []

    const validRooms: SavedRoom[] = []
    const deadRoomIds: string[] = []

    await Promise.all(
      list.map(async (item) => {
        try {
          const live = await getSessionOnce(item.sessionId)
          if (live && live.isActive !== false) {
            validRooms.push({
              ...item,
              code: live.code || item.code,
              name: live.name || item.name,
              hostName: live.hostName || item.hostName,
            })
          } else {
            deadRoomIds.push(item.sessionId)
          }
        } catch {
          // If check fails or room not found, mark dead
          deadRoomIds.push(item.sessionId)
        }
      })
    )

    // Sort valid rooms by latest joined time
    validRooms.sort((a, b) => b.lastJoinedAt - a.lastJoinedAt)

    // Clean up dead rooms from localStorage
    if (deadRoomIds.length > 0) {
      const remaining = list.filter((r) => !deadRoomIds.includes(r.sessionId))
      localStorage.setItem(STORAGE_KEY, JSON.stringify(remaining))
    }

    return validRooms
  } catch {
    return []
  }
}
