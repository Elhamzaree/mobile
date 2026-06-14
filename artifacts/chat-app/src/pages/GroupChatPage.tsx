import { useState, useEffect, useRef, useCallback } from "react";
import { useParams, useLocation, Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { useSocket } from "@/contexts/SocketContext";
import { AppLayout } from "@/components/AppLayout";
import { UserAvatar } from "@/components/UserAvatar";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Send, Loader2, Paperclip, Image, Video, Music,
  FileText, MapPin, Mic, MicOff, Reply, Download,
  Play, Pause, Smile, X, Users, Shield,
} from "lucide-react";
import { format, isToday, isYesterday } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { useFileUpload } from "@/hooks/use-file-upload";

// ---------- types ----------

interface GroupSender {
  id: number;
  displayName: string;
  avatarUrl: string | null;
  username: string;
}

interface GroupMessage {
  id: number;
  groupId: number;
  senderId: number;
  sender: GroupSender;
  content: string;
  messageType: string;
  fileUrl: string | null;
  fileName: string | null;
  fileMimeType: string | null;
  fileSize: number | null;
  replyToMessageId: number | null;
  replyToMessage: { id: number; senderId: number; content: string; messageType: string; fileName: string | null } | null;
  isEdited: boolean;
  createdAt: string;
  updatedAt: string;
}

interface GroupMember {
  id: number;
  displayName: string;
  username: string;
  avatarUrl: string | null;
  isOnline: boolean;
  role: string;
}

interface GroupDetail {
  id: number;
  name: string;
  description: string | null;
  avatarUrl: string | null;
  isAnnouncement: boolean;
  createdBy: number;
  members: GroupMember[];
  createdAt: string;
}

// ---------- helpers ----------

function formatMsgTime(dateStr: string) { return format(new Date(dateStr), "HH:mm"); }
function formatDayLabel(dateStr: string): string {
  const d = new Date(dateStr);
  if (isToday(d)) return "Today";
  if (isYesterday(d)) return "Yesterday";
  return format(d, "MMMM d, yyyy");
}
function formatFileSize(bytes: number | null | undefined): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
function getFileUrl(path: string | null | undefined): string {
  if (!path) return "";
  if (path.startsWith("http")) return path;
  if (path.startsWith("/objects/")) return `/api/storage${path}`;
  return path;
}
function isPureEmoji(str: string): boolean {
  const emojiRegex = /^(\p{Emoji_Presentation}|\p{Extended_Pictographic}|\s)+$/u;
  return emojiRegex.test(str.trim()) && str.trim().length <= 8;
}

function getToken(): string | null { return localStorage.getItem("chatsphere_token"); }

// ---------- sticker panel ----------

const STICKER_CATEGORIES = [
  { label: "😊", stickers: ["😀","😂","🥹","😍","🥰","😎","🤩","😜","🤔","😴","😤","🥺","😭","😱","🤯","🫠","😏","🥳","🫶","😇"] },
  { label: "🎉", stickers: ["🎉","🎊","🎈","✨","🔥","💥","🌟","⭐","🏆","🎯","🎀","🎁","🪄","🎆","🥂","🍾","👑","🎸","🎤","🎭"] },
  { label: "❤️", stickers: ["❤️","🧡","💛","💚","💙","💜","🖤","🤍","💕","💞","💓","💗","💖","💝","💘","💟","🫀","💌","🌹","😘"] },
  { label: "🐱", stickers: ["🐱","🐶","🐼","🐨","🦊","🐸","🦁","🐯","🐧","🦋","🐙","🦈","🐬","🦄","🦖","🦜","🐝","🦋","🐺","🦔"] },
  { label: "👍", stickers: ["👍","👎","👋","🤝","🙌","🤙","✌️","🤞","👏","🫶","💪","🙏","🤜","💯","✅","❌","🔑","💡","🚀","🌈"] },
];

function StickerPanel({ onSelect, onClose }: { onSelect: (emoji: string) => void; onClose: () => void }) {
  const [activeCategory, setActiveCategory] = useState(0);
  return (
    <div className="absolute bottom-full mb-2 left-0 bg-popover border border-border rounded-2xl shadow-2xl z-20 w-72 animate-in slide-in-from-bottom-2 duration-150 overflow-hidden">
      <div className="flex border-b border-border bg-muted/40">
        {STICKER_CATEGORIES.map((cat, i) => (
          <button key={i} onClick={() => setActiveCategory(i)}
            className={`flex-1 py-2.5 text-base transition-colors hover:bg-accent ${activeCategory === i ? "bg-accent border-b-2 border-primary" : ""}`}>
            {cat.label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-5 gap-0.5 p-2 max-h-48 overflow-y-auto">
        {STICKER_CATEGORIES[activeCategory].stickers.map((emoji, i) => (
          <button key={i} onClick={() => { onSelect(emoji); onClose(); }}
            className="flex items-center justify-center h-10 w-full rounded-xl text-2xl hover:bg-accent transition-all active:scale-90">
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------- typing indicator ----------
function TypingIndicator() {
  return (
    <div className="flex items-end gap-2 mb-2">
      <div className="flex items-center gap-1 bg-card border border-border rounded-2xl rounded-bl-sm px-4 py-3">
        <span className="w-2 h-2 bg-muted-foreground rounded-full typing-dot" />
        <span className="w-2 h-2 bg-muted-foreground rounded-full typing-dot" />
        <span className="w-2 h-2 bg-muted-foreground rounded-full typing-dot" />
      </div>
    </div>
  );
}

// ---------- message content ----------
function AudioPlayer({ src, isMine, label, size }: { src: string; isMine: boolean; label: string; size: string | null }) {
  const [playing, setPlaying] = useState(false);
  const ref = useRef<HTMLAudioElement>(null);
  return (
    <div className={`flex items-center gap-2.5 min-w-[180px] ${isMine ? "text-primary-foreground" : "text-foreground"}`}>
      <button onClick={() => { if (!ref.current) return; playing ? ref.current.pause() : ref.current.play(); setPlaying(!playing); }}
        className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 ${isMine ? "bg-primary-foreground/20" : "bg-muted"}`}>
        {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
      </button>
      <div className="flex-1 min-w-0">
        <div className={`text-xs font-medium truncate ${isMine ? "text-primary-foreground" : "text-foreground"}`}>{label}</div>
        {size && <div className={`text-[10px] ${isMine ? "text-primary-foreground/60" : "text-muted-foreground"}`}>{size}</div>}
      </div>
      <audio ref={ref} src={src} onEnded={() => setPlaying(false)} className="hidden" />
    </div>
  );
}

function GroupMessageContent({ msg, isMine }: { msg: GroupMessage; isMine: boolean }) {
  switch (msg.messageType) {
    case "image":
      return (
        <div className="max-w-xs">
          <img src={getFileUrl(msg.fileUrl)} alt={msg.fileName ?? "image"}
            className="rounded-xl max-w-full max-h-64 object-cover cursor-pointer hover:opacity-95 shadow-md"
            onClick={() => window.open(getFileUrl(msg.fileUrl), "_blank")} />
        </div>
      );
    case "video":
      return <video src={getFileUrl(msg.fileUrl)} controls className="rounded-xl max-w-xs max-h-64 shadow-md" />;
    case "audio":
    case "voice":
      return <AudioPlayer src={getFileUrl(msg.fileUrl)} isMine={isMine}
        label={msg.messageType === "voice" ? "Voice message" : (msg.fileName ?? "Audio")}
        size={formatFileSize(msg.fileSize) || null} />;
    case "document":
      return (
        <a href={getFileUrl(msg.fileUrl)} target="_blank" rel="noopener noreferrer"
          className="flex items-center gap-2 min-w-[160px] hover:opacity-80">
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${isMine ? "bg-primary-foreground/20" : "bg-muted"}`}>
            <FileText className="w-4 h-4" />
          </div>
          <div className="flex-1 min-w-0">
            <div className={`text-sm font-medium truncate ${isMine ? "text-primary-foreground" : "text-foreground"}`}>{msg.fileName ?? "Document"}</div>
            {msg.fileSize && <div className={`text-[10px] ${isMine ? "text-primary-foreground/60" : "text-muted-foreground"}`}>{formatFileSize(msg.fileSize)}</div>}
          </div>
          <Download className="w-4 h-4 opacity-60" />
        </a>
      );
    default:
      if (isPureEmoji(msg.content)) return <p className="text-4xl leading-tight">{msg.content}</p>;
      return <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{msg.content}</p>;
  }
}

// ---------- voice recorder ----------
function useVoiceRecorder() {
  const [isRecording, setIsRecording] = useState(false);
  const [duration, setDuration] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const start = async (): Promise<boolean> => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true); setDuration(0);
      timerRef.current = setInterval(() => setDuration((d) => d + 1), 1000);
      return true;
    } catch { return false; }
  };

  const stop = (): Promise<File | null> => new Promise((resolve) => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) { resolve(null); return; }
    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: "audio/webm" });
      resolve(new File([blob], `voice-${Date.now()}.webm`, { type: "audio/webm" }));
      recorder.stream.getTracks().forEach((t) => t.stop());
    };
    recorder.stop(); setIsRecording(false);
    if (timerRef.current) clearInterval(timerRef.current);
    mediaRecorderRef.current = null;
  });

  const cancel = () => {
    mediaRecorderRef.current?.stop();
    mediaRecorderRef.current?.stream.getTracks().forEach((t) => t.stop());
    setIsRecording(false); setDuration(0);
    if (timerRef.current) clearInterval(timerRef.current);
    mediaRecorderRef.current = null;
  };

  return { isRecording, duration, start, stop, cancel };
}

// ---------- main component ----------

const GROUP_MESSAGES_KEY = (groupId: number) => [`/api/groups/${groupId}/messages`];

export default function GroupChatPage() {
  const params = useParams<{ groupId: string }>();
  const groupId = parseInt(params.groupId ?? "0", 10);
  const [, setLocation] = useLocation();
  const { user, isAdmin } = useAuth();
  const { socket } = useSocket();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const { uploadFile, isUploading, uploadProgress } = useFileUpload();

  const [group, setGroup] = useState<GroupDetail | null>(null);
  const [messages, setMessages] = useState<GroupMessage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [replyingTo, setReplyingTo] = useState<GroupMessage | null>(null);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [showStickerPanel, setShowStickerPanel] = useState(false);
  const [showMembersList, setShowMembersList] = useState(false);
  const { isRecording, duration, start: startRecording, stop: stopRecording, cancel: cancelRecording } = useVoiceRecorder();

  // Load group details and messages
  useEffect(() => {
    if (!groupId) return;
    const token = getToken();

    Promise.all([
      fetch(`/api/groups/${groupId}`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json()),
      fetch(`/api/groups/${groupId}/messages`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json()),
    ]).then(([groupData, msgsData]) => {
      if (groupData.error) { toast({ title: "Cannot open group", description: groupData.error, variant: "destructive" }); setLocation("/"); return; }
      setGroup(groupData);
      setMessages(Array.isArray(msgsData) ? msgsData : []);
      setIsLoading(false);
    }).catch(() => {
      toast({ title: "Failed to load group", variant: "destructive" });
      setLocation("/");
    });
  }, [groupId, toast, setLocation]);

  // Scroll to bottom when messages change
  useEffect(() => {
    setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
  }, [messages]);

  // Socket listener for group messages
  useEffect(() => {
    if (!socket || !groupId) return;

    const handleGroupMessage = ({ message }: { message: GroupMessage }) => {
      if (message.groupId !== groupId) return;
      setMessages((prev) => {
        if (prev.find((m) => m.id === message.id)) return prev;
        return [...prev, message];
      });
      // Invalidate group list
      queryClient.invalidateQueries({ queryKey: ["/api/groups"] });
    };

    socket.on("new_group_message", handleGroupMessage);
    return () => { socket.off("new_group_message", handleGroupMessage); };
  }, [socket, groupId, queryClient]);

  const sendMsg = useCallback(async (body: Record<string, unknown>) => {
    const token = getToken();
    setSending(true);
    try {
      const res = await fetch(`/api/groups/${groupId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send");
      setMessages((prev) => prev.find((m) => m.id === data.id) ? prev : [...prev, data]);
      queryClient.invalidateQueries({ queryKey: ["/api/groups"] });
    } catch (err: any) {
      toast({ title: "Send failed", description: err.message, variant: "destructive" });
    } finally {
      setSending(false);
    }
  }, [groupId, queryClient, toast]);

  const handleSend = () => {
    const content = input.trim();
    if (!content) return;
    setInput("");
    sendMsg({ content, messageType: "text", replyToMessageId: replyingTo?.id ?? null });
    setReplyingTo(null);
  };

  const handleSendSticker = (emoji: string) => {
    sendMsg({ content: emoji, messageType: "text" });
  };

  const handleFileUpload = async (file: File, type: "image" | "video" | "audio" | "document") => {
    try {
      const result = await uploadFile(file);
      await sendMsg({
        content: "",
        messageType: type,
        fileUrl: result.objectPath,
        fileName: result.fileName,
        fileMimeType: result.fileMimeType,
        fileSize: result.fileSize,
        replyToMessageId: replyingTo?.id ?? null,
      });
      setReplyingTo(null);
    } catch (err: any) {
      toast({ title: "Upload failed", description: err.message, variant: "destructive" });
    }
  };

  const handleVoiceToggle = async () => {
    if (isRecording) {
      const file = await stopRecording();
      if (file) await handleFileUpload(file, "audio");
    } else {
      const ok = await startRecording();
      if (!ok) toast({ title: "Microphone unavailable", variant: "destructive" });
    }
  };

  // Group messages by day
  const grouped: { day: string; messages: GroupMessage[] }[] = [];
  let lastDay = "";
  for (const msg of messages) {
    const day = formatDayLabel(msg.createdAt);
    if (day !== lastDay) { grouped.push({ day, messages: [msg] }); lastDay = day; }
    else grouped[grouped.length - 1].messages.push(msg);
  }

  const makeInputRef = (accept: string, type: "image" | "video" | "audio" | "document") => {
    const el = document.createElement("input");
    el.type = "file"; el.accept = accept;
    el.onchange = () => { const f = el.files?.[0]; if (f) handleFileUpload(f, type); setShowAttachMenu(false); };
    el.click();
  };

  const busy = isUploading || sending;

  return (
    <AppLayout
      title={group?.name ?? "Group"}
      showBack
      backHref="/"
      headerRight={
        group ? (
          <button
            onClick={() => setShowMembersList((v) => !v)}
            className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors px-2 py-1 rounded-lg hover:bg-accent"
          >
            <Users className="w-3.5 h-3.5" />
            <span>{group.members.length}</span>
          </button>
        ) : undefined
      }
    >
      <div className="flex flex-col h-full overflow-hidden" onClick={() => { setShowAttachMenu(false); setShowStickerPanel(false); }}>
        {/* Members panel */}
        {showMembersList && group && (
          <div className="border-b border-border bg-muted/30 px-4 py-3 animate-in slide-in-from-top-1 duration-150">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Members ({group.members.length})</span>
              <button onClick={() => setShowMembersList(false)}><X className="w-4 h-4 text-muted-foreground" /></button>
            </div>
            <div className="flex gap-3 overflow-x-auto pb-1">
              {group.members.map((m) => (
                <Link key={m.id} href={`/users/${m.id}`}>
                  <div className="flex flex-col items-center gap-1 flex-shrink-0 cursor-pointer hover:opacity-80 transition-opacity">
                    <div className="relative">
                      <UserAvatar displayName={m.displayName} avatarUrl={m.avatarUrl} isOnline={m.isOnline} size="sm" />
                      {m.role === "admin" && (
                        <span className="absolute -top-0.5 -right-0.5 w-3 h-3 bg-primary rounded-full flex items-center justify-center text-[7px] text-white font-bold">A</span>
                      )}
                    </div>
                    <span className="text-[10px] text-muted-foreground truncate max-w-[48px]">{m.displayName}</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Messages area */}
        <div className="flex-1 overflow-y-auto px-3 sm:px-4 py-4 space-y-0.5">
          {isLoading && (
            <div className="flex items-center justify-center h-full">
              <Loader2 className="w-5 h-5 text-primary animate-spin" />
            </div>
          )}

          {!isLoading && messages.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full text-center gap-3">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary/20 to-violet-500/20 flex items-center justify-center">
                <Users className="w-8 h-8 text-primary" />
              </div>
              <p className="text-sm text-muted-foreground">No messages yet. Start the conversation!</p>
            </div>
          )}

          {grouped.map(({ day, messages: dayMsgs }) => (
            <div key={day}>
              <div className="flex items-center gap-3 my-4">
                <div className="flex-1 h-px bg-border" />
                <span className="text-[11px] text-muted-foreground font-medium px-3 py-1 bg-muted/50 rounded-full">{day}</span>
                <div className="flex-1 h-px bg-border" />
              </div>
              {dayMsgs.map((msg) => {
                const isMine = msg.senderId === user?.id;
                return (
                  <div key={msg.id} className={`flex mb-2 ${isMine ? "justify-end" : "justify-start"}`}>
                    <div className={`flex items-end gap-1.5 max-w-[80%] sm:max-w-[65%] ${isMine ? "flex-row-reverse" : ""}`}>
                      {!isMine && (
                        <UserAvatar displayName={msg.sender.displayName} avatarUrl={msg.sender.avatarUrl} size="sm" className="mb-0.5 flex-shrink-0" />
                      )}
                      <div className="flex flex-col">
                        {!isMine && (
                          <span className="text-[10px] text-primary font-semibold mb-0.5 px-1">{msg.sender.displayName}</span>
                        )}
                        <div className={`relative px-3 py-2 rounded-2xl ${
                          isPureEmoji(msg.content) && msg.messageType === "text"
                            ? "bg-transparent shadow-none border-none px-1 py-0.5"
                            : isMine
                            ? "bg-gradient-to-br from-primary to-violet-500 text-primary-foreground rounded-br-sm shadow-md shadow-primary/20"
                            : "bg-card text-foreground border border-border rounded-bl-sm shadow-sm"
                        }`}>
                          {/* Reply preview */}
                          {msg.replyToMessage && (
                            <div className={`mb-2 px-2.5 py-1.5 rounded-lg border-l-2 ${isMine ? "border-primary-foreground/50 bg-primary-foreground/10" : "border-primary bg-muted/60"}`}>
                              <p className={`text-[10px] font-semibold mb-0.5 ${isMine ? "text-primary-foreground/70" : "text-primary"}`}>Reply</p>
                              <p className={`text-xs truncate ${isMine ? "text-primary-foreground/80" : "text-muted-foreground"}`}>{msg.replyToMessage.content || `[${msg.replyToMessage.messageType}]`}</p>
                            </div>
                          )}
                          <GroupMessageContent msg={msg} isMine={isMine} />
                          {msg.isEdited && <span className={`text-[10px] ${isMine ? "text-primary-foreground/50" : "text-muted-foreground"} ml-1`}>(edited)</span>}

                          {/* Reply action */}
                          <button
                            onClick={() => setReplyingTo(msg)}
                            className={`absolute top-1 ${isMine ? "left-0 -translate-x-full pr-1.5" : "right-0 translate-x-full pl-1.5"} opacity-0 group-hover:opacity-100 w-7 h-7 flex items-center justify-center rounded-lg bg-card border border-border text-muted-foreground hover:text-foreground shadow-sm`}
                          >
                            <Reply className="w-3 h-3" />
                          </button>
                        </div>
                        <div className={`flex items-center gap-1 mt-0.5 px-1 ${isMine ? "justify-end" : "justify-start"}`}>
                          <span className="text-[10px] text-muted-foreground">{formatMsgTime(msg.createdAt)}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ))}

          <div ref={messagesEndRef} />
        </div>

        {/* Upload progress */}
        {isUploading && (
          <div className="px-4 py-2 bg-background border-t border-border">
            <div className="flex items-center gap-2">
              <Loader2 className="w-3 h-3 animate-spin text-primary flex-shrink-0" />
              <div className="flex-1 bg-muted rounded-full h-1.5 overflow-hidden">
                <div className="bg-gradient-to-r from-primary to-violet-500 h-1.5 rounded-full transition-all" style={{ width: `${uploadProgress}%` }} />
              </div>
              <span className="text-xs text-muted-foreground w-8 text-right">{uploadProgress}%</span>
            </div>
          </div>
        )}

        {/* Reply bar */}
        {replyingTo && (
          <div className="flex items-center gap-2 px-3 py-2.5 bg-accent/60 border-t border-border animate-in slide-in-from-bottom-1 duration-150">
            <Reply className="w-4 h-4 text-primary flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-[10px] font-semibold text-primary">{replyingTo.sender.displayName}</p>
              <p className="text-xs text-muted-foreground truncate">{replyingTo.messageType === "text" ? replyingTo.content : `[${replyingTo.messageType}]`}</p>
            </div>
            <button onClick={() => setReplyingTo(null)} className="text-muted-foreground hover:text-foreground p-1">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Voice bar */}
        {isRecording && (
          <div className="flex items-center gap-3 px-4 py-3 bg-destructive/10 border-t border-destructive/20">
            <span className="w-2.5 h-2.5 bg-destructive rounded-full animate-pulse" />
            <span className="text-sm font-medium text-destructive flex-1">Recording... {Math.floor(duration / 60)}:{String(duration % 60).padStart(2, "0")}</span>
            <button onClick={cancelRecording} className="text-muted-foreground hover:text-destructive text-xs px-3 py-1.5 rounded-lg border border-border">Cancel</button>
          </div>
        )}

        {/* Input area — hidden for non-admins in announcement groups */}
        {group?.isAnnouncement && !isAdmin ? (
          <div className="px-4 py-3 border-t border-border bg-violet-500/5 flex items-center justify-center gap-2 flex-shrink-0">
            <Shield className="w-4 h-4 text-violet-400 flex-shrink-0" />
            <p className="text-sm text-muted-foreground">This is an announcement channel. Only admins can post here.</p>
          </div>
        ) : (
          <div className="px-3 sm:px-4 py-3 border-t border-border bg-sidebar/40 backdrop-blur flex-shrink-0">
            <div className="flex gap-2 items-end">
              {/* Attach */}
              <div className="relative" onClick={(e) => e.stopPropagation()}>
                <Button variant="ghost" size="icon"
                  className="h-10 w-10 text-muted-foreground hover:text-foreground hover:bg-accent rounded-xl transition-all active:scale-95"
                  onClick={() => { setShowAttachMenu((v) => !v); setShowStickerPanel(false); }}
                  disabled={busy || isRecording}>
                  <Paperclip className="w-4 h-4" />
                </Button>
                {showAttachMenu && (
                  <div className="absolute bottom-full mb-2 left-0 bg-popover border border-border rounded-2xl shadow-xl p-2 flex flex-col gap-0.5 z-10 min-w-[160px] animate-in slide-in-from-bottom-2 duration-150">
                    {[
                      { label: "Photo", icon: <Image className="w-4 h-4 text-blue-400" />, accept: "image/*", type: "image" as const },
                      { label: "Video", icon: <Video className="w-4 h-4 text-purple-400" />, accept: "video/*", type: "video" as const },
                      { label: "Audio", icon: <Music className="w-4 h-4 text-green-400" />, accept: "audio/*", type: "audio" as const },
                      { label: "Document", icon: <FileText className="w-4 h-4 text-orange-400" />, accept: "*/*", type: "document" as const },
                    ].map((item) => (
                      <button key={item.label} onClick={() => makeInputRef(item.accept, item.type)}
                        className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-accent text-sm text-left transition-colors">
                        {item.icon} {item.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Stickers */}
              <div className="relative" onClick={(e) => e.stopPropagation()}>
                <Button variant="ghost" size="icon"
                  className={`h-10 w-10 rounded-xl transition-all active:scale-95 ${showStickerPanel ? "text-primary bg-accent" : "text-muted-foreground hover:text-foreground hover:bg-accent"}`}
                  onClick={() => { setShowStickerPanel((v) => !v); setShowAttachMenu(false); }}
                  disabled={busy || isRecording}>
                  <Smile className="w-4 h-4" />
                </Button>
                {showStickerPanel && (
                  <StickerPanel onSelect={handleSendSticker} onClose={() => setShowStickerPanel(false)} />
                )}
              </div>

              <Input value={input} onChange={(e) => setInput(e.target.value)}
                placeholder={isRecording ? "Recording..." : "Message..."}
                className="flex-1 bg-background rounded-xl border-border focus:border-primary"
                disabled={isRecording || busy}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); } }} />

              <Button variant={isRecording ? "destructive" : "ghost"} size="icon"
                className={`h-10 w-10 rounded-xl transition-all active:scale-95 ${!isRecording ? "text-muted-foreground hover:text-foreground hover:bg-accent" : ""}`}
                onClick={handleVoiceToggle} disabled={busy && !isRecording}>
                {isRecording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </Button>

              {input.trim() && (
                <Button onClick={handleSend} disabled={busy}
                  className="px-3 h-10 rounded-xl bg-gradient-to-r from-primary to-violet-500 hover:opacity-90 transition-all active:scale-95 shadow-md shadow-primary/20">
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
