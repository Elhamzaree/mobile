import { useRef } from "react";
import { Plus } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

export interface StatusItem {
  id: number;
  userId: number;
  type: string;
  mediaUrl: string | null;
  thumbnailUrl: string | null;
  textContent: string | null;
  bgColor: string;
  caption: string | null;
  privacy: string;
  viewCount: number;
  viewed: boolean;
  createdAt: string;
  expiresAt: string;
}

export interface StatusGroup {
  user: {
    id: number;
    displayName: string;
    username: string;
    avatarUrl: string | null;
  };
  items: StatusItem[];
  hasUnviewed: boolean;
}

interface StatusBarProps {
  groups: StatusGroup[];
  myStatuses: StatusItem[];
  onViewStatus: (groupIndex: number) => void;
  onViewMine: () => void;
  onAddStatus: () => void;
}

function StatusRing({ hasStatus, hasUnviewed, size = 56 }: { hasStatus: boolean; hasUnviewed: boolean; size?: number }) {
  if (!hasStatus) return null;
  return (
    <div
      className="absolute inset-0 rounded-full p-[2.5px]"
      style={{
        background: hasUnviewed
          ? "linear-gradient(135deg, #6366f1, #8b5cf6, #a855f7)"
          : "rgba(180,180,180,0.5)",
      }}
    >
      <div className="w-full h-full rounded-full bg-background" />
    </div>
  );
}

export function StatusBar({ groups, myStatuses, onViewStatus, onViewMine, onAddStatus }: StatusBarProps) {
  const { user } = useAuth();
  const scrollRef = useRef<HTMLDivElement>(null);
  const hasMyStatus = myStatuses.length > 0;

  return (
    <div className="border-b border-border/60 bg-sidebar/40 flex-shrink-0">
      <div
        ref={scrollRef}
        className="flex gap-4 px-4 py-3 overflow-x-auto scrollbar-none"
        style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
      >
        {/* My Status */}
        <button
          onClick={hasMyStatus ? onViewMine : onAddStatus}
          className="flex flex-col items-center gap-1.5 flex-shrink-0 group"
        >
          <div className="relative w-14 h-14">
            {hasMyStatus && (
              <StatusRing hasStatus={true} hasUnviewed={false} />
            )}
            <div className="absolute inset-[3px] rounded-full overflow-hidden bg-muted">
              {user?.avatarUrl ? (
                <img src={user.avatarUrl} alt={user.displayName} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-primary/30 to-violet-500/30 flex items-center justify-center">
                  <span className="text-lg font-semibold text-primary">
                    {(user?.displayName ?? "?")[0]?.toUpperCase()}
                  </span>
                </div>
              )}
            </div>
            {!hasMyStatus && (
              <div className="absolute bottom-0 right-0 w-5 h-5 bg-primary rounded-full flex items-center justify-center border-2 border-background shadow">
                <Plus className="w-3 h-3 text-white" />
              </div>
            )}
          </div>
          <span className="text-[10px] text-muted-foreground font-medium w-14 text-center truncate leading-tight">
            {hasMyStatus ? "My status" : "Add status"}
          </span>
        </button>

        {/* Friends' Statuses */}
        {groups.map((group, idx) => (
          <button
            key={group.user.id}
            onClick={() => onViewStatus(idx)}
            className="flex flex-col items-center gap-1.5 flex-shrink-0 group"
          >
            <div className="relative w-14 h-14">
              <StatusRing hasStatus={true} hasUnviewed={group.hasUnviewed} />
              <div className="absolute inset-[3px] rounded-full overflow-hidden bg-muted">
                {group.user.avatarUrl ? (
                  <img src={group.user.avatarUrl} alt={group.user.displayName} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-primary/30 to-violet-500/30 flex items-center justify-center">
                    <span className="text-lg font-semibold text-primary">
                      {group.user.displayName[0]?.toUpperCase()}
                    </span>
                  </div>
                )}
              </div>
            </div>
            <span className="text-[10px] text-muted-foreground font-medium w-14 text-center truncate leading-tight">
              {group.user.displayName}
            </span>
          </button>
        ))}

        {groups.length === 0 && !hasMyStatus && (
          <div className="flex items-center text-xs text-muted-foreground/60 pl-1">
            Post a status or add friends to see their updates
          </div>
        )}
      </div>
    </div>
  );
}
