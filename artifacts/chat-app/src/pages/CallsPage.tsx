import { useState, useEffect } from "react";
import { AppLayout } from "@/components/AppLayout";
import { useAuth } from "@/contexts/AuthContext";
import { Phone, PhoneIncoming, PhoneOutgoing, PhoneMissed, PhoneCall, Video, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/UserAvatar";

function getApiBase(): string {
  return (import.meta.env.VITE_API_URL as string | undefined) ?? "/api";
}

interface CallEntry {
  id: number;
  callId: string;
  callerId: number;
  receiverId: number;
  type: string;
  status: string;
  startedAt: string | null;
  endedAt: string | null;
  duration: number | null;
  createdAt: string;
  callerName: string;
  callerAvatar: string | null;
  receiverName: string;
  receiverAvatar: string | null;
}

function formatDuration(seconds: number | null): string {
  if (!seconds || seconds <= 0) return "";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function timeAgo(dateStr: string): string {
  const now = Date.now();
  const then = new Date(dateStr).getTime();
  const diff = Math.floor((now - then) / 1000);
  if (diff < 60) return "Just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)}d ago`;
  return new Date(dateStr).toLocaleDateString();
}

function CallIcon({ type, status, isOutgoing }: { type: string; status: string; isOutgoing: boolean }) {
  const isMissed = status === "missed" && !isOutgoing;
  const isDeclined = status === "rejected" && !isOutgoing;

  if (isMissed || isDeclined) {
    return <div className="w-9 h-9 rounded-full bg-red-500/10 flex items-center justify-center flex-shrink-0">
      <PhoneMissed className="w-4 h-4 text-red-400" />
    </div>;
  }
  if (isOutgoing) {
    return <div className="w-9 h-9 rounded-full bg-blue-500/10 flex items-center justify-center flex-shrink-0">
      {type === "video"
        ? <Video className="w-4 h-4 text-blue-400" />
        : <PhoneOutgoing className="w-4 h-4 text-blue-400" />}
    </div>;
  }
  return <div className="w-9 h-9 rounded-full bg-green-500/10 flex items-center justify-center flex-shrink-0">
    {type === "video"
      ? <Video className="w-4 h-4 text-green-400" />
      : <PhoneIncoming className="w-4 h-4 text-green-400" />}
  </div>;
}

export default function CallsPage() {
  const { token, user } = useAuth();
  const [calls, setCalls] = useState<CallEntry[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${getApiBase()}/calls`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to load");
      setCalls(Array.isArray(data) ? data : []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  // Load on mount
  useEffect(() => { load(); }, []);

  // Group by date
  const grouped = (() => {
    if (!calls) return [];
    const map = new Map<string, CallEntry[]>();
    for (const c of calls) {
      const d = new Date(c.createdAt);
      const now = new Date();
      let label: string;
      if (d.toDateString() === now.toDateString()) label = "Today";
      else {
        const yesterday = new Date(now);
        yesterday.setDate(yesterday.getDate() - 1);
        if (d.toDateString() === yesterday.toDateString()) label = "Yesterday";
        else label = d.toLocaleDateString(undefined, { month: "long", day: "numeric", year: d.getFullYear() !== now.getFullYear() ? "numeric" : undefined });
      }
      if (!map.has(label)) map.set(label, []);
      map.get(label)!.push(c);
    }
    return [...map.entries()];
  })();

  return (
    <AppLayout title="Calls">
      <div className="h-full overflow-y-auto">
        <div className="max-w-lg mx-auto">
          {/* Header action */}
          <div className="flex items-center justify-end px-4 pt-3 pb-1">
            <Button variant="ghost" size="sm" onClick={load} className="text-muted-foreground">
              <RefreshCw className="w-4 h-4" />
            </Button>
          </div>

          {loading ? (
            <div className="space-y-1 px-2">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 px-4 py-3">
                  <div className="w-9 h-9 rounded-full bg-muted animate-pulse flex-shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 bg-muted rounded animate-pulse w-32" />
                    <div className="h-3 bg-muted rounded animate-pulse w-24" />
                  </div>
                  <div className="h-3 bg-muted rounded animate-pulse w-14" />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="flex flex-col items-center gap-3 py-20 text-center px-6">
              <PhoneCall className="w-12 h-12 text-muted-foreground/30" />
              <p className="text-muted-foreground text-sm">{error}</p>
              <Button variant="outline" size="sm" onClick={load}>Try again</Button>
            </div>
          ) : !calls?.length ? (
            <div className="flex flex-col items-center gap-4 py-20 text-center px-6">
              <div className="w-20 h-20 rounded-full bg-muted/30 flex items-center justify-center">
                <Phone className="w-9 h-9 text-muted-foreground/40" />
              </div>
              <div>
                <p className="font-semibold text-foreground">No calls yet</p>
                <p className="text-sm text-muted-foreground mt-1">Your voice and video call history will appear here</p>
              </div>
            </div>
          ) : (
            <div className="pb-4">
              {grouped.map(([date, entries]) => (
                <div key={date}>
                  <div className="px-4 py-2">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{date}</p>
                  </div>
                  <div className="divide-y divide-border/50">
                    {entries.map((call) => {
                      const isOutgoing = call.callerId === user?.id;
                      const otherName = isOutgoing ? call.receiverName : call.callerName;
                      const otherAvatar = isOutgoing ? call.receiverAvatar : call.callerAvatar;
                      const isMissed = call.status === "missed" && !isOutgoing;
                      const isDeclined = call.status === "rejected" && !isOutgoing;

                      return (
                        <div key={call.id} className="flex items-center gap-3 px-4 py-3 hover:bg-accent/40 transition-colors">
                          <UserAvatar displayName={otherName} avatarUrl={otherAvatar} size="md" />
                          <div className="flex-1 min-w-0">
                            <p className={`text-sm font-medium truncate ${isMissed || isDeclined ? "text-red-400" : "text-foreground"}`}>
                              {otherName}
                            </p>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <CallIcon type={call.type} status={call.status} isOutgoing={isOutgoing} />
                              <span className="text-xs text-muted-foreground capitalize">
                                {isMissed ? "Missed" : isDeclined ? "Declined" : isOutgoing ? "Outgoing" : "Incoming"} {call.type} call
                                {call.duration ? ` · ${formatDuration(call.duration)}` : ""}
                              </span>
                            </div>
                          </div>
                          <p className="text-xs text-muted-foreground flex-shrink-0">{timeAgo(call.createdAt)}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
