import { useState, useCallback } from "react";
import {
  useSearchUsers,
  getSearchUsersQueryKey,
  useSendFriendRequest,
  useAcceptFriendRequest,
  useCancelFriendRequest,
  useBlockUser,
  getListFriendsQueryKey,
  getListIncomingRequestsQueryKey,
  getListOutgoingRequestsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { AppLayout } from "@/components/AppLayout";
import { UserAvatar } from "@/components/UserAvatar";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, UserPlus, Clock, Users, Loader2, ShieldBan } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function SearchPage() {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const debounce = useCallback((value: string) => {
    const timer = setTimeout(() => setDebouncedQuery(value), 400);
    return () => clearTimeout(timer);
  }, []);

  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setQuery(val);
    debounce(val);
  };

  const { data: results, isLoading } = useSearchUsers(
    { q: debouncedQuery },
    { query: { enabled: debouncedQuery.length >= 2, queryKey: getSearchUsersQueryKey({ q: debouncedQuery }) } },
  );

  const sendRequest = useSendFriendRequest();
  const acceptRequest = useAcceptFriendRequest();
  const cancelRequest = useCancelFriendRequest();
  const blockUser = useBlockUser();

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: getListFriendsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getListIncomingRequestsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getListOutgoingRequestsQueryKey() });
    if (debouncedQuery) queryClient.invalidateQueries({ queryKey: getSearchUsersQueryKey({ q: debouncedQuery }) });
  };

  const handleSendRequest = (userId: number) => {
    sendRequest.mutate(
      { data: { toUserId: userId } },
      {
        onSuccess: () => { toast({ title: "Friend request sent" }); invalidateAll(); },
        onError: (err: any) => toast({ title: "Error", description: err?.data?.error ?? "Failed", variant: "destructive" }),
      },
    );
  };

  return (
    <AppLayout title="Search">
      <div className="h-full flex flex-col overflow-hidden">
        <div className="px-4 pt-4 pb-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={handleSearch}
              placeholder="Search by name or username..."
              data-testid="input-search-users"
              className="pl-9 bg-background border-border"
              autoFocus
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-2">
          {debouncedQuery.length < 2 && (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Search className="w-10 h-10 text-muted-foreground mb-3 opacity-40" />
              <p className="text-sm text-muted-foreground">Type at least 2 characters to search</p>
            </div>
          )}

          {isLoading && debouncedQuery.length >= 2 && (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="w-5 h-5 text-primary animate-spin" />
            </div>
          )}

          {!isLoading && results && results.length === 0 && debouncedQuery.length >= 2 && (
            <div className="text-center py-10">
              <p className="text-sm text-muted-foreground">No users found for "{debouncedQuery}"</p>
            </div>
          )}

          {!isLoading && results && results.length > 0 && (
            <div className="space-y-0.5">
              {results.map((user) => (
                <div
                  key={user.id}
                  data-testid={`search-result-${user.id}`}
                  className="flex items-center gap-3 px-3 py-3 rounded-lg hover:bg-accent transition-colors"
                >
                  <Link href={`/users/${user.id}`}>
                    <UserAvatar displayName={user.displayName} avatarUrl={user.avatarUrl} isOnline={user.isOnline} size="md" />
                  </Link>
                  <div className="flex-1 min-w-0">
                    <Link href={`/users/${user.id}`}>
                      <p className="font-medium text-foreground text-sm hover:text-primary cursor-pointer">{user.displayName}</p>
                    </Link>
                    <p className="text-xs text-muted-foreground">@{user.username}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {user.friendStatus === "none" && (
                      <Button
                        size="sm"
                        onClick={() => handleSendRequest(user.id)}
                        disabled={sendRequest.isPending}
                        data-testid={`button-add-friend-${user.id}`}
                        className="h-8 text-xs px-3"
                      >
                        <UserPlus className="w-3.5 h-3.5 mr-1.5" />
                        Add
                      </Button>
                    )}
                    {user.friendStatus === "pending_sent" && (
                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        Pending
                      </span>
                    )}
                    {user.friendStatus === "pending_received" && (
                      <span className="text-xs text-primary flex items-center gap-1">
                        <Users className="w-3 h-3" />
                        Wants to connect
                      </span>
                    )}
                    {user.friendStatus === "friends" && (
                      <Link href={`/chat/${user.id}`}>
                        <Button size="sm" variant="secondary" className="h-8 text-xs px-3" data-testid={`button-message-${user.id}`}>
                          Message
                        </Button>
                      </Link>
                    )}
                    {user.friendStatus === "blocked" && (
                      <span className="text-xs text-destructive flex items-center gap-1">
                        <ShieldBan className="w-3 h-3" />
                        Blocked
                      </span>
                    )}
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
