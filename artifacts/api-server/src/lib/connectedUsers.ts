// Shared in-memory registry of connected socket IDs per user.
// Used for offline-gating push notifications.
export const userSockets = new Map<number, Set<string>>();

export function isUserOnline(userId: number): boolean {
  const sockets = userSockets.get(userId);
  return !!(sockets && sockets.size > 0);
}
