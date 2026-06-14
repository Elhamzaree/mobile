import { useState } from "react";
import { useLocation } from "wouter";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Lock, Mail, CheckCircle, KeyRound, Eye, EyeOff } from "lucide-react";

function getApiBase() {
  return (import.meta.env.VITE_API_URL as string | undefined) ?? "/api";
}

type Step = "request" | "verify" | "done";

export default function ChangePasswordPage() {
  const { token, login, user } = useAuth();
  const { toast } = useToast();
  const [, setLocation] = useLocation();

  const [step, setStep] = useState<Step>("request");
  const [isLoading, setIsLoading] = useState(false);
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const requestCode = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`${getApiBase()}/auth/change-password/request`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to send code");
      toast({ title: "Code sent!", description: "Check your email for the 6-digit code." });
      setStep("verify");
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  const confirmChange = async () => {
    if (newPassword !== confirmPassword) {
      toast({ title: "Passwords don't match", variant: "destructive" });
      return;
    }
    if (newPassword.length < 8) {
      toast({ title: "Password must be at least 8 characters", variant: "destructive" });
      return;
    }
    setIsLoading(true);
    try {
      const res = await fetch(`${getApiBase()}/auth/change-password/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ code: code.trim(), newPassword }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to change password");
      // Update token in auth context so session stays active
      if (json.token && user) {
        login(json.token, user);
      }
      setStep("done");
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AppLayout title="Change Password">
      <div className="h-full overflow-y-auto">
        <div className="max-w-sm mx-auto px-4 py-10 space-y-6">

          {step === "request" && (
            <div className="bg-card border border-border rounded-2xl p-6 space-y-5 animate-in fade-in duration-300">
              <div className="flex flex-col items-center gap-3 text-center">
                <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center">
                  <Lock className="w-7 h-7 text-primary" />
                </div>
                <h2 className="text-lg font-semibold text-foreground">Change Password</h2>
                <p className="text-sm text-muted-foreground">
                  We'll send a 6-digit code to <span className="text-foreground font-medium">{user?.email}</span> to verify your identity.
                </p>
              </div>
              <Button
                className="w-full bg-gradient-to-r from-primary to-violet-500 hover:opacity-90"
                onClick={requestCode}
                disabled={isLoading}
              >
                {isLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Mail className="w-4 h-4 mr-2" />}
                Send Verification Code
              </Button>
              <Button variant="ghost" className="w-full text-muted-foreground" onClick={() => setLocation("/settings")}>
                Cancel
              </Button>
            </div>
          )}

          {step === "verify" && (
            <div className="bg-card border border-border rounded-2xl p-6 space-y-5 animate-in fade-in duration-300">
              <div className="flex flex-col items-center gap-3 text-center">
                <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center">
                  <KeyRound className="w-7 h-7 text-primary" />
                </div>
                <h2 className="text-lg font-semibold text-foreground">Enter Code & New Password</h2>
                <p className="text-sm text-muted-foreground">
                  Enter the code sent to your email, then set your new password.
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Verification Code</label>
                  <Input
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="6-digit code"
                    maxLength={6}
                    className="mt-1.5 text-center text-xl tracking-widest font-mono bg-background/60"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">New Password</label>
                  <div className="relative mt-1.5">
                    <Input
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      type={showPassword ? "text" : "password"}
                      placeholder="At least 8 characters"
                      className="bg-background/60 pr-10"
                    />
                    <button
                      type="button"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      onClick={() => setShowPassword(!showPassword)}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Confirm New Password</label>
                  <Input
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    type={showPassword ? "text" : "password"}
                    placeholder="Repeat new password"
                    className="mt-1.5 bg-background/60"
                  />
                </div>
              </div>

              <Button
                className="w-full bg-gradient-to-r from-primary to-violet-500 hover:opacity-90"
                onClick={confirmChange}
                disabled={isLoading || !code || !newPassword || !confirmPassword}
              >
                {isLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Lock className="w-4 h-4 mr-2" />}
                Change Password
              </Button>
              <Button variant="ghost" className="w-full text-muted-foreground" onClick={() => setStep("request")}>
                Resend Code
              </Button>
            </div>
          )}

          {step === "done" && (
            <div className="bg-card border border-border rounded-2xl p-6 space-y-5 animate-in fade-in duration-300 text-center">
              <div className="flex flex-col items-center gap-3">
                <div className="w-16 h-16 rounded-full bg-green-500/10 flex items-center justify-center">
                  <CheckCircle className="w-8 h-8 text-green-400" />
                </div>
                <h2 className="text-lg font-semibold text-foreground">Password Changed!</h2>
                <p className="text-sm text-muted-foreground">
                  Your password has been updated successfully. You're still logged in.
                </p>
              </div>
              <Button
                className="w-full bg-gradient-to-r from-primary to-violet-500 hover:opacity-90"
                onClick={() => setLocation("/settings")}
              >
                Back to Settings
              </Button>
            </div>
          )}

        </div>
      </div>
    </AppLayout>
  );
}
