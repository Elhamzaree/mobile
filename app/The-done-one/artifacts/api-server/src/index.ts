import { createServer } from "http";
import { Server as SocketIOServer } from "socket.io";
import app from "./app";
import { logger } from "./lib/logger";
import { verifyToken } from "./lib/auth";
import { db, usersTable, groupMembersTable, groupsTable, statusesTable, callsTable } from "@workspace/db";
import { eq, lt } from "drizzle-orm";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error("PORT environment variable is required but was not provided.");
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const httpServer = createServer(app);

const io = new SocketIOServer(httpServer, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
  },
  path: "/api/socket.io",
  pingInterval: 10000,
  pingTimeout: 30000,
  connectTimeout: 30000,
  transports: ["polling", "websocket"],
  allowUpgrades: true,
});

// Make io accessible to route handlers
app.set("io", io);

// Track connected users: userId -> Set of socket IDs
const userSockets = new Map<number, Set<string>>();

// Track active calls: callId -> metadata
const activeCalls = new Map<string, {
  callerId: number;
  receiverId: number;
  type: string;
  startedAt: Date | null;
}>();

io.on("connection", (socket) => {
  let authenticatedUserId: number | null = null;

  socket.on("authenticate", async (token: string) => {
    try {
      const payload = verifyToken(token);
      authenticatedUserId = payload.userId;

      // Join user room
      socket.join(`user:${authenticatedUserId}`);

      // Join all group rooms the user belongs to
      const memberships = await db
        .select({ groupId: groupMembersTable.groupId })
        .from(groupMembersTable)
        .where(eq(groupMembersTable.userId, authenticatedUserId));

      for (const { groupId } of memberships) {
        socket.join(`group:${groupId}`);
      }

      // Track socket
      if (!userSockets.has(authenticatedUserId)) {
        userSockets.set(authenticatedUserId, new Set());
      }
      userSockets.get(authenticatedUserId)!.add(socket.id);

      // Mark user online in DB
      await db
        .update(usersTable)
        .set({ isOnline: true })
        .where(eq(usersTable.id, authenticatedUserId));

      // Notify friends of online status
      socket.broadcast.emit("user_online", { userId: authenticatedUserId });

      logger.info({ userId: authenticatedUserId }, "Socket authenticated");
    } catch {
      logger.warn("Socket authentication failed");
      socket.disconnect();
    }
  });

  socket.on("typing", (data: { toUserId: number; isTyping: boolean }) => {
    if (!authenticatedUserId) return;
    io.to(`user:${data.toUserId}`).emit("typing", {
      userId: authenticatedUserId,
      isTyping: data.isTyping,
    });
  });

  socket.on("stop_typing", (data: { toUserId: number }) => {
    if (!authenticatedUserId) return;
    io.to(`user:${data.toUserId}`).emit("typing", {
      userId: authenticatedUserId,
      isTyping: false,
    });
  });

  // ── Call signaling ──────────────────────────────────────────────────────
  socket.on("call:initiate", async (data: {
    to: number; callId: string; type: string;
    offer: object; callerInfo: { userId: number; displayName: string; avatarUrl?: string | null };
  }) => {
    if (!authenticatedUserId) return;
    activeCalls.set(data.callId, {
      callerId: authenticatedUserId,
      receiverId: data.to,
      type: data.type,
      startedAt: null,
    });
    try {
      await db.insert(callsTable).values({
        callId: data.callId,
        callerId: authenticatedUserId,
        receiverId: data.to,
        type: data.type,
        status: "missed",
      }).onConflictDoNothing();
    } catch {}
    io.to(`user:${data.to}`).emit("call:incoming", {
      callId: data.callId,
      from: authenticatedUserId,
      type: data.type,
      offer: data.offer,
      callerInfo: data.callerInfo,
    });
  });

  socket.on("call:accept", async (data: { to: number; callId: string; answer: object }) => {
    if (!authenticatedUserId) return;
    const call = activeCalls.get(data.callId);
    if (call) {
      call.startedAt = new Date();
      try {
        await db.update(callsTable).set({ status: "ongoing", startedAt: new Date() })
          .where(eq(callsTable.callId, data.callId));
      } catch {}
    }
    io.to(`user:${data.to}`).emit("call:accepted", {
      callId: data.callId,
      answer: data.answer,
    });
  });

  socket.on("call:reject", async (data: { to: number; callId: string }) => {
    if (!authenticatedUserId) return;
    try {
      await db.update(callsTable).set({ status: "rejected", endedAt: new Date() })
        .where(eq(callsTable.callId, data.callId));
    } catch {}
    activeCalls.delete(data.callId);
    io.to(`user:${data.to}`).emit("call:rejected", { callId: data.callId });
  });

  socket.on("call:end", async (data: { to: number; callId: string }) => {
    if (!authenticatedUserId) return;
    const call = activeCalls.get(data.callId);
    const endedAt = new Date();
    const duration = call?.startedAt ? Math.floor((endedAt.getTime() - call.startedAt.getTime()) / 1000) : 0;
    const status = call?.startedAt ? "completed" : "missed";
    try {
      await db.update(callsTable).set({ status, endedAt, duration })
        .where(eq(callsTable.callId, data.callId));
    } catch {}
    activeCalls.delete(data.callId);
    io.to(`user:${data.to}`).emit("call:ended", { callId: data.callId });
  });

  socket.on("call:ice", (data: { to: number; callId: string; candidate: object }) => {
    if (!authenticatedUserId) return;
    io.to(`user:${data.to}`).emit("call:ice", {
      callId: data.callId,
      candidate: data.candidate,
    });
  });

  socket.on("call:busy", async (data: { to: number; callId: string }) => {
    if (!authenticatedUserId) return;
    try {
      await db.update(callsTable).set({ status: "missed", endedAt: new Date() })
        .where(eq(callsTable.callId, data.callId));
    } catch {}
    activeCalls.delete(data.callId);
    io.to(`user:${data.to}`).emit("call:busy", { callId: data.callId });
  });

  socket.on("disconnect", async () => {
    if (!authenticatedUserId) return;

    const sockets = userSockets.get(authenticatedUserId);
    if (sockets) {
      sockets.delete(socket.id);
      if (sockets.size === 0) {
        userSockets.delete(authenticatedUserId);

        // Mark offline
        await db
          .update(usersTable)
          .set({ isOnline: false, lastSeen: new Date() })
          .where(eq(usersTable.id, authenticatedUserId));

        socket.broadcast.emit("user_offline", { userId: authenticatedUserId });
        logger.info({ userId: authenticatedUserId }, "User went offline");
      }
    }
  });
});

// ─── Announcement Group Init ─────────────────────────────────────────────────
async function initAnnouncementGroup() {
  try {
    let groupId: number;

    const [existing] = await db
      .select({ id: groupsTable.id })
      .from(groupsTable)
      .where(eq(groupsTable.isAnnouncement, true))
      .limit(1);

    if (existing) {
      groupId = existing.id;
      logger.info({ groupId }, "Announcement group already exists");
    } else {
      // Find the first admin user to be the creator
      const [admin] = await db
        .select({ id: usersTable.id })
        .from(usersTable)
        .where(eq(usersTable.role, "admin"))
        .limit(1);
      if (!admin) { logger.warn("No admin user found; skipping announcement group creation"); return; }

      const [group] = await db.insert(groupsTable).values({
        name: "📢 Announcements",
        description: "Official announcements from the admin. Only admins can post here.",
        isAnnouncement: true,
        createdBy: admin.id,
      }).returning();

      groupId = group.id;
      logger.info({ groupId }, "Announcement group created");
    }

    // Ensure EVERY existing user is a member (safe to re-run; onConflictDoNothing skips duplicates)
    const allUsers = await db.select({ id: usersTable.id, role: usersTable.role }).from(usersTable);
    if (allUsers.length > 0) {
      await db
        .insert(groupMembersTable)
        .values(allUsers.map((u) => ({ groupId, userId: u.id, role: u.role === "admin" ? "admin" : "member" })))
        .onConflictDoNothing();
      logger.info({ groupId, count: allUsers.length }, "Synced all users into announcement group");
    }
  } catch (err) {
    logger.error({ err }, "Failed to init announcement group");
  }
}

// ─── Status Cleanup Cron ────────────────────────────────────────────────────
async function cleanupExpiredStatuses() {
  try {
    await db.delete(statusesTable).where(lt(statusesTable.expiresAt, new Date()));
    logger.debug("Expired statuses cleaned up");
  } catch (err) {
    logger.error({ err }, "Failed to clean up expired statuses");
  }
}

// Run on startup, then every hour
cleanupExpiredStatuses();
setInterval(cleanupExpiredStatuses, 60 * 60 * 1000);

// Init announcement group on startup
initAnnouncementGroup();

httpServer.listen(port, (err?: Error) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }
  logger.info({ port }, "Server listening");
});
