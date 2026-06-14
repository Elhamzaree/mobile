import {
  useListBlocked,
  getListBlockedQueryKey,
  useUnblockUser,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { AppLayout } from "@/components/AppLayout";
import { UserAvatar } from "@/components/UserAvatar";
import { Button } from "@/components/ui/button";
import { ShieldCheck, ShieldBan, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function BlockedPage() {
  const { data: blocked, isLoading } = useListBlocked();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const unblockMutation = useUnblockUser();

  const handleUnblock = (blockedId: number) => {
    unblockMutation.mutate(
      { blockedId },
      {
        onSuccess: () => {
          toast({ title: "User unblocked" });
          queryClient.invalidateQueries({ queryKey: getListBlockedQueryKey() });
        },
        onError: (err: any) =>
          toast({ title: "Error", description: err?.data?.error, variant: "destructive" }),
      },
    );
  };

  return (
    <AppLayout title="Blocked users" showBack backHref="/profile">
      <div className="h-full overflow-y-auto">
        <div className="max-w-lg mx-auto px-4 py-4">
          {isLoading && (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="w-5 h-5 text-primary animate-spin" />
            </div>
          )}

          {!isLoading && (!blocked || blocked.length === 0) && (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <ShieldBan className="w-10 h-10 text-muted-foreground mb-3 opacity-40" />
              <h3 className="font-semibold text-foreground mb-1">No blocked users</h3>
              <p className="text-sm text-muted-foreground">Users you block will appear here.</p>
            </div>
          )}

          {blocked && blocked.length > 0 && (
            <div className="space-y-0.5">
              {blocked.map((entry) => (
                <div
                  key={entry.id}
                  data-testid={`blocked-user-${entry.id}`}
                  className="flex items-center gap-3 px-3 py-3 rounded-lg hover:bg-accent transition-colors"
                >
                  <UserAvatar
                    displayName={entry.blockedUser.displayName}
                    avatarUrl={entry.blockedUser.avatarUrl}
                    size="md"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-foreground text-sm">{entry.blockedUser.displayName}</p>
                    <p className="text-xs text-muted-foreground">@{entry.blockedUser.username}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleUnblock(entry.blockedUser.id)}
                    disabled={unblockMutation.isPending}
                    data-testid={`button-unblock-${entry.id}`}
                    className="h-8 text-xs"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 mr-1.5" />
                    Unblock
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
