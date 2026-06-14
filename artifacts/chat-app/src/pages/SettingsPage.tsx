import { useState, useEffect } from "react";
import { AppLayout } from "@/components/AppLayout";
import {
  Moon, Sun, ShieldBan, Users, Zap, User, Bell, Lock, Shield,
  Info, LogOut, ChevronRight, Mail, Flag, Star, X, Send,
  Phone, MessageSquare, ChevronDown, CheckCircle, Search, UserCheck,
} from "lucide-react";
import { Link, useLocation } from "wouter";
import { FeedbackButton } from "@/components/FeedbackModal";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UserAvatar } from "@/components/UserAvatar";
import { useListFriends } from "@workspace/api-client-react";

const APP_VERSION = "1.0.0";

function SettingsRow({
  icon, label, description, href, onClick, danger, children,
}: {
  icon: React.ReactNode;
  label: string;
  description?: string;
  href?: string;
  onClick?: () => void;
  danger?: boolean;
  children?: React.ReactNode;
}) {
  const inner = (
    <div
      onClick={onClick}
      className={`flex items-center gap-3 px-4 py-4 transition-colors cursor-pointer active:bg-accent/80 ${danger ? "hover:bg-red-500/5" : "hover:bg-accent"}`}
    >
      <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${danger ? "bg-red-500/10" : "bg-muted/60"}`}>
        <span className={danger ? "text-red-500" : "text-muted-foreground"}>{icon}</span>
      </div>
      <div className="flex-1 min-w-0">
        <p className={`text-sm font-medium ${danger ? "text-red-500" : "text-foreground"}`}>{label}</p>
        {description && <p className="text-xs text-muted-foreground mt-0.5">{description}</p>}
      </div>
      {children !== undefined ? children : (
        <ChevronRight className="w-4 h-4 text-muted-foreground flex-shrink-0" />
      )}
    </div>
  );
  if (href) return <Link href={href}><div>{inner}</div></Link>;
  return inner;
}

function SectionHeader({ title }: { title: string }) {
  return (
    <div className="px-4 py-3 border-b border-border">
      <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{title}</h3>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-card border border-border rounded-2xl overflow-hidden">
      <SectionHeader title={title} />
      <div className="divide-y divide-border">{children}</div>
    </div>
  );
}

function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!value)}
      className={`w-11 h-6 rounded-full transition-all duration-200 ${value ? "bg-primary" : "bg-muted"} relative flex-shrink-0 shadow-inner`}
    >
      <div className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow-sm transition-transform duration-200 ${value ? "translate-x-5" : "translate-x-0"}`} />
    </button>
  );
}

function ToggleRow({ icon, label, description, value, onChange }: {
  icon: React.ReactNode; label: string; description?: string; value: boolean; onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-3.5">
      <div className="w-8 h-8 rounded-lg bg-muted/50 flex items-center justify-center flex-shrink-0 text-muted-foreground">
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-foreground">{label}</p>
        {description && <p className="text-xs text-muted-foreground mt-0.5">{description}</p>}
      </div>
      <Toggle value={value} onChange={onChange} />
    </div>
  );
}

function NotificationsPanel() {
  const [msgSound, setMsgSound] = useState(() => localStorage.getItem("notif_msg_sound") !== "false");
  const [callAlert, setCallAlert] = useState(() => localStorage.getItem("notif_call_alert") !== "false");
  const [pushNotif, setPushNotif] = useState(() => localStorage.getItem("notif_push") !== "false");

  const save = (key: string, value: boolean) => {
    localStorage.setItem(key, String(value));
  };

  return (
    <div className="px-2 pb-2 pt-1 bg-muted/10 border-t border-border">
      <div className="divide-y divide-border/50">
        <ToggleRow
          icon={<Bell className="w-3.5 h-3.5" />}
          label="Push notifications"
          description="Get notified when the app is closed"
          value={pushNotif}
          onChange={(v) => { setPushNotif(v); save("notif_push", v); if (v) Notification.requestPermission().catch(() => {}); }}
        />
        <ToggleRow
          icon={<MessageSquare className="w-3.5 h-3.5" />}
          label="Message sounds"
          description="Play sound on new messages"
          value={msgSound}
          onChange={(v) => { setMsgSound(v); save("notif_msg_sound", v); }}
        />
        <ToggleRow
          icon={<Phone className="w-3.5 h-3.5" />}
          label="Call alerts"
          description="Ringtone for incoming calls"
          value={callAlert}
          onChange={(v) => { setCallAlert(v); save("notif_call_alert", v); }}
        />
      </div>
    </div>
  );
}

const PRIV_OPTIONS = [
  { value: "everyone", label: "Everyone" },
  { value: "friends", label: "Friends" },
  { value: "custom", label: "Custom" },
  { value: "nobody", label: "Nobody" },
];

function loadIds(key: string): number[] {
  try { return JSON.parse(localStorage.getItem(key) ?? "[]"); } catch { return []; }
}

interface Friend {
  id: number;
  displayName: string;
  username: string;
  avatarUrl?: string | null;
}

function FriendPicker({
  selectedIds,
  onChange,
  friends,
  loading,
}: {
  selectedIds: number[];
  onChange: (ids: number[]) => void;
  friends: Friend[];
  loading: boolean;
}) {
  const [search, setSearch] = useState("");
  const filtered = friends.filter(
    (f) =>
      f.displayName.toLowerCase().includes(search.toLowerCase()) ||
      f.username.toLowerCase().includes(search.toLowerCase()),
  );

  const toggle = (id: number) => {
    onChange(
      selectedIds.includes(id)
        ? selectedIds.filter((x) => x !== id)
        : [...selectedIds, id],
    );
  };

  return (
    <div className="mt-2 rounded-xl border border-border bg-background overflow-hidden">
      {/* Search */}
      <div className="px-3 pt-3 pb-2 border-b border-border">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
          <Input
            placeholder="Search friends..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8 h-8 text-xs bg-muted/30"
          />
        </div>
        {selectedIds.length > 0 && (
          <p className="text-xs text-primary mt-1.5 font-medium">
            {selectedIds.length} friend{selectedIds.length !== 1 ? "s" : ""} selected
          </p>
        )}
      </div>

      {/* List */}
      <div className="max-h-52 overflow-y-auto divide-y divide-border/50">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 px-3 py-2.5 animate-pulse">
              <div className="w-8 h-8 rounded-full bg-muted flex-shrink-0" />
              <div className="flex-1 h-3 bg-muted rounded" />
            </div>
          ))
        ) : filtered.length === 0 ? (
          <div className="px-3 py-5 text-center text-xs text-muted-foreground">
            {search ? "No friends match your search" : "You have no friends yet"}
          </div>
        ) : (
          filtered.map((f) => {
            const selected = selectedIds.includes(f.id);
            return (
              <button
                key={f.id}
                onClick={() => toggle(f.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors ${
                  selected ? "bg-primary/5" : "hover:bg-muted/30"
                }`}
              >
                <UserAvatar displayName={f.displayName} avatarUrl={f.avatarUrl} size="sm" />
                <div className="flex-1 min-w-0">
                  <p className={`text-sm font-medium truncate ${selected ? "text-primary" : "text-foreground"}`}>
                    {f.displayName}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">@{f.username}</p>
                </div>
                <div
                  className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all ${
                    selected
                      ? "bg-primary border-primary"
                      : "border-border"
                  }`}
                >
                  {selected && <CheckCircle className="w-3 h-3 text-white" />}
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

function PrivacySetting({
  label,
  storageKey,
  storageIdsKey,
  friends,
  loadingFriends,
}: {
  label: string;
  storageKey: string;
  storageIdsKey: string;
  friends: Friend[];
  loadingFriends: boolean;
}) {
  const [value, setValue] = useState(() => localStorage.getItem(storageKey) ?? "friends");
  const [customIds, setCustomIds] = useState<number[]>(() => loadIds(storageIdsKey));

  const handleOption = (opt: string) => {
    setValue(opt);
    localStorage.setItem(storageKey, opt);
  };

  const handleIds = (ids: number[]) => {
    setCustomIds(ids);
    localStorage.setItem(storageIdsKey, JSON.stringify(ids));
  };

  const customSummary = customIds.length === 0
    ? "Pick specific friends below"
    : `${customIds.length} friend${customIds.length !== 1 ? "s" : ""} selected`;

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{label}</p>
      <div className="flex flex-wrap gap-2">
        {PRIV_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            onClick={() => handleOption(opt.value)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
              value === opt.value
                ? "bg-primary/10 border-primary/40 text-primary"
                : "bg-background border-border text-muted-foreground hover:border-primary/30"
            }`}
          >
            {opt.value === "custom" && value === "custom" ? (
              <span className="flex items-center gap-1">
                <UserCheck className="w-3 h-3" />{customSummary}
              </span>
            ) : opt.label}
          </button>
        ))}
      </div>

      {value === "custom" && (
        <FriendPicker
          selectedIds={customIds}
          onChange={handleIds}
          friends={friends}
          loading={loadingFriends}
        />
      )}
    </div>
  );
}

function PrivacyPanel() {
  const [readReceipts, setReadReceipts] = useState(() => localStorage.getItem("priv_read_receipts") !== "false");
  const { data: friendsData, isLoading: loadingFriends } = useListFriends();
  const friends: Friend[] = (friendsData ?? []).map((f: any) => ({
    id: f.id,
    displayName: f.displayName,
    username: f.username,
    avatarUrl: f.avatarUrl,
  }));

  return (
    <div className="px-4 pb-4 pt-3 bg-muted/10 border-t border-border space-y-5">
      <PrivacySetting
        label="Who can call me"
        storageKey="priv_who_can_call"
        storageIdsKey="priv_call_custom_ids"
        friends={friends}
        loadingFriends={loadingFriends}
      />
      <PrivacySetting
        label="Who can message me"
        storageKey="priv_who_can_dm"
        storageIdsKey="priv_dm_custom_ids"
        friends={friends}
        loadingFriends={loadingFriends}
      />
      <div className="flex items-center justify-between pt-1 border-t border-border/50">
        <div>
          <p className="text-sm font-medium text-foreground">Read receipts</p>
          <p className="text-xs text-muted-foreground">Show when you've read messages</p>
        </div>
        <Toggle value={readReceipts} onChange={(v) => { setReadReceipts(v); localStorage.setItem("priv_read_receipts", String(v)); }} />
      </div>
    </div>
  );
}

function ReportProblemPanel({ onClose }: { onClose: () => void }) {
  const { token, user } = useAuth();
  const [text, setText] = useState("");
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);

  const handleSend = async () => {
    if (!text.trim()) return;
    setSending(true);
    try {
      const apiBase = (import.meta.env.VITE_API_URL as string | undefined) ?? "/api";
      await fetch(`${apiBase}/reports`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ reason: "bug_report", details: text.trim() }),
      });
      setSent(true);
    } catch {
      setSent(true);
    } finally {
      setSending(false);
    }
  };

  if (sent) {
    return (
      <div className="px-4 pb-4 pt-3 bg-muted/10 border-t border-border flex flex-col items-center gap-3 py-5">
        <CheckCircle className="w-8 h-8 text-green-400" />
        <p className="text-sm font-medium text-foreground">Report sent! Thank you.</p>
        <p className="text-xs text-muted-foreground text-center">We'll look into this as soon as possible.</p>
        <button onClick={onClose} className="text-xs text-primary font-medium mt-1">Close</button>
      </div>
    );
  }

  return (
    <div className="px-4 pb-4 pt-3 bg-muted/10 border-t border-border space-y-3">
      <p className="text-xs text-muted-foreground">Describe the problem you're experiencing:</p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="E.g. The app crashes when I open a chat, or images are not loading..."
        rows={4}
        className="w-full bg-background border border-border rounded-xl px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground resize-none focus:outline-none focus:border-primary transition-colors"
      />
      <div className="flex gap-2">
        <Button variant="outline" size="sm" className="flex-1" onClick={onClose}>Cancel</Button>
        <Button size="sm" className="flex-1 bg-primary" onClick={handleSend} disabled={!text.trim() || sending}>
          {sending ? "Sending..." : <><Send className="w-3.5 h-3.5 mr-1.5" />Send Report</>}
        </Button>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const { user, logout } = useAuth();
  const [, setLocation] = useLocation();
  const [isDark, setIsDark] = useState(() => {
    const stored = localStorage.getItem("theme");
    if (stored) return stored === "dark";
    return true;
  });
  const [showNotifs, setShowNotifs] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [showReport, setShowReport] = useState(false);

  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
    }
  }, [isDark]);

  const handleLogout = () => {
    logout();
    setLocation("/login");
  };

  return (
    <AppLayout title="Settings">
      <div className="h-full overflow-y-auto">
        <div className="max-w-lg mx-auto px-4 py-6 space-y-4">

          {/* Profile card */}
          <Link href="/profile">
            <div className="bg-card border border-border rounded-2xl p-4 flex items-center gap-4 hover:bg-accent transition-colors cursor-pointer active:bg-accent/80">
              <UserAvatar
                displayName={user?.displayName ?? "?"}
                avatarUrl={user?.avatarUrl}
                isOnline={true}
                size="lg"
                className="flex-shrink-0"
              />
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-foreground truncate">{user?.displayName ?? "—"}</p>
                <p className="text-sm text-muted-foreground truncate">@{user?.username ?? "—"}</p>
                <p className="text-xs text-primary mt-0.5">Edit profile →</p>
              </div>
            </div>
          </Link>

          {/* Account */}
          <Section title="Account">
            <SettingsRow icon={<User className="w-4 h-4" />} label="Profile" description="Name, photo, bio" href="/profile" />
            <div>
              <SettingsRow
                icon={<Bell className="w-4 h-4" />}
                label="Notifications"
                description="Sounds, alerts and push"
                onClick={() => { setShowNotifs(p => !p); setShowPrivacy(false); setShowReport(false); }}
              >
                <ChevronDown className={`w-4 h-4 text-muted-foreground flex-shrink-0 transition-transform duration-200 ${showNotifs ? "rotate-180" : ""}`} />
              </SettingsRow>
              {showNotifs && <NotificationsPanel />}
            </div>
          </Section>

          {/* Privacy */}
          <Section title="Privacy">
            <SettingsRow
              icon={<ShieldBan className="w-4 h-4" />}
              label="Blocked users"
              description="Manage who you've blocked"
              href="/blocked"
            />
            <SettingsRow
              icon={<Users className="w-4 h-4" />}
              label="Friend requests"
              description="Manage pending requests"
              href="/requests"
            />
            <div>
              <SettingsRow
                icon={<Shield className="w-4 h-4" />}
                label="Privacy & Safety"
                description="Who can contact and call you"
                onClick={() => { setShowPrivacy(p => !p); setShowNotifs(false); setShowReport(false); }}
              >
                <ChevronDown className={`w-4 h-4 text-muted-foreground flex-shrink-0 transition-transform duration-200 ${showPrivacy ? "rotate-180" : ""}`} />
              </SettingsRow>
              {showPrivacy && <PrivacyPanel />}
            </div>
          </Section>

          {/* Security */}
          <Section title="Security">
            <SettingsRow
              icon={<Lock className="w-4 h-4" />}
              label="Change Password"
              description="Update your account password"
              href="/change-password"
            />
          </Section>

          {/* Appearance */}
          <Section title="Appearance">
            <div
              className="flex items-center justify-between px-4 py-4 hover:bg-accent transition-colors cursor-pointer active:bg-accent/80"
              onClick={() => setIsDark(!isDark)}
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-muted/60 flex items-center justify-center flex-shrink-0">
                  {isDark ? <Moon className="w-4 h-4 text-muted-foreground" /> : <Sun className="w-4 h-4 text-amber-500" />}
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">Dark mode</p>
                  <p className="text-xs text-muted-foreground">{isDark ? "Currently dark" : "Currently light"}</p>
                </div>
              </div>
              <Toggle value={isDark} onChange={setIsDark} />
            </div>
          </Section>

          {/* Support */}
          <Section title="Support">
            <div>
              <FeedbackButton
                variant="button"
                prefillName={user?.displayName ?? ""}
                prefillEmail={user?.email ?? ""}
              />
            </div>
            <SettingsRow
              icon={<Mail className="w-4 h-4" />}
              label="Contact support"
              description="elhamchat.support@gmail.com"
              onClick={() => window.open("mailto:elhamchat.support@gmail.com", "_blank")}
            />
            <div>
              <SettingsRow
                icon={<Flag className="w-4 h-4" />}
                label="Report a problem"
                description="Help us improve ElhamChat"
                onClick={() => { setShowReport(p => !p); setShowNotifs(false); setShowPrivacy(false); }}
              >
                <ChevronDown className={`w-4 h-4 text-muted-foreground flex-shrink-0 transition-transform duration-200 ${showReport ? "rotate-180" : ""}`} />
              </SettingsRow>
              {showReport && <ReportProblemPanel onClose={() => setShowReport(false)} />}
            </div>
          </Section>

          {/* About This App */}
          <div className="bg-card border border-border rounded-2xl overflow-hidden">
            <SectionHeader title="About This App" />

            <div className="px-4 pt-5 pb-4 flex items-center gap-4 border-b border-border">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-primary to-violet-500 flex items-center justify-center shadow-lg shadow-primary/20 flex-shrink-0">
                <Zap className="w-6 h-6 text-white" fill="white" />
              </div>
              <div>
                <p className="font-semibold text-foreground text-base">ElhamChat</p>
                <p className="text-xs text-muted-foreground mt-0.5">Version {APP_VERSION}</p>
                <div className="flex items-center gap-1 mt-1">
                  {[1, 2, 3, 4, 5].map(i => (
                    <Star key={i} className="w-3 h-3 text-amber-400 fill-amber-400" />
                  ))}
                </div>
              </div>
            </div>

            <div className="px-5 py-5 space-y-3 text-sm text-muted-foreground leading-relaxed border-b border-border">
              <p>
                This application was created in <span className="text-foreground font-medium">Afghanistan</span> by an Afghan developer
                with the goal of providing secure and modern communication for everyone around the world.
              </p>
              <p>
                We believe privacy matters. Personal messages should stay personal. User information should never be
                misused or sacrificed for politics or unfair activities.
              </p>
              <p>
                Our mission is to build a simple, fast, and trusted messaging experience for global users.
              </p>
              <div className="pt-2 border-t border-border/60">
                <p className="text-xs text-muted-foreground/70">
                  Credits: <span className="text-foreground font-medium">By Mahmoud Elham Zaree</span>
                </p>
              </div>
            </div>

            <div className="divide-y divide-border">
              <div className="flex items-center gap-3 px-4 py-3">
                <div className="w-9 h-9 rounded-xl bg-muted/60 flex items-center justify-center flex-shrink-0">
                  <Info className="w-4 h-4 text-muted-foreground" />
                </div>
                <div className="flex-1">
                  <p className="text-sm text-muted-foreground">App version</p>
                </div>
                <span className="text-xs text-muted-foreground font-mono bg-muted px-2 py-0.5 rounded-full">{APP_VERSION}</span>
              </div>
            </div>
          </div>

          {/* Logout */}
          <div className="bg-card border border-border rounded-2xl overflow-hidden">
            <SettingsRow
              icon={<LogOut className="w-4 h-4" />}
              label="Log out"
              description="Sign out of your account"
              onClick={handleLogout}
              danger
            >
              <span />
            </SettingsRow>
          </div>

          <p className="text-center text-xs text-muted-foreground/40 pb-2">
            ElhamChat v{APP_VERSION} · Made with ❤ in Afghanistan
          </p>
        </div>
      </div>
    </AppLayout>
  );
}
