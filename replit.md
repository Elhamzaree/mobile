# ElhamChat

A fully-featured, secure, real-time social chat application inspired by WhatsApp/Telegram.

## Run & Operate

```bash
# Dev servers (managed by Replit workflows)
pnpm --filter @workspace/api-server run dev
pnpm --filter @workspace/chat-app run dev

# DB migration (after schema changes)
pnpm --filter @workspace/db run push

# Codegen (after changing lib/api-spec/openapi.yaml)
pnpm --filter @workspace/api-spec run codegen
```

Required env vars: `DATABASE_URL`, `SESSION_SECRET`, `DEFAULT_OBJECT_STORAGE_BUCKET_ID`, `PRIVATE_OBJECT_DIR`, `PUBLIC_OBJECT_SEARCH_PATHS`

## Stack

- **Frontend**: React + Vite, Tailwind CSS, shadcn/ui, React Query, Wouter router
- **Backend**: Express 5, Socket.io, Pino logger
- **DB**: PostgreSQL via Drizzle ORM
- **Auth**: JWT stored in localStorage as `chatsphere_token`
- **Storage**: Replit Object Storage (GCS) via presigned URLs
- **API Contract**: OpenAPI spec → Orval-generated React Query hooks + Zod schemas

## Where things live

| Area | Path |
|------|------|
| Frontend | `artifacts/chat-app/src/` |
| API server | `artifacts/api-server/src/` |
| DB schema | `lib/db/src/schema/` |
| OpenAPI spec | `lib/api-spec/openapi.yaml` |
| Generated hooks | `lib/api-client-react/src/generated/` |
| Generated Zod | `lib/api-zod/src/generated/` |

Key files: `routes/groups.ts` (group API), `contexts/SocketContext.tsx` (realtime), `pages/ChatPage.tsx` (DM chat), `pages/GroupChatPage.tsx` (group chat)

## Architecture decisions

- **QueryClient staleTime: 0** — ensures socket `setQueryData` calls always trigger re-renders
- **Direct socket listener in ChatPage** — ChatPage subscribes directly to socket `new_message` events scoped to its `friendId`, bypassing React Query cache key matching concerns; `refetchInterval: 5000` is a safety net fallback
- **Group routes bypass Orval codegen** — group API routes are called directly via fetch (not through generated hooks) to avoid running codegen for every new feature
- **Socket group rooms** — on `authenticate`, server joins user to all their `group:${id}` rooms so group messages are delivered in real-time
- **staleTime: 0 + refetchOnWindowFocus** — keeps all data fresh without needing manual invalidation everywhere

## Product

- **Auth**: Register, login, logout with rate limiting
- **DM Chat**: Real-time 1:1 messaging with text, image, video, audio, voice, document, location, reply, edit, delete
- **Stickers**: Emoji sticker panel (6 categories, 20 stickers each) in both DM and group chat; pure-emoji messages display at 2.5× size
- **Group Chat**: Create groups with friends, real-time group messaging, member list panel, sender names/avatars shown
- **Friends**: Send/accept/reject/cancel requests, block/unblock
- **Presence**: Online/offline status via Socket.io
- **Read Receipts**: Single/double checkmarks (sent/read)
- **Typing Indicators**: Real-time typing status
- **File Uploads**: Presigned GCS URLs, XHR with progress tracking
- **Dark Mode**: Indigo/violet theme

## User preferences

- App branding: ElhamChat (not ChatSphere)
- Gradient: indigo → violet (from-primary to-violet-500)

## Gotchas

- Group routes are NOT in the OpenAPI spec — call them directly with `fetch` + Bearer token
- `lib/db/src/schema/groups.ts` has 3 tables: `groupsTable`, `groupMembersTable`, `groupMessagesTable`
- Socket auth joins `user:${userId}` AND all `group:${groupId}` rooms

## Socket.io Events

**Client → Server:** `authenticate(token)`, `typing({ toUserId, isTyping })`

**Server → Client (DM):** `new_message`, `message_read`, `message_edited`, `message_deleted`, `typing`, `user_online`, `user_offline`

**Server → Client (Groups):** `new_group_message({ message })` — emitted to `group:${groupId}` room

## Routing

- `/` → chat-app (Chats + Groups tabs)
- `/chat/:friendId` → DM chat
- `/groups/:groupId` → Group chat
- `/api` → Express API server
- `/socket.io` → Socket.io WebSocket
