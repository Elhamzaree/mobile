---
name: ElhamChat Mobile Architecture
description: Key decisions for the Expo mobile app — backend reuse, auth, socket, routing
---

## Backend
- All API calls go to `https://${EXPO_PUBLIC_DOMAIN}` (same Express backend, port 8080)
- Socket.IO path: `/api/socket.io` — must set this `path` option in socket.io-client
- Auth: JWT Bearer token stored in AsyncStorage under key `elhamchat_token`

## API Client
- `setBaseUrl` and `setAuthTokenGetter` from `@workspace/api-client-react` wired in AuthContext
- `setBaseUrl` called at module level (outside component) in AuthContext.tsx
- `setAuthTokenGetter` called in useEffect whenever token changes

## Routing
- Auth guard in `RootLayoutNav` via `AuthGate` component using `useSegments()`
- Unauthenticated → `/(auth)/login`, authenticated from auth → `/(tabs)/chats`
- `app/(tabs)/index.tsx` redirects to `/(tabs)/chats` (tabs: chats, status, calls, profile)
- Stack routes outside tabs: `chat/[friendId]`, `group/[groupId]`, `friends`

## Dependencies added to artifacts/mobile
- `socket.io-client@^4.8.3` (installed via `cd artifacts/mobile && pnpm add`)

**Why:** socket.io-client must be installed in the artifact dir, not workspace root (pnpm workspace root check blocks it)

## Status/Stories
- Reuses existing `/api/statuses/*` backend endpoints (24h expiry already handled server-side)
- No Supabase needed for stories — backend already supports it
