import { useState, useEffect, useRef, useCallback } from "react";
import { X, Eye, Trash2, ChevronLeft, ChevronRight, Send, VolumeX, Volume2 } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { useAuth } from "@/contexts/AuthContext";
import { useSocket } from "@/contexts/SocketContext";
import type { StatusGroup, StatusItem } from "./StatusBar";

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? "/api";
function getToken() { return localStorage.getItem("chatsphere_token") ?? ""; }

function getMediaUrl(path: string) {
  if (!path) return "";
  if (path.startsWith("http")) return path;
  const clean = path.replace(/^\/objects\//, "");
  return `${API_BASE}/storage/objects/${clean}`;
}

const QUICK_EMOJIS = ["❤️", "😂", "😮", "😢", "🔥", "👏"];
const STATUS_DURATION_MS = 5000;

interface StatusViewerProps {
  groups: StatusGroup[];
  myStatuses: StatusItem[];
  initialUserIndex: number;
  isMine?: boolean;
  onClose: () => void;
  onStatusDeleted?: () => void;
}

interface ViewerInfo {
  id: number;
  displayName: string;
  avatarUrl: string | null;
  username: string;
  viewedAt: string;
}

export function StatusViewer({ groups, myStatuses, initialUserIndex, isMine = false, onClose, onStatusDeleted }: StatusViewerProps) {
  const { user } = useAuth();
  const { socket } = useSocket();
  const [userIdx, setUserIdx] = useState(isMine ? -1 : initialUserIndex);
  const [statusIdx, setStatusIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reply, setReply] = useState("");
  const [sendingReply, setSendingReply] = useState(false);
  const [muted, setMuted] = useState(false);
  const [showViewers, setShowViewers] = useState(false);
  const [viewers, setViewers] = useState<ViewerInfo[]>([]);
  const [reacted, setReacted] = useState<string | null>(null);
  const [floatingEmoji, setFloatingEmoji] = useState<string | null>(null);
  const [viewCounts, setViewCounts] = useState<Record<number, number>>(() => {
    const map: Record<number, number> = {};
    for (const s of myStatuses) map[s.id] = s.viewCount;
    for (const g of groups) for (const s of g.items) map[s.id] = s.viewCount;
    return map;
  });
  const videoRef = useRef<HTMLVideoElement>(null);
  const progressIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const viewTrackedRef = useRef<Set<number>>(new Set());
  const startXRef = useRef<number | null>(null);

  const isMyView = userIdx === -1;
  const currentItems: StatusItem[] = isMyView ? myStatuses : (groups[userIdx]?.items ?? []);
  const currentUser = isMyView
    ? { id: user?.id ?? 0, displayName: "My Status", avatarUrl: user?.avatarUrl ?? null, username: user?.username ?? "" }
    : groups[userIdx]?.user;
  const currentStatus = currentItems[statusIdx];

  const isOwnStatus = isMyView || (currentStatus?.userId === user?.id);

  // Listen for real-time view count updates on own statuses
  useEffect(() => {
    if (!socket) return;
    const handler = ({ statusId, viewCount }: { statusId: number; viewCount?: number }) => {
      setViewCounts((prev) => ({
        ...prev,
        [statusId]: viewCount !== undefined ? viewCount : (prev[statusId] ?? 0) + 1,
      }));
    };
    socket.on("status:viewed", handler);
    return () => { socket.off("status:viewed", handler); };
  }, [socket]);

  const trackView = useCallback(async (statusId: number) => {
    if (viewTrackedRef.current.has(statusId)) return;
    if (isMyView) return;
    viewTrackedRef.current.add(statusId);
    try {
      await fetch(`${API_BASE}/statuses/${statusId}/view`, {
        method: "POST",
        headers: { Authorization: `Bearer ${getToken()}` },
      });
    } catch { /* silent */ }
  }, [isMyView]);

  // Track view when status changes
  useEffect(() => {
    if (currentStatus) trackView(currentStatus.id);
  }, [currentStatus, trackView]);

  const advance = useCallback(() => {
    if (statusIdx < currentItems.length - 1) {
      setStatusIdx((i) => i + 1);
      setProgress(0);
    } else if (!isMyView && userIdx < groups.length - 1) {
      setUserIdx((i) => i + 1);
      setStatusIdx(0);
      setProgress(0);
    } else {
      onClose();
    }
  }, [statusIdx, currentItems.length, isMyView, userIdx, groups.length, onClose]);

  const goBack = useCallback(() => {
    if (statusIdx > 0) {
      setStatusIdx((i) => i - 1);
      setProgress(0);
    } else if (!isMyView && userIdx > 0) {
      setUserIdx((i) => i - 1);
      setStatusIdx(0);
      setProgress(0);
    }
  }, [statusIdx, isMyView, userIdx]);

  // Progress timer
  useEffect(() => {
    if (!currentStatus) return;
    setProgress(0);
    if (currentStatus.type === "video") return; // video controls its own progress via onEnded

    if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
    if (paused) return;

    const step = 100 / (STATUS_DURATION_MS / 100);
    progressIntervalRef.current = setInterval(() => {
      setProgress((p) => {
        if (p + step >= 100) {
          clearInterval(progressIntervalRef.current!);
          setTimeout(advance, 50);
          return 100;
        }
        return p + step;
      });
    }, 100);
    return () => { if (progressIntervalRef.current) clearInterval(progressIntervalRef.current); };
  }, [statusIdx, userIdx, paused, currentStatus]);

  const handleVideoEnded = () => advance();

  const sendReaction = async (emoji: string) => {
    if (!currentStatus) return;
    setReacted(emoji);
    setFloatingEmoji(emoji);
    setTimeout(() => setFloatingEmoji(null), 1500);
    try {
      await fetch(`${API_BASE}/statuses/${currentStatus.id}/react`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
        body: JSON.stringify({ emoji }),
      });
    } catch { /* silent */ }
  };

  const deleteStatus = async () => {
    if (!currentStatus) return;
    try {
      await fetch(`${API_BASE}/statuses/${currentStatus.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      onStatusDeleted?.();
      onClose();
    } catch { /* silent */ }
  };

  const sendStatusReply = async () => {
    if (!reply.trim() || !currentStatus || isOwnStatus) return;
    setSendingReply(true);
    try {
      const res = await fetch(`${API_BASE}/messages/${currentUser.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
        body: JSON.stringify({ content: `↩ Status reply: ${reply.trim()}`, messageType: "text" }),
      });
      if (res.ok) {
        setReply("");
      }
    } catch { /* silent */ } finally {
      setSendingReply(false);
    }
  };

  const fetchViewers = async () => {
    if (!currentStatus) return;
    setShowViewers(true);
    try {
      const res = await fetch(`${API_BASE}/statuses/${currentStatus.id}/views`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      if (res.ok) setViewers(await res.json());
    } catch { /* silent */ }
  };

  // Touch swipe for prev/next user
  const onTouchStart = (e: React.TouchEvent) => {
    startXRef.current = e.touches[0].clientX;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (startXRef.current === null) return;
    const dx = e.changedTouches[0].clientX - startXRef.current;
    if (Math.abs(dx) > 60) {
      if (dx < 0) advance(); else goBack();
    }
    startXRef.current = null;
  };

  if (!currentStatus || !currentUser) {
    onClose();
    return null;
  }

  const progressForBar = (idx: number) => {
    if (idx < statusIdx) return 100;
    if (idx === statusIdx) return progress;
    return 0;
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black flex flex-col"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      {/* Progress bars */}
      <div className="absolute top-0 left-0 right-0 z-20 flex gap-1 px-2 pt-2">
        {currentItems.map((_, i) => (
          <div key={i} className="flex-1 h-[3px] rounded-full bg-white/30 overflow-hidden">
            <div
              className="h-full bg-white rounded-full transition-none"
              style={{ width: `${progressForBar(i)}%` }}
            />
          </div>
        ))}
      </div>

      {/* Top bar */}
      <div className="absolute top-5 left-0 right-0 z-20 flex items-center gap-3 px-3 pt-2">
        <div className="w-9 h-9 rounded-full overflow-hidden border-2 border-white/60 flex-shrink-0">
          {currentUser.avatarUrl ? (
            <img src={currentUser.avatarUrl} alt="" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full bg-primary/60 flex items-center justify-center">
              <span className="text-white font-bold text-sm">{currentUser.displayName[0]?.toUpperCase()}</span>
            </div>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-white font-semibold text-sm leading-tight">{isMyView ? "My Status" : currentUser.displayName}</p>
          <p className="text-white/60 text-xs">{formatDistanceToNow(new Date(currentStatus.createdAt), { addSuffix: true })}</p>
        </div>
        {currentStatus.type === "video" && (
          <button onClick={() => setMuted((m) => !m)} className="w-8 h-8 flex items-center justify-center text-white/80">
            {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>
        )}
        <button onClick={onClose} className="w-8 h-8 flex items-center justify-center text-white/80">
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Status content */}
      <div
        className="flex-1 flex items-center justify-center relative overflow-hidden"
        onMouseDown={() => setPaused(true)}
        onMouseUp={() => setPaused(false)}
        onTouchStart={() => setPaused(true)}
        onTouchEnd={() => setPaused(false)}
      >
        {currentStatus.type === "text" && (
          <div
            className="absolute inset-0 flex items-center justify-center p-8"
            style={{ backgroundColor: currentStatus.bgColor }}
          >
            <p className="text-white text-2xl font-bold text-center leading-relaxed" style={{ textShadow: "0 2px 8px rgba(0,0,0,0.3)" }}>
              {currentStatus.textContent}
            </p>
          </div>
        )}
        {currentStatus.type === "image" && currentStatus.mediaUrl && (
          <img
            src={getMediaUrl(currentStatus.mediaUrl)}
            alt="status"
            className="w-full h-full object-contain"
            draggable={false}
            onContextMenu={(e) => e.preventDefault()}
          />
        )}
        {currentStatus.type === "video" && currentStatus.mediaUrl && (
          <video
            ref={videoRef}
            src={getMediaUrl(currentStatus.mediaUrl)}
            className="w-full h-full object-contain"
            autoPlay
            muted={muted}
            playsInline
            onEnded={handleVideoEnded}
            controlsList="nodownload"
            onContextMenu={(e) => e.preventDefault()}
          />
        )}

        {/* Caption overlay */}
        {currentStatus.caption && (
          <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 to-transparent px-5 py-4 pt-10">
            <p className="text-white text-sm text-center">{currentStatus.caption}</p>
          </div>
        )}

        {/* Tap zones */}
        <button
          className="absolute left-0 top-0 w-1/3 h-full opacity-0"
          onClick={goBack}
        />
        <button
          className="absolute right-0 top-0 w-2/3 h-full opacity-0"
          onClick={() => { if (!paused) advance(); }}
        />

        {/* Floating emoji */}
        {floatingEmoji && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span className="text-6xl animate-bounce">{floatingEmoji}</span>
          </div>
        )}
      </div>

      {/* Bottom bar */}
      <div className="absolute bottom-0 left-0 right-0 z-20 px-4 pb-6 pt-2">
        {isOwnStatus ? (
          <div className="flex items-center justify-between">
            <button
              onClick={fetchViewers}
              className="flex items-center gap-2 text-white/80 text-sm hover:text-white transition-colors"
            >
              <Eye className="w-5 h-5" />
              <span>{viewCounts[currentStatus.id] ?? currentStatus.viewCount} {(viewCounts[currentStatus.id] ?? currentStatus.viewCount) === 1 ? "view" : "views"}</span>
            </button>
            <button
              onClick={deleteStatus}
              className="flex items-center gap-2 text-white/60 hover:text-red-400 transition-colors"
            >
              <Trash2 className="w-5 h-5" />
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Quick reactions */}
            <div className="flex justify-center gap-3">
              {QUICK_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  onClick={() => sendReaction(emoji)}
                  className={`text-2xl transition-transform active:scale-110 hover:scale-110 ${reacted === emoji ? "opacity-100 scale-110" : "opacity-80"}`}
                >
                  {emoji}
                </button>
              ))}
            </div>
            {/* Reply input */}
            <div className="flex gap-2 items-center">
              <input
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                onFocus={() => setPaused(true)}
                onBlur={() => setPaused(false)}
                placeholder={`Reply to ${currentUser.displayName}…`}
                className="flex-1 bg-white/10 text-white placeholder-white/40 rounded-full px-4 py-2.5 text-sm outline-none border border-white/20 focus:border-white/40 transition-colors"
                onKeyDown={async (e) => {
                  if (e.key === "Enter" && reply.trim() && !sendingReply) {
                    e.preventDefault();
                    await sendStatusReply();
                  }
                }}
              />
              {reply.trim() && (
                <button
                  disabled={sendingReply}
                  onClick={sendStatusReply}
                  className="w-10 h-10 bg-primary rounded-full flex items-center justify-center flex-shrink-0 disabled:opacity-50"
                >
                  <Send className="w-4 h-4 text-white" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Viewers drawer */}
      {showViewers && (
        <div className="absolute inset-0 z-30 flex items-end">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowViewers(false)} />
          <div className="relative w-full bg-[#1a1a2e] rounded-t-2xl max-h-[60vh] flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
              <div className="flex items-center gap-2 text-white">
                <Eye className="w-4 h-4" />
                <span className="font-medium text-sm">{viewCounts[currentStatus.id] ?? currentStatus.viewCount} views</span>
              </div>
              <button onClick={() => setShowViewers(false)} className="text-white/60 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-y-auto flex-1">
              {viewers.length === 0 ? (
                <p className="text-white/40 text-sm text-center py-8">No views yet</p>
              ) : (
                viewers.map((v) => (
                  <div key={v.id} className="flex items-center gap-3 px-4 py-3 border-b border-white/5">
                    <div className="w-9 h-9 rounded-full overflow-hidden bg-primary/40 flex-shrink-0">
                      {v.avatarUrl ? (
                        <img src={v.avatarUrl} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <span className="text-white font-bold text-sm">{v.displayName[0]?.toUpperCase()}</span>
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-white text-sm font-medium truncate">{v.displayName}</p>
                      <p className="text-white/40 text-xs">{formatDistanceToNow(new Date(v.viewedAt), { addSuffix: true })}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
