import { useState } from "react";
import {
  useListIncomingRequests,
  useListOutgoingRequests,
  useAcceptFriendRequest,
  useRejectFriendRequest,
  useCancelFriendRequest,
  getListIncomingRequestsQueryKey,
  getListOutgoingRequestsQueryKey,
  getListFriendsQueryKey,
  getListConversationsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { AppLayout } from "@/components/AppLayout";
import { UserAvatar } from "@/components/UserAvatar";
import { Button } from "@/components/ui/button";
import { Check, X, Clock, Users, Loader2 } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { useToast } from "@/hooks/use-toast";

export default function RequestsPage() {
  const [activeTab, setActiveTab] = useState<"incoming" | "outgoing">("incoming");
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: incoming, isLoading: loadingIncoming } = useListIncomingRequests();
  const { data: outgoing, isLoading: loadingOutgoing } = useListOutgoingRequests();

  const acceptMutation = useAcceptFriendRequest();
  const rejectMutation = useRejectFriendRequest();
  const cancelMutation = useCancelFriendRequest();

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: getListIncomingRequestsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getListOutgoingRequestsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getListFriendsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getListConversationsQueryKey() });
  };

  const handleAccept = (requestId: number) => {
    acceptMutation.mutate(
      { requestId },
      {
        onSuccess: () => { toast({ title: "Friend request accepted" }); invalidate(); },
        onError: (err: any) => toast({ title: "Error", description: err?.data?.error ?? "Failed", variant: "destructive" }),
      },
    );
  };

  const handleReject = (requestId: number) => {
    rejectMutation.mutate(
      { requestId },
      {
        onSuccess: () => { toast({ title: "Friend request rejected" }); invalidate(); },
        onError: (err: any) => toast({ title: "Error", description: err?.data?.error ?? "Failed", variant: "destructive" }),
      },
    );
  };

  const handleCancel = (requestId: number) => {
    cancelMutation.mutate(
      { requestId },
      {
        onSuccess: () => { toast({ title: "Request cancelled" }); invalidate(); },
        onError: (err: any) => toast({ title: "Error", description: err?.data?.error ?? "Failed", variant: "destructive" }),
      },
    );
  };

  const incomingCount = incoming?.length ?? 0;
  const outgoingCount = outgoing?.length ?? 0;

  return (
    <AppLayout title="Requests">
      <div className="h-full flex flex-col overflow-hidden">
        {/* Tabs */}
        <div className="flex border-b border-border px-4 pt-4 gap-1">
          <button
            data-testid="tab-incoming"
            onClick={() => setActiveTab("incoming")}
            className={`flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-t-lg transition-colors ${
              activeTab === "incoming"
                ? "text-primary border-b-2 border-primary"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Incoming
            {incomingCount > 0 && (
              <span className="min-w-5 h-5 bg-primary text-primary-foreground text-xs rounded-full flex items-center justify-center px-1">
                {incomingCount}
              </span>
            )}
          </button>
          <button
            data-testid="tab-outgoing"
            onClick={() => setActiveTab("outgoing")}
            className={`flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-t-lg transition-colors ${
              activeTab === "outgoing"
                ? "text-primary border-b-2 border-primary"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            Sent
            {outgoingCount > 0 && (
              <span className="min-w-5 h-5 bg-secondary text-secondary-foreground text-xs rounded-full flex items-center justify-center px-1">
                {outgoingCount}
              </span>
            )}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2">
          {activeTab === "incoming" && (
            <>
              {loadingIncoming && (
                <div className="flex items-center justify-center py-10">
                  <Loader2 className="w-5 h-5 text-primary animate-spin" />
                </div>
              )}
              {!loadingIncoming && (!incoming || incoming.length === 0) && (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <Users className="w-10 h-10 text-muted-foreground mb-3 opacity-40" />
                  <p className="text-sm text-muted-foreground">No incoming friend requests</p>
                </div>
              )}
              {incoming && incoming.map((req) => (
                <div
                  key={req.id}
                  data-testid={`incoming-request-${req.id}`}
                  className="flex items-center gap-3 px-3 py-3 rounded-lg hover:bg-accent transition-colors"
                >
                  <UserAvatar displayName={req.fromUser.displayName} avatarUrl={req.fromUser.avatarUrl} size="md" />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-foreground text-sm">{req.fromUser.displayName}</p>
                    <p className="text-xs text-muted-foreground">@{req.fromUser.username} · {formatDistanceToNow(new Date(req.createdAt), { addSuffix: true })}</p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={() => handleAccept(req.id)}
                      disabled={acceptMutation.isPending}
                      data-testid={`button-accept-${req.id}`}
                      className="h-8 w-8 p-0"
                    >
                      <Check className="w-4 h-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => handleReject(req.id)}
                      disabled={rejectMutation.isPending}
                      data-testid={`button-reject-${req.id}`}
                      className="h-8 w-8 p-0"
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </>
          )}

          {activeTab === "outgoing" && (
            <>
              {loadingOutgoing && (
                <div className="flex items-center justify-center py-10">
                  <Loader2 className="w-5 h-5 text-primary animate-spin" />
                </div>
              )}
              {!loadingOutgoing && (!outgoing || outgoing.length === 0) && (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <Clock className="w-10 h-10 text-muted-foreground mb-3 opacity-40" />
                  <p className="text-sm text-muted-foreground">No pending outgoing requests</p>
                </div>
              )}
              {outgoing && outgoing.map((req) => (
                <div
                  key={req.id}
                  data-testid={`outgoing-request-${req.id}`}
                  className="flex items-center gap-3 px-3 py-3 rounded-lg hover:bg-accent transition-colors"
                >
                  <UserAvatar displayName={req.toUser.displayName} avatarUrl={req.toUser.avatarUrl} size="md" />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-foreground text-sm">{req.toUser.displayName}</p>
                    <p className="text-xs text-muted-foreground">@{req.toUser.username} · {formatDistanceToNow(new Date(req.createdAt), { addSuffix: true })}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleCancel(req.id)}
                    disabled={cancelMutation.isPending}
                    data-testid={`button-cancel-${req.id}`}
                    className="h-8 text-xs"
                  >
                    <X className="w-3 h-3 mr-1" />
                    Cancel
                  </Button>
                </div>
              ))}
            </>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
