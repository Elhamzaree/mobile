import { useState, useEffect } from "react";
import { AppLayout } from "@/components/AppLayout";
import {
  Moon, Sun, ShieldBan, Users, Zap, User, Bell, Lock, Shield,
  Info, LogOut, ChevronRight, Phone, Mail, Flag, Star,
} from "lucide-react";
import { Link, useLocation } from "wouter";
import { FeedbackButton } from "@/components/FeedbackModal";
import { useAuth } from "@/contexts/AuthContext";

const APP_VERSION = "1.0.0";

function SettingsRow({
  icon,
  label,
  description,
  href,
  onClick,
  danger,
  children,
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
      {children ?? (
        !onClick || href ? (
          <ChevronRight className="w-4 h-4 text-muted-foreground flex-shrink-0" />
        ) : null
      )}
    </div>
  );

  if (href) {
    return <Link href={href}><div>{inner}</div></Link>;
  }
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

export default function SettingsPage() {
  const { user, logout } = useAuth();
  const [, setLocation] = useLocation();
  const [isDark, setIsDark] = useState(() => {
    const stored = localStorage.getItem("theme");
    if (stored) return stored === "dark";
    return true;
  });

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
              <div className="w-14 h-14 rounded-full bg-gradient-to-br from-primary to-violet-500 flex items-center justify-center text-white font-bold text-xl shadow-lg shadow-primary/20 flex-shrink-0">
                {user?.displayName?.[0]?.toUpperCase() ?? "?"}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-foreground truncate">{user?.displayName ?? "—"}</p>
                <p className="text-sm text-muted-foreground truncate">@{user?.username ?? "—"}</p>
                <p className="text-xs text-primary mt-0.5">Edit profile</p>
              </div>
              <ChevronRight className="w-5 h-5 text-muted-foreground flex-shrink-0" />
            </div>
          </Link>

          {/* Account */}
          <Section title="Account">
            <SettingsRow icon={<User className="w-4 h-4" />} label="Profile" description="Name, photo, bio" href="/profile" />
            <SettingsRow icon={<Bell className="w-4 h-4" />} label="Notifications" description="Call alerts, message sounds" onClick={() => {}}>
              <span className="text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded-full">On</span>
            </SettingsRow>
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
          </Section>

          {/* Security */}
          <Section title="Security">
            <SettingsRow icon={<Lock className="w-4 h-4" />} label="Account security" description="Password, session management" onClick={() => {}}>
              <span className="text-xs text-emerald-400 font-medium">Protected</span>
            </SettingsRow>
            <SettingsRow icon={<Shield className="w-4 h-4" />} label="Privacy & Safety" description="Who can contact you" onClick={() => {}}>
              <ChevronRight className="w-4 h-4 text-muted-foreground" />
            </SettingsRow>
          </Section>

          {/* Appearance */}
          <Section title="Appearance">
            <div
              data-testid="toggle-dark-mode"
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
              <div className={`w-11 h-6 rounded-full transition-all duration-200 ${isDark ? "bg-primary" : "bg-muted"} relative flex-shrink-0 shadow-inner`}>
                <div className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow-sm transition-transform duration-200 ${isDark ? "translate-x-5" : "translate-x-0"}`} />
              </div>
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
            <SettingsRow icon={<Phone className="w-4 h-4" />} label="Contact support" description="Get help with your account" onClick={() => {}}>
              <ChevronRight className="w-4 h-4 text-muted-foreground" />
            </SettingsRow>
            <SettingsRow icon={<Flag className="w-4 h-4" />} label="Report a problem" description="Help us improve ElhamChat" onClick={() => {}}>
              <ChevronRight className="w-4 h-4 text-muted-foreground" />
            </SettingsRow>
          </Section>

          {/* About This App */}
          <div className="bg-card border border-border rounded-2xl overflow-hidden">
            <SectionHeader title="About This App" />

            {/* App icon + version */}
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

            {/* Mission text */}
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

            {/* Contact / version links */}
            <div className="divide-y divide-border">
              <SettingsRow
                icon={<Mail className="w-4 h-4" />}
                label="Contact support"
                description="elhamchat.support@gmail.com"
                onClick={() => {}}
              >
                <ChevronRight className="w-4 h-4 text-muted-foreground" />
              </SettingsRow>
              <SettingsRow
                icon={<Flag className="w-4 h-4" />}
                label="Report a problem"
                description="Help improve the experience"
                onClick={() => {}}
              >
                <ChevronRight className="w-4 h-4 text-muted-foreground" />
              </SettingsRow>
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
