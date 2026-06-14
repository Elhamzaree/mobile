import { useState, useRef } from "react";
import { Loader2, Zap, Mail, RefreshCw, CheckCircle, ArrowLeft, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";

function getApiBase(): string {
  const url = import.meta.env.VITE_API_URL as string | undefined;
  return url ?? "/api";
}

export default function VerifyEmailPage() {
  const { user, token, updateUser, logout } = useAuth();
  const { toast } = useToast();
  const [digits, setDigits] = useState(["", "", "", "", "", ""]);
  const [isLoading, setIsLoading] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [verified, setVerified] = useState(false);

  const [showChangeEmail, setShowChangeEmail] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [isChangingEmail, setIsChangingEmail] = useState(false);

  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const code = digits.join("");

  const handleDigitChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;
    const newDigits = [...digits];
    newDigits[index] = value.slice(-1);
    setDigits(newDigits);
    if (value && index < 5) inputs.current[index + 1]?.focus();
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) inputs.current[index - 1]?.focus();
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    const newDigits = [...digits];
    for (let i = 0; i < 6; i++) newDigits[i] = pasted[i] ?? "";
    setDigits(newDigits);
    inputs.current[Math.min(pasted.length, 5)]?.focus();
  };

  const handleVerify = async () => {
    if (code.length !== 6) {
      toast({ title: "Enter all 6 digits", variant: "destructive" });
      return;
    }
    setIsLoading(true);
    try {
      const res = await fetch(`${getApiBase()}/auth/verify-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ code }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Verification failed");
      setVerified(true);
      toast({ title: "Email verified!", description: "Your account is now active." });
      updateUser(data.token, data.user);
    } catch (err: any) {
      toast({ title: "Verification failed", description: err.message, variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  const handleResend = async () => {
    setIsResending(true);
    try {
      const res = await fetch(`${getApiBase()}/auth/resend-verification`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to resend");
      toast({ title: "Code sent!", description: "Check your email for a new code." });
      setDigits(["", "", "", "", "", ""]);
      inputs.current[0]?.focus();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setIsResending(false);
    }
  };

  const handleChangeEmail = async () => {
    if (!newEmail.trim()) return;
    setIsChangingEmail(true);
    try {
      const res = await fetch(`${getApiBase()}/auth/me/email`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ email: newEmail.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to update email");
      updateUser(data.token, data.user);
      toast({ title: "Email updated!", description: `A new code was sent to ${newEmail.trim()}.` });
      setShowChangeEmail(false);
      setNewEmail("");
      setDigits(["", "", "", "", "", ""]);
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setIsChangingEmail(false);
    }
  };

  if (verified) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="w-full max-w-sm text-center animate-in fade-in zoom-in duration-500">
          <div className="flex justify-center mb-6">
            <div className="w-20 h-20 rounded-full bg-green-500/20 flex items-center justify-center">
              <CheckCircle className="w-10 h-10 text-green-500" />
            </div>
          </div>
          <h1 className="text-2xl font-bold text-foreground mb-2">Email Verified!</h1>
          <p className="text-muted-foreground mb-6">Your account is active. Redirecting...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute top-0 left-1/4 w-72 h-72 bg-primary/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-violet-500/8 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-sm relative z-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
        {/* Back button */}
        <button
          onClick={() => logout()}
          className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-4"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to login
        </button>

        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary to-violet-500 flex items-center justify-center mb-4 shadow-xl shadow-primary/30">
            <Zap className="w-8 h-8 text-white" fill="white" />
          </div>
          <h1 className="text-3xl font-bold text-foreground tracking-tight">ElhamChat</h1>
        </div>

        <div className="bg-card/80 backdrop-blur border border-border rounded-2xl p-6 shadow-xl">
          <div className="flex items-center justify-center w-12 h-12 rounded-xl bg-primary/10 mb-4 mx-auto">
            <Mail className="w-6 h-6 text-primary" />
          </div>
          <h2 className="text-lg font-semibold text-foreground text-center mb-1">Verify your email</h2>

          {!showChangeEmail ? (
            <>
              <div className="flex items-center justify-center gap-1.5 mb-6">
                <p className="text-sm text-muted-foreground text-center">
                  Code sent to{" "}
                  <span className="text-foreground font-medium">{user?.email}</span>
                </p>
                <button
                  onClick={() => { setShowChangeEmail(true); setNewEmail(user?.email ?? ""); }}
                  className="text-primary hover:text-primary/80 transition-colors shrink-0"
                  title="Change email"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex gap-2 justify-center mb-6">
                {digits.map((d, i) => (
                  <input
                    key={i}
                    ref={(el) => { inputs.current[i] = el; }}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={d}
                    onChange={(e) => handleDigitChange(i, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(i, e)}
                    onPaste={handlePaste}
                    className="w-11 h-14 text-center text-xl font-bold bg-background/60 border border-border rounded-xl focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all text-foreground"
                  />
                ))}
              </div>

              <Button
                onClick={handleVerify}
                disabled={isLoading || code.length !== 6}
                className="w-full bg-gradient-to-r from-primary to-violet-500 hover:opacity-90 transition-opacity shadow-lg shadow-primary/20"
              >
                {isLoading ? (
                  <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Verifying...</>
                ) : "Verify Email"}
              </Button>
            </>
          ) : (
            <>
              <p className="text-sm text-muted-foreground text-center mb-5">
                Enter the correct email address and we'll send a new code.
              </p>
              <div className="space-y-3">
                <Input
                  type="email"
                  placeholder="your@email.com"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="bg-background/60 border-border focus:border-primary transition-colors"
                  autoFocus
                  onKeyDown={(e) => { if (e.key === "Enter") handleChangeEmail(); }}
                />
                <Button
                  onClick={handleChangeEmail}
                  disabled={isChangingEmail || !newEmail.trim()}
                  className="w-full bg-gradient-to-r from-primary to-violet-500 hover:opacity-90 transition-opacity shadow-lg shadow-primary/20"
                >
                  {isChangingEmail ? (
                    <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Updating...</>
                  ) : "Update email & resend code"}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => { setShowChangeEmail(false); setNewEmail(""); }}
                  className="w-full text-muted-foreground"
                >
                  Cancel
                </Button>
              </div>
            </>
          )}
        </div>

        {!showChangeEmail && (
          <div className="text-center mt-4">
            <p className="text-sm text-muted-foreground">
              Didn't receive a code?{" "}
              <button
                onClick={handleResend}
                disabled={isResending}
                className="text-primary hover:underline cursor-pointer font-medium inline-flex items-center gap-1 disabled:opacity-50"
              >
                {isResending ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                Resend code
              </button>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
