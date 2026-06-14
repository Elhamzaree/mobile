import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import {
  Users, MessageSquare, Flag, Megaphone, Activity,
  Shield, Search, Ban, Volume2, VolumeX, Trash2,
  LogOut, RefreshCw, CheckCircle, XCircle, ChevronLeft,
  ChevronRight, Plus, Crown, Loader2, BarChart3, Send, X,
  AlertTriangle, Clock, Infinity, FileText
} from "lucide-react";
import { useLocation } from "wouter";

function getApiBase(): string {
  return (import.meta.env.VITE_API_URL as string | undefined) ?? "/api";
}

function useAdminFetch<T>(path: string, deps: unknown[] = []) {
  const { token } = useAuth();
  const [data, setData] = useState<T | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`${getApiBase()}${path}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Request failed");
      setData(json);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, [path, token, ...deps]);

  useEffect(() => { refetch(); }, [refetch]);
  return { data, isLoading, error, refetch };
}

async function adminAction(token: string, method: string, path: string, body?: object) {
  const res = await fetch(`${getApiBase()}${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? "Action failed");
  return json;
}

interface Stats {
  totalUsers: number; onlineUsers: number; totalMessages: number;
  messagesToday: number; pendingReports: number; bannedUsers: number;
  unverifiedUsers: number; pendingAppeals: number;
}

interface UserRow {
  id: number; email: string; username: string; displayName: string;
  avatarUrl: string | null; role: string; isOnline: boolean; isBanned: boolean;
  isMuted: boolean; emailVerified: boolean; createdAt: string;
  banExpiresAt: string | null;
}

interface Report {
  id: number; reporterId: number; reportedId: number;
  reason: string; details: string | null; status: string; createdAt: string;
}

interface Appeal {
  id: number; reporterId: number; reportedId: number;
  reason: string; details: string | null; status: string; createdAt: string;
  user: {
    id: number; username: string; displayName: string; email: string;
    isBanned: boolean; banReason: string | null; banExpiresAt: string | null;
  } | null;
}

interface Announcement {
  id: number; authorId: number; title: string; content: string; createdAt: string;
}

interface LoginEntry {
  id: number; userId: number | null; email: string; ipAddress: string | null;
  userAgent: string | null; success: boolean; failReason: string | null; createdAt: string;
}

interface AdminLog {
  id: number; adminId: number; action: string; targetId: number | null;
  targetType: string | null; details: string | null; createdAt: string;
}

function StatCard({ icon, label, value, color, badge }: { icon: React.ReactNode; label: string; value: number | string; color: string; badge?: number }) {
  return (
    <div className={`bg-card border border-border rounded-xl p-4 flex items-center gap-4 relative`}>
      {badge !== undefined && badge > 0 && (
        <span className="absolute -top-1.5 -right-1.5 bg-red-500 text-white text-xs font-bold w-5 h-5 rounded-full flex items-center justify-center">{badge > 9 ? "9+" : badge}</span>
      )}
      <div className={`w-10 h-10 rounded-lg ${color} flex items-center justify-center flex-shrink-0`}>
        {icon}
      </div>
      <div>
        <p className="text-2xl font-bold text-foreground">{value}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}

function RoleBadge({ role }: { role: string }) {
  const styles: Record<string, string> = {
    admin: "bg-violet-500/20 text-violet-400 border-violet-500/30",
    moderator: "bg-blue-500/20 text-blue-400 border-blue-500/30",
    user: "bg-muted/50 text-muted-foreground border-border",
  };
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border ${styles[role] ?? styles.user}`}>
      {role === "admin" && <Crown className="w-3 h-3" />}
      {role}
    </span>
  );
}

// --- BAN MODAL ---
interface BanModalProps {
  user: UserRow;
  onClose: () => void;
  onConfirm: (reason: string, expiresAt: string | null) => void;
}

const BAN_DURATIONS = [
  { label: "1 day", value: "1d" },
  { label: "3 days", value: "3d" },
  { label: "7 days", value: "7d" },
  { label: "14 days", value: "14d" },
  { label: "30 days", value: "30d" },
  { label: "Permanent", value: "permanent" },
  { label: "Custom date", value: "custom" },
];

function BanModal({ user, onClose, onConfirm }: BanModalProps) {
  const [reason, setReason] = useState("");
  const [duration, setDuration] = useState("permanent");
  const [customDate, setCustomDate] = useState("");

  const getExpiresAt = (): string | null => {
    if (duration === "permanent") return null;
    if (duration === "custom") return customDate ? new Date(customDate).toISOString() : null;
    const days = parseInt(duration);
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-card border border-border rounded-2xl w-full max-w-md p-6 space-y-5 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-red-500/10 flex items-center justify-center">
              <Ban className="w-5 h-5 text-red-400" />
            </div>
            <div>
              <h3 className="font-semibold text-foreground">Ban User</h3>
              <p className="text-xs text-muted-foreground">@{user.username}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Reason (shown to user)</label>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Spamming, harassment, violating terms..."
              className="mt-1.5 bg-background/60"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Duration</label>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {BAN_DURATIONS.map((d) => (
                <button
                  key={d.value}
                  onClick={() => setDuration(d.value)}
                  className={`px-2 py-2 rounded-lg text-xs font-medium border transition-all ${
                    duration === d.value
                      ? "bg-red-500/20 border-red-500/40 text-red-400"
                      : "bg-background/40 border-border text-muted-foreground hover:border-red-500/30 hover:text-red-400"
                  }`}
                >
                  {d.value === "permanent" ? (
                    <span className="flex items-center justify-center gap-1"><Infinity className="w-3 h-3" />{d.label}</span>
                  ) : d.value === "custom" ? (
                    <span className="flex items-center justify-center gap-1"><Clock className="w-3 h-3" />{d.label}</span>
                  ) : d.label}
                </button>
              ))}
            </div>
          </div>

          {duration === "custom" && (
            <div>
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Expires On</label>
              <Input
                type="datetime-local"
                value={customDate}
                onChange={(e) => setCustomDate(e.target.value)}
                className="mt-1.5 bg-background/60"
                min={new Date().toISOString().slice(0, 16)}
              />
            </div>
          )}
        </div>

        <div className="flex gap-2 pt-1">
          <Button variant="outline" className="flex-1" onClick={onClose}>Cancel</Button>
          <Button
            className="flex-1 bg-red-500 hover:bg-red-600 text-white"
            onClick={() => {
              if (duration === "custom" && !customDate) return;
              onConfirm(reason, getExpiresAt());
              onClose();
            }}
          >
            <Ban className="w-4 h-4 mr-2" />Ban User
          </Button>
        </div>
      </div>
    </div>
  );
}

function OverviewTab() {
  const { data: stats, isLoading, refetch } = useAdminFetch<Stats>("/admin/stats");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Overview</h2>
        <Button variant="ghost" size="sm" onClick={refetch}><RefreshCw className="w-4 h-4" /></Button>
      </div>
      {isLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="bg-card border border-border rounded-xl p-4 h-20 animate-pulse" />
          ))}
        </div>
      ) : stats ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard icon={<Users className="w-5 h-5 text-blue-400" />} label="Total Users" value={stats.totalUsers} color="bg-blue-500/10" />
          <StatCard icon={<Activity className="w-5 h-5 text-green-400" />} label="Online Now" value={stats.onlineUsers} color="bg-green-500/10" />
          <StatCard icon={<MessageSquare className="w-5 h-5 text-violet-400" />} label="Messages Today" value={stats.messagesToday} color="bg-violet-500/10" />
          <StatCard icon={<Flag className="w-5 h-5 text-red-400" />} label="Pending Reports" value={stats.pendingReports} color="bg-red-500/10" badge={stats.pendingReports} />
          <StatCard icon={<Ban className="w-5 h-5 text-orange-400" />} label="Banned Users" value={stats.bannedUsers} color="bg-orange-500/10" />
          <StatCard icon={<MessageSquare className="w-5 h-5 text-indigo-400" />} label="Total Messages" value={stats.totalMessages} color="bg-indigo-500/10" />
          <StatCard icon={<Shield className="w-5 h-5 text-yellow-400" />} label="Unverified Users" value={stats.unverifiedUsers} color="bg-yellow-500/10" />
          <StatCard icon={<FileText className="w-5 h-5 text-pink-400" />} label="Pending Appeals" value={stats.pendingAppeals ?? 0} color="bg-pink-500/10" badge={stats.pendingAppeals} />
        </div>
      ) : null}
    </div>
  );
}

function UsersTab() {
  const { token } = useAuth();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState({ search: "", page: 1 });
  const [banTarget, setBanTarget] = useState<UserRow | null>(null);

  const { data, isLoading, refetch } = useAdminFetch<{ users: UserRow[]; total: number; limit: number }>(
    `/admin/users?search=${query.search}&page=${query.page}&limit=15`,
    [query]
  );

  const handleSearch = () => { setQuery({ search, page: 1 }); setPage(1); };
  const totalPages = data ? Math.ceil(data.total / 15) : 1;

  const doAction = async (method: string, path: string, body?: object) => {
    try {
      await adminAction(token!, method, path, body);
      toast({ title: "Done", description: "Action completed" });
      refetch();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const handleBanConfirm = async (reason: string, expiresAt: string | null) => {
    if (!banTarget) return;
    await doAction("POST", `/admin/users/${banTarget.id}/ban`, { reason: reason || undefined, expiresAt });
  };

  return (
    <div className="space-y-4">
      {banTarget && (
        <BanModal
          user={banTarget}
          onClose={() => setBanTarget(null)}
          onConfirm={handleBanConfirm}
        />
      )}

      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search by email, username or name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSearch()}
            className="pl-9"
          />
        </div>
        <Button onClick={handleSearch}><Search className="w-4 h-4 mr-2" />Search</Button>
        <Button variant="ghost" onClick={() => { setSearch(""); setQuery({ search: "", page: 1 }); }}><RefreshCw className="w-4 h-4" /></Button>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-14 bg-card border border-border rounded-lg animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-border overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-muted/30 border-b border-border">
              <tr>
                <th className="text-left p-3 text-muted-foreground font-medium">User</th>
                <th className="text-left p-3 text-muted-foreground font-medium hidden md:table-cell">Email</th>
                <th className="text-left p-3 text-muted-foreground font-medium">Role</th>
                <th className="text-left p-3 text-muted-foreground font-medium hidden sm:table-cell">Status</th>
                <th className="text-right p-3 text-muted-foreground font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data?.users.map((u) => (
                <tr key={u.id} className="hover:bg-muted/10 transition-colors">
                  <td className="p-3">
                    <div className="flex items-center gap-2">
                      {u.avatarUrl ? (
                        <img src={u.avatarUrl} alt="" className="w-7 h-7 rounded-full object-cover" />
                      ) : (
                        <div className="w-7 h-7 rounded-full bg-primary/20 flex items-center justify-center text-xs font-bold text-primary">
                          {u.displayName[0]?.toUpperCase()}
                        </div>
                      )}
                      <div>
                        <p className="font-medium text-foreground">{u.displayName}</p>
                        <p className="text-xs text-muted-foreground">@{u.username}</p>
                      </div>
                    </div>
                  </td>
                  <td className="p-3 text-muted-foreground hidden md:table-cell">{u.email}</td>
                  <td className="p-3"><RoleBadge role={u.role} /></td>
                  <td className="p-3 hidden sm:table-cell">
                    <div className="flex flex-col gap-1">
                      {u.isBanned && (
                        <div>
                          <span className="text-xs text-red-400">Banned</span>
                          {u.banExpiresAt && (
                            <p className="text-xs text-orange-400/70">until {new Date(u.banExpiresAt).toLocaleDateString()}</p>
                          )}
                        </div>
                      )}
                      {u.isMuted && <span className="text-xs text-orange-400">Muted</span>}
                      {!u.emailVerified && <span className="text-xs text-yellow-400">Unverified</span>}
                      {!u.isBanned && !u.isMuted && u.emailVerified && (
                        <span className={`text-xs ${u.isOnline ? "text-green-400" : "text-muted-foreground"}`}>
                          {u.isOnline ? "Online" : "Offline"}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="p-3">
                    <div className="flex items-center justify-end gap-1 flex-wrap">
                      {u.isBanned ? (
                        <Button size="sm" variant="outline" className="h-7 px-2 text-xs text-green-400 border-green-400/30 hover:bg-green-400/10"
                          onClick={() => doAction("DELETE", `/admin/users/${u.id}/ban`)}>
                          <CheckCircle className="w-3 h-3 mr-1" />Unban
                        </Button>
                      ) : (
                        <Button size="sm" variant="outline" className="h-7 px-2 text-xs text-red-400 border-red-400/30 hover:bg-red-400/10"
                          onClick={() => setBanTarget(u)}>
                          <Ban className="w-3 h-3 mr-1" />Ban
                        </Button>
                      )}
                      {u.isMuted ? (
                        <Button size="sm" variant="outline" className="h-7 px-2 text-xs text-green-400 border-green-400/30 hover:bg-green-400/10"
                          onClick={() => doAction("DELETE", `/admin/users/${u.id}/mute`)}>
                          <Volume2 className="w-3 h-3 mr-1" />Unmute
                        </Button>
                      ) : (
                        <Button size="sm" variant="outline" className="h-7 px-2 text-xs text-orange-400 border-orange-400/30 hover:bg-orange-400/10"
                          onClick={() => { const h = prompt("Mute duration (hours):", "24"); if (h) doAction("POST", `/admin/users/${u.id}/mute`, { hours: Number(h) }); }}>
                          <VolumeX className="w-3 h-3 mr-1" />Mute
                        </Button>
                      )}
                      <Button size="sm" variant="outline" className="h-7 px-2 text-xs text-yellow-400 border-yellow-400/30 hover:bg-yellow-400/10"
                        onClick={() => { if (confirm(`Force logout ${u.displayName}?`)) doAction("POST", `/admin/users/${u.id}/force-logout`); }}>
                        <LogOut className="w-3 h-3" />
                      </Button>
                      <Button size="sm" variant="outline" className="h-7 px-2 text-xs text-blue-400 border-blue-400/30 hover:bg-blue-400/10"
                        onClick={() => {
                          const msg = prompt(`Send a DM to ${u.displayName}:`);
                          if (msg?.trim()) doAction("POST", `/admin/dm/${u.id}`, { content: msg.trim() });
                        }}>
                        <Send className="w-3 h-3 mr-1" />DM
                      </Button>
                      <Button size="sm" variant="outline" className="h-7 px-2 text-xs text-red-500 border-red-500/30 hover:bg-red-500/10"
                        onClick={() => { if (confirm(`Delete ${u.displayName}'s account? This is permanent.`)) doAction("DELETE", `/admin/users/${u.id}`); }}>
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && data.total > 15 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            {data.total} users · Page {page} of {totalPages}
          </p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => { const p = page - 1; setPage(p); setQuery((q) => ({ ...q, page: p })); }}>
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => { const p = page + 1; setPage(p); setQuery((q) => ({ ...q, page: p })); }}>
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function ReportsTab() {
  const { token } = useAuth();
  const { toast } = useToast();
  const [statusFilter, setStatusFilter] = useState("pending");

  const { data, isLoading, refetch } = useAdminFetch<{ reports: Report[]; total: number }>(
    `/admin/reports?status=${statusFilter}`,
    [statusFilter]
  );

  const resolve = async (id: number, status: string) => {
    try {
      await adminAction(token!, "PATCH", `/admin/reports/${id}`, { status });
      toast({ title: "Done" });
      refetch();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {["pending", "resolved", "dismissed", "all"].map((s) => (
          <Button key={s} size="sm" variant={statusFilter === s ? "default" : "outline"}
            onClick={() => setStatusFilter(s)} className="capitalize">{s}</Button>
        ))}
        <Button variant="ghost" size="sm" onClick={refetch}><RefreshCw className="w-4 h-4" /></Button>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-16 bg-card border border-border rounded-lg animate-pulse" />
          ))}
        </div>
      ) : data?.reports.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          <Flag className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p>No {statusFilter} reports</p>
        </div>
      ) : (
        <div className="space-y-2">
          {data?.reports.map((r) => (
            <div key={r.id} className="bg-card border border-border rounded-xl p-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-medium text-sm text-foreground capitalize">{r.reason.replace("_", " ")}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full ${
                      r.status === "pending" ? "bg-yellow-500/20 text-yellow-400" :
                      r.status === "resolved" ? "bg-green-500/20 text-green-400" :
                      "bg-muted/50 text-muted-foreground"
                    }`}>{r.status}</span>
                  </div>
                  {r.details && <p className="text-sm text-muted-foreground truncate">{r.details}</p>}
                  <p className="text-xs text-muted-foreground mt-1">
                    Reporter: #{r.reporterId} → Reported: #{r.reportedId} · {new Date(r.createdAt).toLocaleDateString()}
                  </p>
                </div>
                {r.status === "pending" && (
                  <div className="flex gap-2 flex-shrink-0">
                    <Button size="sm" variant="outline" className="h-7 px-2 text-xs text-green-400 border-green-400/30 hover:bg-green-400/10"
                      onClick={() => resolve(r.id, "resolved")}>
                      <CheckCircle className="w-3 h-3 mr-1" />Resolve
                    </Button>
                    <Button size="sm" variant="outline" className="h-7 px-2 text-xs text-muted-foreground"
                      onClick={() => resolve(r.id, "dismissed")}>
                      <XCircle className="w-3 h-3 mr-1" />Dismiss
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function AppealsTab() {
  const { token } = useAuth();
  const { toast } = useToast();
  const [statusFilter, setStatusFilter] = useState("pending");
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const { data, isLoading, refetch } = useAdminFetch<{ appeals: Appeal[]; total: number }>(
    `/admin/appeals?status=${statusFilter}`,
    [statusFilter]
  );

  const handleAppeal = async (id: number, status: "resolved" | "dismissed", unban: boolean) => {
    try {
      await adminAction(token!, "PATCH", `/admin/appeals/${id}`, { status, unban });
      toast({ title: status === "resolved" ? "Appeal resolved" : "Appeal dismissed", description: unban ? "User has been unbanned." : undefined });
      refetch();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {["pending", "resolved", "dismissed", "all"].map((s) => (
          <Button key={s} size="sm" variant={statusFilter === s ? "default" : "outline"}
            onClick={() => setStatusFilter(s)} className="capitalize">{s}</Button>
        ))}
        <Button variant="ghost" size="sm" onClick={refetch}><RefreshCw className="w-4 h-4" /></Button>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 bg-card border border-border rounded-lg animate-pulse" />
          ))}
        </div>
      ) : !data?.appeals.length ? (
        <div className="text-center py-12 text-muted-foreground">
          <FileText className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p>No {statusFilter} appeals</p>
        </div>
      ) : (
        <div className="space-y-3">
          {data.appeals.map((a) => (
            <div key={a.id} className="bg-card border border-border rounded-xl overflow-hidden">
              <div
                className="p-4 cursor-pointer hover:bg-muted/10 transition-colors"
                onClick={() => setExpandedId(expandedId === a.id ? null : a.id)}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-pink-500/20 flex items-center justify-center flex-shrink-0">
                      <span className="text-xs font-bold text-pink-400">
                        {a.user?.displayName?.[0]?.toUpperCase() ?? "?"}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="font-medium text-foreground text-sm truncate">{a.user?.displayName ?? `User #${a.reporterId}`}</p>
                      <p className="text-xs text-muted-foreground truncate">@{a.user?.username} · {a.user?.email}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${
                      a.status === "pending" ? "bg-yellow-500/20 text-yellow-400" :
                      a.status === "resolved" ? "bg-green-500/20 text-green-400" :
                      "bg-muted/50 text-muted-foreground"
                    }`}>{a.status}</span>
                    <span className="text-xs text-muted-foreground">{new Date(a.createdAt).toLocaleDateString()}</span>
                  </div>
                </div>
                {a.user?.banReason && (
                  <p className="text-xs text-red-400/80 mt-2 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3 flex-shrink-0" />
                    Ban reason: {a.user.banReason}
                    {a.user.banExpiresAt && ` · until ${new Date(a.user.banExpiresAt).toLocaleDateString()}`}
                  </p>
                )}
              </div>

              {expandedId === a.id && (
                <div className="border-t border-border p-4 space-y-4 bg-muted/5">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Appeal Letter</p>
                    <div className="bg-background/60 border border-border rounded-lg p-3 text-sm text-foreground leading-relaxed whitespace-pre-wrap">
                      {a.details ?? "No letter provided."}
                    </div>
                  </div>

                  {a.status === "pending" && (
                    <div className="flex gap-2 flex-wrap">
                      <Button
                        size="sm"
                        className="bg-green-500 hover:bg-green-600 text-white"
                        onClick={() => handleAppeal(a.id, "resolved", true)}
                      >
                        <CheckCircle className="w-3 h-3 mr-1.5" />Accept & Unban
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-green-400 border-green-400/30"
                        onClick={() => handleAppeal(a.id, "resolved", false)}
                      >
                        <CheckCircle className="w-3 h-3 mr-1.5" />Resolve (keep ban)
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-muted-foreground"
                        onClick={() => handleAppeal(a.id, "dismissed", false)}
                      >
                        <XCircle className="w-3 h-3 mr-1.5" />Dismiss
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function AnnouncementsTab() {
  const { token } = useAuth();
  const { toast } = useToast();
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [creating, setCreating] = useState(false);

  const { data, isLoading, refetch } = useAdminFetch<Announcement[]>("/admin/announcements");

  const handleCreate = async () => {
    if (!title.trim() || !content.trim()) {
      toast({ title: "Title and content are required", variant: "destructive" });
      return;
    }
    setCreating(true);
    try {
      await adminAction(token!, "POST", "/admin/announcements", { title, content });
      setTitle("");
      setContent("");
      toast({ title: "Announcement posted!" });
      refetch();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Delete this announcement?")) return;
    try {
      await adminAction(token!, "DELETE", `/admin/announcements/${id}`);
      toast({ title: "Deleted" });
      refetch();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-card border border-border rounded-xl p-4 space-y-3">
        <h3 className="font-semibold text-sm text-foreground flex items-center gap-2">
          <Plus className="w-4 h-4" />New Announcement
        </h3>
        <Input placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
        <textarea
          placeholder="Announcement content..."
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={4}
          className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground resize-none focus:outline-none focus:border-primary transition-colors"
        />
        <Button onClick={handleCreate} disabled={creating} className="bg-gradient-to-r from-primary to-violet-500 hover:opacity-90">
          {creating ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Megaphone className="w-4 h-4 mr-2" />}
          Post Announcement
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-20 bg-card border border-border rounded-lg animate-pulse" />
          ))}
        </div>
      ) : !data?.length ? (
        <div className="text-center py-8 text-muted-foreground">
          <Megaphone className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p>No announcements yet</p>
        </div>
      ) : (
        <div className="space-y-2">
          {data.map((a) => (
            <div key={a.id} className="bg-card border border-border rounded-xl p-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <h4 className="font-semibold text-foreground">{a.title}</h4>
                  <p className="text-sm text-muted-foreground mt-1">{a.content}</p>
                  <p className="text-xs text-muted-foreground mt-2">{new Date(a.createdAt).toLocaleString()}</p>
                </div>
                <Button size="sm" variant="ghost" className="text-red-400 hover:text-red-300 hover:bg-red-400/10"
                  onClick={() => handleDelete(a.id)}>
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ActivityTab() {
  const [logType, setLogType] = useState<"login" | "admin">("login");
  const [page, setPage] = useState(1);
  const { data, isLoading, refetch } = useAdminFetch<{ logs: (LoginEntry | AdminLog)[]; total: number }>(
    `/admin/activity?type=${logType}&page=${page}&limit=30`,
    [logType, page]
  );

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Button size="sm" variant={logType === "login" ? "default" : "outline"} onClick={() => { setLogType("login"); setPage(1); }}>
          Login History
        </Button>
        <Button size="sm" variant={logType === "admin" ? "default" : "outline"} onClick={() => { setLogType("admin"); setPage(1); }}>
          Admin Actions
        </Button>
        <Button variant="ghost" size="sm" onClick={refetch}><RefreshCw className="w-4 h-4" /></Button>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="h-12 bg-card border border-border rounded-lg animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-border overflow-hidden">
          {logType === "login" ? (
            <table className="w-full text-sm">
              <thead className="bg-muted/30 border-b border-border">
                <tr>
                  <th className="text-left p-3 text-muted-foreground font-medium">Email</th>
                  <th className="text-left p-3 text-muted-foreground font-medium hidden md:table-cell">IP</th>
                  <th className="text-left p-3 text-muted-foreground font-medium">Result</th>
                  <th className="text-left p-3 text-muted-foreground font-medium hidden sm:table-cell">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(data?.logs as LoginEntry[]).map((l) => (
                  <tr key={l.id} className="hover:bg-muted/10">
                    <td className="p-3 text-foreground">{l.email}</td>
                    <td className="p-3 text-muted-foreground hidden md:table-cell">{l.ipAddress ?? "—"}</td>
                    <td className="p-3">
                      {l.success ? (
                        <span className="text-xs text-green-400 flex items-center gap-1"><CheckCircle className="w-3 h-3" />Success</span>
                      ) : (
                        <span className="text-xs text-red-400 flex items-center gap-1"><XCircle className="w-3 h-3" />{l.failReason ?? "Failed"}</span>
                      )}
                    </td>
                    <td className="p-3 text-muted-foreground text-xs hidden sm:table-cell">{new Date(l.createdAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-muted/30 border-b border-border">
                <tr>
                  <th className="text-left p-3 text-muted-foreground font-medium">Admin</th>
                  <th className="text-left p-3 text-muted-foreground font-medium">Action</th>
                  <th className="text-left p-3 text-muted-foreground font-medium hidden md:table-cell">Target</th>
                  <th className="text-left p-3 text-muted-foreground font-medium hidden sm:table-cell">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(data?.logs as AdminLog[]).map((l) => (
                  <tr key={l.id} className="hover:bg-muted/10">
                    <td className="p-3 text-foreground">#{l.adminId}</td>
                    <td className="p-3">
                      <span className="text-xs bg-violet-500/20 text-violet-400 px-2 py-0.5 rounded-full">
                        {l.action.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="p-3 text-muted-foreground hidden md:table-cell">
                      {l.targetType} #{l.targetId}{l.details ? ` · ${l.details}` : ""}
                    </td>
                    <td className="p-3 text-muted-foreground text-xs hidden sm:table-cell">{new Date(l.createdAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {data && data.total > 30 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">{data.total} entries · Page {page}</p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <Button variant="outline" size="sm" disabled={data.logs.length < 30} onClick={() => setPage(p => p + 1)}>
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

const TABS = [
  { id: "overview", label: "Overview", icon: BarChart3 },
  { id: "users", label: "Users", icon: Users },
  { id: "appeals", label: "Appeals", icon: FileText },
  { id: "reports", label: "Reports", icon: Flag },
  { id: "announcements", label: "Announcements", icon: Megaphone },
  { id: "activity", label: "Activity", icon: Activity },
];

export default function AdminPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState("overview");

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-5xl mx-auto px-4 py-6">
        {/* Header */}
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500 to-primary flex items-center justify-center shadow-lg shadow-primary/20">
            <Shield className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-foreground">Admin Panel</h1>
            <p className="text-xs text-muted-foreground">Logged in as {user?.displayName}</p>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 overflow-x-auto pb-2 mb-6 scrollbar-none">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-all ${
                  activeTab === tab.id
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/30"
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Content */}
        {activeTab === "overview" && <OverviewTab />}
        {activeTab === "users" && <UsersTab />}
        {activeTab === "appeals" && <AppealsTab />}
        {activeTab === "reports" && <ReportsTab />}
        {activeTab === "announcements" && <AnnouncementsTab />}
        {activeTab === "activity" && <ActivityTab />}
      </div>
    </div>
  );
}
