import { useState, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  useUpdateProfile,
  useLogout,
  getGetMeQueryKey,
  getListFriendsQueryKey,
  useListFriends,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { AppLayout } from "@/components/AppLayout";
import { UserAvatar } from "@/components/UserAvatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { LogOut, Edit3, Save, X, Loader2, Users, ShieldBan, Camera } from "lucide-react";
import { Link } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { useFileUpload } from "@/hooks/use-file-upload";

const profileSchema = z.object({
  displayName: z.string().min(1).max(50).optional(),
  statusText: z.string().max(100).optional(),
  avatarUrl: z.string().optional().or(z.literal("")),
});

type ProfileForm = z.infer<typeof profileSchema>;

export default function ProfilePage() {
  const { user, logout } = useAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const { uploadFile, isUploading } = useFileUpload();

  const { data: friends } = useListFriends();
  const updateProfile = useUpdateProfile();
  const logoutMutation = useLogout();

  const form = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      displayName: user?.displayName ?? "",
      statusText: user?.statusText ?? "",
      avatarUrl: user?.avatarUrl ?? "",
    },
  });

  const handleAvatarUpload = async (file: File) => {
    try {
      const result = await uploadFile(file);
      const avatarPath = `/api/storage${result.objectPath}`;
      updateProfile.mutate(
        { data: { avatarUrl: avatarPath } },
        {
          onSuccess: (updated) => {
            queryClient.setQueryData(getGetMeQueryKey(), updated);
            queryClient.invalidateQueries({ queryKey: getListFriendsQueryKey() });
            toast({ title: "Avatar updated" });
          },
          onError: (err: any) => toast({ title: "Error", description: err?.data?.error, variant: "destructive" }),
        },
      );
    } catch (err: any) {
      toast({ title: "Upload failed", description: err?.message ?? "Could not upload photo", variant: "destructive" });
    }
  };

  const onSubmit = (data: ProfileForm) => {
    updateProfile.mutate(
      {
        data: {
          displayName: data.displayName || undefined,
          statusText: data.statusText || null,
          avatarUrl: data.avatarUrl || null,
        },
      },
      {
        onSuccess: (updated) => {
          queryClient.setQueryData(getGetMeQueryKey(), updated);
          toast({ title: "Profile updated" });
          setEditing(false);
        },
        onError: (err: any) => toast({ title: "Error", description: err?.data?.error, variant: "destructive" }),
      },
    );
  };

  const handleLogout = () => {
    logoutMutation.mutate(undefined, {
      onSuccess: () => logout(),
      onError: () => logout(),
    });
  };

  if (!user) return null;

  return (
    <AppLayout title="Profile">
      <div className="h-full overflow-y-auto">
        <div className="max-w-lg mx-auto px-4 py-6 space-y-4">
          {/* Profile header */}
          <div className="bg-card border border-border rounded-2xl p-6">
            <div className="flex items-start gap-4">
              {/* Avatar with upload button */}
              <div className="relative flex-shrink-0">
                <UserAvatar displayName={user.displayName} avatarUrl={user.avatarUrl} size="lg" />
                <button
                  onClick={() => avatarInputRef.current?.click()}
                  disabled={isUploading}
                  className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center shadow-md hover:opacity-90 transition-opacity active:scale-95 disabled:opacity-50"
                  title="Change profile photo"
                >
                  {isUploading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Camera className="w-3.5 h-3.5" />
                  )}
                </button>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleAvatarUpload(file);
                    e.target.value = "";
                  }}
                />
              </div>

              <div className="flex-1 min-w-0">
                <h2 className="text-xl font-bold text-foreground truncate">{user.displayName}</h2>
                <p className="text-sm text-muted-foreground">@{user.username}</p>
                {user.statusText && <p className="text-sm text-foreground/70 mt-1">{user.statusText}</p>}
                <p className="text-xs text-muted-foreground mt-1">{user.email}</p>
              </div>
              <button
                data-testid="button-edit-profile"
                onClick={() => setEditing(!editing)}
                className="w-8 h-8 flex items-center justify-center rounded-xl hover:bg-accent transition-colors text-muted-foreground hover:text-foreground active:scale-95"
              >
                {editing ? <X className="w-4 h-4" /> : <Edit3 className="w-4 h-4" />}
              </button>
            </div>

            {isUploading && (
              <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="w-3 h-3 animate-spin" />
                Uploading photo...
              </div>
            )}
          </div>

          {/* Edit form */}
          {editing && (
            <div className="bg-card border border-border rounded-2xl p-6 animate-in slide-in-from-top-2 duration-200">
              <h3 className="font-semibold text-foreground mb-4 text-sm">Edit profile</h3>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  <FormField
                    control={form.control}
                    name="displayName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs text-muted-foreground uppercase tracking-wide">Display name</FormLabel>
                        <FormControl>
                          <Input {...field} data-testid="input-display-name" className="bg-background" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="statusText"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs text-muted-foreground uppercase tracking-wide">Status</FormLabel>
                        <FormControl>
                          <Input {...field} placeholder="What's on your mind?" data-testid="input-status" className="bg-background" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="avatarUrl"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs text-muted-foreground uppercase tracking-wide">Avatar URL (optional)</FormLabel>
                        <FormControl>
                          <Input {...field} placeholder="https://..." data-testid="input-avatar-url" className="bg-background" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <div className="flex gap-2 pt-1">
                    <Button type="submit" disabled={updateProfile.isPending} data-testid="button-save-profile" className="flex-1">
                      {updateProfile.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Save className="w-4 h-4 mr-2" />Save</>}
                    </Button>
                    <Button type="button" variant="outline" onClick={() => setEditing(false)}>Cancel</Button>
                  </div>
                </form>
              </Form>
            </div>
          )}

          {/* Stats */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-card border border-border rounded-2xl p-4 text-center">
              <p className="text-3xl font-bold text-foreground">{friends?.length ?? 0}</p>
              <p className="text-xs text-muted-foreground mt-1 flex items-center justify-center gap-1">
                <Users className="w-3 h-3" />
                Friends
              </p>
            </div>
            <Link href="/blocked">
              <div className="bg-card border border-border rounded-2xl p-4 text-center cursor-pointer hover:bg-accent transition-colors active:bg-accent/80" data-testid="link-blocked">
                <p className="text-xl font-bold text-foreground">Block list</p>
                <p className="text-xs text-muted-foreground mt-1 flex items-center justify-center gap-1">
                  <ShieldBan className="w-3 h-3" />
                  Manage
                </p>
              </div>
            </Link>
          </div>

          {/* Logout */}
          <Button
            variant="destructive"
            className="w-full"
            onClick={handleLogout}
            disabled={logoutMutation.isPending}
            data-testid="button-logout"
          >
            {logoutMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <LogOut className="w-4 h-4 mr-2" />}
            Sign out
          </Button>
        </div>
      </div>
    </AppLayout>
  );
}
