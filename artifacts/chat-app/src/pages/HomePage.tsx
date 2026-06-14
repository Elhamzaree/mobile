import { useListConversations, getListConversationsQueryKey } from "@workspace/api-client-react";
import { useEffect, useState, useCallback } from "react";
import { Link, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { AppLayout } from "@/components/AppLayout";
import { UserAvatar } from "@/components/UserAvatar";
import { CreateGroupModal } from "@/components/CreateGroupModal";
import { StatusBar, type StatusGroup, type StatusItem } from "@/components/StatusBar";
import { StatusViewer } from "@/components/StatusViewer";
import { StatusUpload } from "@/components/StatusUpload";
import { formatDistanceToNow } from "date-fns";
import { Zap, Search, Users, Plus, Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useSocket } from "@/contexts/SocketContext";

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? "/api";

interface GroupSummary {
  id: number;
  name: string;
  avatarUrl: string | null;
  memberCount: number;
  lastMessage: string | null;
  lastMessageAt: string | null;
}

function getToken() { return localStorage.getItem("chatsphere_token"); }

export default function HomePage() {
  const { data: conversations, isLoading: loadingDMs } = useListConversations();
  const { user } = useAuth();
  const { socket } = useSocket();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const [tab, setTab] = useState<"chats" | "groups">("chats");
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [showCreateGroup, setShowCreateGroup] = useState(false);

  // Status state
  const [statusGroups, setStatusGroups] = useState<StatusGroup[]>([]);
  const [myStatuses, setMyStatuses] = useState<StatusItem[]>([]);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerUserIdx, setViewerUserIdx] = useState(0);
  const [isMineView, setIsMineView] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);

  const loadStatuses = useCallback(() => {
    const token = getToken();
    const headers = { Authorization: `Bearer ${token}` };
    Promise.all([
      fetch(`${API_BASE}/statuses`, { headers }).then((r) => r.json()).catch(() => []),
      fetch(`${API_BASE}/statuses/mine`, { headers }).then((r) => r.json()).catch(() => []),
    ]).then(([groups, mine]) => {
      setStatusGroups(Array.isArray(groups) ? groups : []);
      setMyStatuses(Array.isArray(mine) ? mine : []);
    });
  }, []);

  useEffect(() => { loadStatuses(); }, [loadStatuses]);

  // Poll DMs every 10s as socket fallback
  useEffect(() => {
    const interval = setInterval(() => {
      queryClient.invalidateQueries({ queryKey: getListConversationsQueryKey() });
    }, 10000);
    return () => clearInterval(interval);
  }, [queryClient]);

  // Load groups
  const loadGroups = () => {
    const token = getToken();
    setLoadingGroups(true);
    fetch(`${API_BASE}/groups`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.json())
      .then((data) => { setGroups(Array.isArray(data) ? data : []); })
      .catch(() => {})
      .finally(() => setLoadingGroups(false));
  };

  useEffect(() => { loadGroups(); }, []);

  // Auto-switch to groups tab when user has an announcement group and no DMs yet
  useEffect(() => {
    const hasAnnouncement = groups.some((g: any) => g.isAnnouncement);
    if (hasAnnouncement && !loadingDMs && (!conversations || (conversations as any[]).length === 0)) {
      setTab("groups");
    }
  }, [groups, conversations, loadingDMs]);

  // Socket events
  useEffect(() => {
    if (!socket) return;
    const onGroupMsg = () => loadGroups();
    const onStatusNew = () => loadStatuses();
    socket.on("new_group_message", onGroupMsg);
    socket.on("status:new", onStatusNew);
    return () => {
      socket.off("new_group_message", onGroupMsg);
      socket.off("status:new", onStatusNew);
    };
  }, [socket, loadStatuses]);

  const handleGroupCreated = (group: { id: number; name: string }) => {
    setShowCreateGroup(false);
    loadGroups();
    setTab("groups");
    setLocation(`/groups/${group.id}`);
  };

  const openViewer = (idx: number) => {
    setViewerUserIdx(idx);
    setIsMineView(false);
    setViewerOpen(true);
  };

  const openMineViewer = () => {
    setIsMineView(true);
    setViewerOpen(true);
  };

  const showStatusBar = statusGroups.length > 0 || myStatuses.length > 0 || true; // always show for add button

  return (
    <AppLayout title="ElhamChat">
      <div className="h-full flex flex-col overflow-hidden">
        {/* Tab bar */}
        <div className="flex border-b border-border bg-sidebar/60 flex-shrink-0">
          <button
            onClick={() => setTab("chats")}
            className={`flex-1 py-3 text-sm font-medium transition-colors relative ${tab === "chats" ? "text-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            Chats
            {tab === "chats" && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-primary to-violet-500 rounded-t-full" />}
          </button>
          <button
            onClick={() => setTab("groups")}
            className={`flex-1 py-3 text-sm font-medium transition-colors relative ${tab === "groups" ? "text-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            Groups
            {tab === "groups" && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-primary to-violet-500 rounded-t-full" />}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {/* DM Tab */}
          {tab === "chats" && (
            <>
              {/* Status Bar */}
              <StatusBar
                groups={statusGroups}
                myStatuses={myStatuses}
                onViewStatus={openViewer}
                onViewMine={openMineViewer}
                onAddStatus={() => setUploadOpen(true)}
              />

              {loadingDMs && (
                <div className="space-y-0.5 p-2">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="flex items-center gap-3 px-3 py-3.5 rounded-xl">
                      <div className="w-10 h-10 rounded-full bg-muted animate-pulse flex-shrink-0" />
                      <div className="flex-1 space-y-2">
                        <div className="h-3.5 bg-muted rounded-lg animate-pulse" style={{ width: `${50 + (i % 3) * 20}px` }} />
                        <div className="h-3 bg-muted rounded-lg animate-pulse" style={{ width: `${100 + (i % 4) * 30}px` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {!loadingDMs && (!conversations || conversations.length === 0) && (
                <div className="flex flex-col items-center justify-center h-full text-center px-4 py-16">
                  <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-primary/20 to-violet-500/20 flex items-center justify-center mb-5 ring-1 ring-border">
                    <Zap className="w-9 h-9 text-primary" />
                  </div>
                  <h3 className="font-semibold text-foreground mb-1.5 text-lg">No conversations yet</h3>
                  <p className="text-sm text-muted-foreground max-w-xs leading-relaxed">
                    Find friends to chat with. Search for people and send a friend request.
                  </p>
                  <Link href="/search">
                    <button className="mt-5 px-5 py-2.5 bg-gradient-to-r from-primary to-violet-500 text-white rounded-xl text-sm font-medium hover:opacity-90 transition-all active:scale-95 shadow-lg shadow-primary/20 flex items-center gap-2">
                      <Search className="w-4 h-4" />
                      Find friends
                    </button>
                  </Link>
                </div>
              )}

              {!loadingDMs && conversations && conversations.length > 0 && (
                <div className="p-2 space-y-0.5">
                  {conversations.map((conv) => (
                    <Link key={conv.friendId} href={`/chat/${conv.friendId}`}>
                      <div
                        data-testid={`conversation-item-${conv.friendId}`}
                        className="flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-accent cursor-pointer transition-all duration-150 active:bg-accent/80"
                      >
                        <UserAvatar
                          displayName={conv.user.displayName}
                          avatarUrl={conv.user.avatarUrl}
                          isOnline={conv.user.isOnline}
                          size="md"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between mb-0.5">
                            <span className={`font-medium text-sm truncate ${conv.unreadCount > 0 ? "text-foreground font-semibold" : "text-foreground"}`}>
                              {conv.user.displayName}
                            </span>
                            {conv.lastMessageAt && (
                              <span className="text-[11px] text-muted-foreground flex-shrink-0 ml-2">
                                {formatDistanceToNow(new Date(conv.lastMessageAt), { addSuffix: false })}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center justify-between">
                            <p className={`text-xs truncate ${conv.unreadCount > 0 ? "text-foreground/80" : "text-muted-foreground"}`}>
                              {conv.lastMessage ? (
                                <>
                                  {conv.lastMessageSenderId === user?.id && (
                                    <span className="text-primary/70">You: </span>
                                  )}
                                  {conv.lastMessage}
                                </>
                              ) : (
                                <span className="italic">No messages yet</span>
                              )}
                            </p>
                            {conv.unreadCount > 0 && (
                              <span
                                data-testid={`unread-badge-${conv.friendId}`}
                                className="ml-2 min-w-5 h-5 bg-primary text-primary-foreground text-xs font-bold rounded-full flex items-center justify-center px-1.5 flex-shrink-0 shadow-sm animate-in zoom-in-75 duration-200"
                              >
                                {conv.unreadCount > 99 ? "99+" : conv.unreadCount}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </>
          )}

          {/* Groups Tab */}
          {tab === "groups" && (
            <>
              <div className="p-3 pb-0">
                <button
                  onClick={() => setShowCreateGroup(true)}
                  className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-dashed border-border hover:border-primary/50 hover:bg-accent/50 transition-all group"
                >
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary/20 to-violet-500/20 flex items-center justify-center group-hover:from-primary/30 group-hover:to-violet-500/30 transition-all">
                    <Plus className="w-4 h-4 text-primary" />
                  </div>
                  <span className="text-sm font-medium text-muted-foreground group-hover:text-foreground transition-colors">Create new group</span>
                </button>
              </div>

              {loadingGroups && (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="w-5 h-5 animate-spin text-primary" />
                </div>
              )}

              {!loadingGroups && groups.length === 0 && (
                <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
                  <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-primary/20 to-violet-500/20 flex items-center justify-center mb-5 ring-1 ring-border">
                    <Users className="w-9 h-9 text-primary" />
                  </div>
                  <h3 className="font-semibold text-foreground mb-1.5 text-lg">No groups yet</h3>
                  <p className="text-sm text-muted-foreground max-w-xs leading-relaxed">
                    Create a group to chat with multiple friends at once.
                  </p>
                </div>
              )}

              {!loadingGroups && groups.length > 0 && (
                <div className="p-2 space-y-0.5 mt-1">
                  {groups.map((group) => (
                    <Link key={group.id} href={`/groups/${group.id}`}>
                      <div className="flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-accent cursor-pointer transition-all duration-150 active:bg-accent/80">
                        {group.avatarUrl ? (
                          <img src={group.avatarUrl} alt={group.name} className="w-10 h-10 rounded-full object-cover flex-shrink-0" />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary/30 to-violet-500/30 flex items-center justify-center flex-shrink-0">
                            <Users className="w-5 h-5 text-primary" />
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between mb-0.5">
                            <span className="font-medium text-sm truncate text-foreground">{group.name}</span>
                            {group.lastMessageAt && (
                              <span className="text-[11px] text-muted-foreground flex-shrink-0 ml-2">
                                {formatDistanceToNow(new Date(group.lastMessageAt), { addSuffix: false })}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground truncate">
                            {group.lastMessage ?? `${group.memberCount} members`}
                          </p>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Modals */}
      {showCreateGroup && (
        <CreateGroupModal
          onClose={() => setShowCreateGroup(false)}
          onCreated={handleGroupCreated}
        />
      )}

      {uploadOpen && (
        <StatusUpload
          onClose={() => setUploadOpen(false)}
          onPosted={() => {
            setUploadOpen(false);
            loadStatuses();
          }}
        />
      )}

      {viewerOpen && (
        <StatusViewer
          groups={statusGroups}
          myStatuses={myStatuses}
          initialUserIndex={viewerUserIdx}
          isMine={isMineView}
          onClose={() => setViewerOpen(false)}
          onStatusDeleted={() => {
            setViewerOpen(false);
            loadStatuses();
          }}
        />
      )}
    </AppLayout>
  );
}
