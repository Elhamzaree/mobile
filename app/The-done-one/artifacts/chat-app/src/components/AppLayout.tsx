import { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { Home, Search, Users, User, Settings, Zap, Shield } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { UserAvatar } from "./UserAvatar";
import { useListIncomingRequests } from "@workspace/api-client-react";

interface AppLayoutProps {
  children: ReactNode;
  title?: string;
  showBack?: boolean;
  backHref?: string;
  headerRight?: ReactNode;
}

const navItems = [
  { href: "/", icon: Home, label: "Chats" },
  { href: "/search", icon: Search, label: "Search" },
  { href: "/requests", icon: Users, label: "Requests" },
  { href: "/profile", icon: User, label: "Profile" },
  { href: "/settings", icon: Settings, label: "Settings" },
];

export function AppLayout({ children, title, showBack, backHref, headerRight }: AppLayoutProps) {
  const { user, isAdmin } = useAuth();
  const [location] = useLocation();
  const { data: incoming } = useListIncomingRequests();
  const pendingCount = incoming?.length ?? 0;

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      {/* Sidebar */}
      <aside className="hidden sm:flex flex-col w-16 lg:w-60 border-r border-border bg-sidebar flex-shrink-0">
        {/* Logo */}
        <div className="flex items-center gap-3 px-3 lg:px-4 py-4 border-b border-border">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-primary to-violet-500 flex items-center justify-center flex-shrink-0 shadow-md shadow-primary/25">
            <Zap className="w-4 h-4 text-white" fill="white" />
          </div>
          <span className="hidden lg:block font-bold text-foreground text-base tracking-tight bg-gradient-to-r from-primary to-violet-400 bg-clip-text text-transparent">ElhamChat</span>
        </div>

        {/* Nav */}
        <nav className="flex-1 py-3 space-y-0.5 px-2">
          {navItems.map(({ href, icon: Icon, label }) => {
            const isActive = href === "/" ? location === "/" : location.startsWith(href);
            return (
              <Link key={href} href={href}>
                <div
                  data-testid={`nav-${label.toLowerCase()}`}
                  className={`relative flex items-center gap-3 px-2.5 lg:px-3 py-2.5 rounded-xl transition-all duration-150 cursor-pointer group ${
                    isActive
                      ? "bg-primary/15 text-primary shadow-sm"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground"
                  }`}
                >
                  {isActive && (
                    <span className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 bg-primary rounded-r-full" />
                  )}
                  <div className="relative flex-shrink-0">
                    <Icon className="w-[18px] h-[18px]" strokeWidth={isActive ? 2.5 : 2} />
                    {label === "Requests" && pendingCount > 0 && (
                      <span className="absolute -top-1.5 -right-1.5 min-w-4 h-4 bg-primary text-primary-foreground text-[10px] font-bold rounded-full flex items-center justify-center px-0.5 animate-pulse">
                        {pendingCount > 9 ? "9+" : pendingCount}
                      </span>
                    )}
                  </div>
                  <span className="hidden lg:block text-sm font-medium">{label}</span>
                </div>
              </Link>
            );
          })}
          {isAdmin && (
            <Link href="/admin">
              <div
                className={`relative flex items-center gap-3 px-2.5 lg:px-3 py-2.5 rounded-xl transition-all duration-150 cursor-pointer group ${
                  location.startsWith("/admin")
                    ? "bg-violet-500/15 text-violet-400 shadow-sm"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                {location.startsWith("/admin") && (
                  <span className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 bg-violet-400 rounded-r-full" />
                )}
                <Shield className="w-[18px] h-[18px] flex-shrink-0" strokeWidth={location.startsWith("/admin") ? 2.5 : 2} />
                <span className="hidden lg:block text-sm font-medium">Admin</span>
              </div>
            </Link>
          )}
        </nav>

        {/* User at bottom */}
        {user && (
          <div className="px-2 pb-3 border-t border-border pt-3">
            <Link href="/profile">
              <div className="flex items-center gap-2.5 px-2.5 py-2.5 rounded-xl hover:bg-accent cursor-pointer transition-colors group">
                <UserAvatar displayName={user.displayName} avatarUrl={user.avatarUrl} isOnline={true} size="sm" />
                <div className="hidden lg:block overflow-hidden flex-1">
                  <p className="text-xs font-semibold text-foreground truncate leading-tight">{user.displayName}</p>
                  <p className="text-[11px] text-muted-foreground truncate">@{user.username}</p>
                </div>
              </div>
            </Link>
          </div>
        )}
      </aside>

      {/* Main */}
      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
        {/* Header */}
        {title !== undefined && (
          <header className="flex items-center justify-between px-4 h-14 border-b border-border bg-sidebar/40 backdrop-blur flex-shrink-0">
            <div className="flex items-center gap-3">
              {showBack && backHref && (
                <Link href={backHref}>
                  <button className="w-8 h-8 flex items-center justify-center rounded-xl hover:bg-accent transition-colors text-muted-foreground hover:text-foreground active:scale-95">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                    </svg>
                  </button>
                </Link>
              )}
              <h1 className="font-semibold text-foreground text-base">{title}</h1>
            </div>
            {headerRight && <div className="flex items-center gap-2">{headerRight}</div>}
          </header>
        )}

        {/* Content */}
        <main className="flex-1 overflow-hidden">
          {children}
        </main>

        {/* Bottom nav (mobile) */}
        <nav className="sm:hidden flex border-t border-border bg-sidebar flex-shrink-0 safe-area-bottom">
          {navItems.map(({ href, icon: Icon, label }) => {
            const isActive = href === "/" ? location === "/" : location.startsWith(href);
            return (
              <Link key={href} href={href} className="flex-1">
                <div
                  data-testid={`mobile-nav-${label.toLowerCase()}`}
                  className={`relative flex flex-col items-center gap-1 py-2.5 transition-all duration-150 ${
                    isActive ? "text-primary" : "text-muted-foreground active:text-foreground"
                  }`}
                >
                  <div className="relative">
                    <Icon className="w-5 h-5" strokeWidth={isActive ? 2.5 : 2} />
                    {label === "Requests" && pendingCount > 0 && (
                      <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-primary text-primary-foreground text-[8px] font-bold rounded-full flex items-center justify-center animate-pulse">
                        {pendingCount > 9 ? "9" : pendingCount}
                      </span>
                    )}
                  </div>
                  <span className={`text-[10px] font-medium ${isActive ? "font-semibold" : ""}`}>{label}</span>
                  {isActive && (
                    <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-4 h-0.5 bg-primary rounded-t-full" />
                  )}
                </div>
              </Link>
            );
          })}
          {isAdmin && (
            <Link href="/admin" className="flex-1">
              <div className={`relative flex flex-col items-center gap-1 py-2.5 transition-all duration-150 ${
                location.startsWith("/admin") ? "text-violet-400" : "text-muted-foreground active:text-foreground"
              }`}>
                <Shield className="w-5 h-5" strokeWidth={location.startsWith("/admin") ? 2.5 : 2} />
                <span className="text-[10px] font-medium">Admin</span>
                {location.startsWith("/admin") && (
                  <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-4 h-0.5 bg-violet-400 rounded-t-full" />
                )}
              </div>
            </Link>
          )}
        </nav>
      </div>
    </div>
  );
}
