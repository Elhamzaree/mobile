import { useState } from "react";
import { X, Users, Check, Loader2, Megaphone } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/UserAvatar";
import { useToast } from "@/hooks/use-toast";
import { useListFriends } from "@workspace/api-client-react";
import { useAuth } from "@/contexts/AuthContext";

interface CreateGroupModalProps {
  onClose: () => void;
  onCreated: (group: { id: number; name: string }) => void;
}

function getToken(): string | null { return localStorage.getItem("chatsphere_token"); }

export function CreateGroupModal({ onClose, onCreated }: CreateGroupModalProps) {
  const { toast } = useToast();
  const { isAdmin } = useAuth();
  const [name, setName] = useState("");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [isAnnouncement, setIsAnnouncement] = useState(false);
  const [creating, setCreating] = useState(false);

  const { data: friendsData, isLoading: loadingFriends } = useListFriends();
  const friends = friendsData ?? [];

  const toggleFriend = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleCreate = async () => {
    if (!name.trim()) {
      toast({ title: "Please enter a group name", variant: "destructive" });
      return;
    }
    if (!isAnnouncement && selectedIds.length === 0) {
      toast({ title: "Please select at least one member", variant: "destructive" });
      return;
    }

    setCreating(true);
    try {
      const body: Record<string, unknown> = { name: name.trim(), isAnnouncement };
      if (!isAnnouncement) body.memberIds = selectedIds;

      const res = await fetch("/api/groups", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create group");
      onCreated({ id: data.id, name: data.name });
    } catch (err: any) {
      toast({ title: "Failed to create group", description: err.message, variant: "destructive" });
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="bg-card border border-border rounded-2xl w-full max-w-sm animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-200 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div className="flex items-center gap-2">
            <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${isAnnouncement ? "bg-gradient-to-br from-amber-500/20 to-orange-500/20" : "bg-gradient-to-br from-primary/20 to-violet-500/20"}`}>
              {isAnnouncement ? <Megaphone className="w-4 h-4 text-amber-500" /> : <Users className="w-4 h-4 text-primary" />}
            </div>
            <h2 className="font-semibold text-sm">{isAnnouncement ? "New Announcement Channel" : "New Group"}</h2>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors p-1 rounded-lg hover:bg-accent">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Admin-only: announcement toggle */}
        {isAdmin && (
          <div className="px-5 py-3 border-b border-border">
            <button
              onClick={() => { setIsAnnouncement((v) => !v); setSelectedIds([]); }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border transition-all ${isAnnouncement ? "bg-amber-500/10 border-amber-500/30 text-amber-500" : "border-border hover:bg-accent text-muted-foreground"}`}
            >
              <Megaphone className="w-4 h-4 flex-shrink-0" />
              <div className="flex-1 text-left">
                <p className="text-sm font-medium">Announcement Channel</p>
                <p className="text-xs opacity-70">All users auto-join · Only admins can post</p>
              </div>
              <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all ${isAnnouncement ? "bg-amber-500 border-amber-500" : "border-border"}`}>
                {isAnnouncement && <Check className="w-3 h-3 text-white" />}
              </div>
            </button>
          </div>
        )}

        {/* Group name */}
        <div className="px-5 py-4 border-b border-border">
          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2 block">
            {isAnnouncement ? "Channel Name" : "Group Name"}
          </label>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={isAnnouncement ? "E.g. Announcements, Updates..." : "E.g. Family, Work Team..."}
            className="bg-background"
            maxLength={100}
            autoFocus
          />
        </div>

        {/* Member selection (only for regular groups) */}
        {!isAnnouncement && (
          <div className="px-5 py-4">
            <div className="flex items-center justify-between mb-3">
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Add Members</label>
              {selectedIds.length > 0 && (
                <span className="text-xs text-primary font-medium">{selectedIds.length} selected</span>
              )}
            </div>

            {loadingFriends ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="w-5 h-5 animate-spin text-primary" />
              </div>
            ) : friends.length === 0 ? (
              <div className="text-center py-6 text-sm text-muted-foreground">
                You have no friends to add yet. Add friends first!
              </div>
            ) : (
              <div className="space-y-1 max-h-52 overflow-y-auto -mx-1 px-1">
                {friends.map((f) => {
                  const u = f.user;
                  const selected = selectedIds.includes(u.id);
                  return (
                    <button
                      key={u.id}
                      onClick={() => toggleFriend(u.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all ${selected ? "bg-primary/10 border border-primary/20" : "hover:bg-accent border border-transparent"}`}
                    >
                      <UserAvatar displayName={u.displayName} avatarUrl={u.avatarUrl} isOnline={u.isOnline} size="sm" />
                      <div className="flex-1 text-left min-w-0">
                        <p className="text-sm font-medium truncate">{u.displayName}</p>
                        <p className="text-xs text-muted-foreground truncate">@{u.username}</p>
                      </div>
                      <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all ${selected ? "bg-primary border-primary" : "border-border"}`}>
                        {selected && <Check className="w-3 h-3 text-primary-foreground" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Announcement info banner */}
        {isAnnouncement && (
          <div className="px-5 py-4">
            <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl px-4 py-3">
              <p className="text-xs text-amber-500/90 leading-relaxed">
                All existing users will be automatically added. Any new user who joins will also be added automatically.
              </p>
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="px-5 pb-5 flex gap-2">
          <Button variant="outline" onClick={onClose} className="flex-1" disabled={creating}>
            Cancel
          </Button>
          <Button
            onClick={handleCreate}
            disabled={creating || !name.trim() || (!isAnnouncement && selectedIds.length === 0)}
            className={`flex-1 hover:opacity-90 transition-all ${isAnnouncement ? "bg-gradient-to-r from-amber-500 to-orange-500" : "bg-gradient-to-r from-primary to-violet-500"}`}
          >
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : isAnnouncement ? "Create Channel" : "Create Group"}
          </Button>
        </div>
      </div>
    </div>
  );
}
