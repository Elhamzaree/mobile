import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link } from "wouter";
import { useLogin } from "@workspace/api-client-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Loader2, Zap, Ban, Send } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { FeedbackButton } from "@/components/FeedbackModal";

function getApiBase() {
  return (import.meta.env.VITE_API_URL as string | undefined) ?? "/api";
}

const loginSchema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(1, "Password is required"),
});

type LoginForm = z.infer<typeof loginSchema>;

const ONBOARDING_EMAIL_KEY = "elhamchat_onboarding_email";

interface BanInfo {
  email: string;
  banReason: string | null;
  banExpiresAt: string | null;
}

function BanScreen({ info, onBack }: { info: BanInfo; onBack: () => void }) {
  const { toast } = useToast();
  const [letter, setLetter] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const formattedExpiry = info.banExpiresAt
    ? new Date(info.banExpiresAt).toLocaleString()
    : null;

  const submitAppeal = async () => {
    if (!letter.trim() || letter.trim().length < 10) {
      toast({ title: "Please write a more detailed appeal", variant: "destructive" });
      return;
    }
    setSending(true);
    try {
      const res = await fetch(`${getApiBase()}/auth/appeal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: info.email, letter: letter.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to submit appeal");
      setSent(true);
      toast({ title: "Appeal submitted!", description: "An admin will review your appeal." });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute top-0 left-1/4 w-72 h-72 bg-red-500/8 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-orange-500/6 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-sm relative z-10 animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-4">
        <div className="flex flex-col items-center mb-6">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-red-500 to-orange-500 flex items-center justify-center mb-4 shadow-xl shadow-red-500/30">
            <Ban className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-foreground">Account Suspended</h1>
          <p className="text-muted-foreground text-sm mt-1.5 text-center">Your account has been suspended by an administrator.</p>
        </div>

        <div className="bg-card/80 backdrop-blur border border-red-500/20 rounded-2xl p-5 space-y-3">
          {info.banReason && (
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">Reason</p>
              <p className="text-sm text-foreground bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{info.banReason}</p>
            </div>
          )}
          <div>
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">Duration</p>
            <p className="text-sm text-foreground">
              {formattedExpiry ? (
                <>Suspended until <span className="text-orange-400 font-medium">{formattedExpiry}</span></>
              ) : (
                <span className="text-red-400 font-medium">Permanent suspension</span>
              )}
            </p>
          </div>
        </div>

        {!sent ? (
          <div className="bg-card/80 backdrop-blur border border-border rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-foreground">Submit an Appeal</h3>
            <p className="text-xs text-muted-foreground">Explain why you believe this suspension should be lifted. Be honest and respectful.</p>
            <textarea
              value={letter}
              onChange={(e) => setLetter(e.target.value)}
              placeholder="Write your appeal letter here..."
              rows={5}
              className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground resize-none focus:outline-none focus:border-primary transition-colors"
            />
            <Button
              className="w-full bg-gradient-to-r from-primary to-violet-500 hover:opacity-90"
              onClick={submitAppeal}
              disabled={sending || !letter.trim()}
            >
              {sending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
              Submit Appeal
            </Button>
          </div>
        ) : (
          <div className="bg-card/80 backdrop-blur border border-green-500/20 rounded-2xl p-5 text-center space-y-2">
            <p className="text-sm font-medium text-green-400">Appeal submitted!</p>
            <p className="text-xs text-muted-foreground">An admin will review your appeal and contact you if needed.</p>
          </div>
        )}

        <button
          onClick={onBack}
          className="w-full text-center text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          Try a different account
        </button>
      </div>
    </div>
  );
}

export default function LoginPage() {
  const { login } = useAuth();
  const { toast } = useToast();
  const loginMutation = useLogin();
  const [banInfo, setBanInfo] = useState<BanInfo | null>(null);

  const prefilledEmail = sessionStorage.getItem(ONBOARDING_EMAIL_KEY) ?? "";

  const form = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: prefilledEmail, password: "" },
  });

  const onSubmit = (data: LoginForm) => {
    loginMutation.mutate(
      { data },
      {
        onSuccess: (res) => {
          login(res.token, res.user);
        },
        onError: (err: any) => {
          const errData = err?.data ?? err?.response?.data ?? {};
          if (errData.error === "banned" || err?.status === 403) {
            setBanInfo({
              email: data.email.trim().toLowerCase(),
              banReason: errData.banReason ?? null,
              banExpiresAt: errData.banExpiresAt ?? null,
            });
            return;
          }
          const message = errData.error ?? err?.message ?? "Login failed";
          toast({ title: "Login failed", description: message, variant: "destructive" });
        },
      },
    );
  };

  if (banInfo) {
    return <BanScreen info={banInfo} onBack={() => setBanInfo(null)} />;
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute top-0 left-1/4 w-72 h-72 bg-primary/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-violet-500/8 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-sm relative z-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary to-violet-500 flex items-center justify-center mb-4 shadow-xl shadow-primary/30 ring-1 ring-primary/20">
            <Zap className="w-8 h-8 text-white" fill="white" />
          </div>
          <h1 className="text-3xl font-bold text-foreground tracking-tight">ElhamChat</h1>
          <p className="text-muted-foreground text-sm mt-1.5">Private messaging for real connections</p>
        </div>

        <div className="bg-card/80 backdrop-blur border border-border rounded-2xl p-6 shadow-xl">
          <h2 className="text-lg font-semibold text-foreground mb-5">Welcome back</h2>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Email</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="email"
                        placeholder="you@example.com"
                        data-testid="input-email"
                        className="bg-background/60 border-border focus:border-primary transition-colors"
                        autoComplete="email"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Password</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="password"
                        placeholder="••••••••"
                        data-testid="input-password"
                        className="bg-background/60 border-border focus:border-primary transition-colors"
                        autoComplete="current-password"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button
                type="submit"
                className="w-full mt-2 bg-gradient-to-r from-primary to-violet-500 hover:opacity-90 transition-opacity shadow-lg shadow-primary/20"
                data-testid="button-login"
                disabled={loginMutation.isPending}
              >
                {loginMutation.isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Signing in...
                  </>
                ) : (
                  "Sign in"
                )}
              </Button>
            </form>
          </Form>
        </div>

        <p className="text-center text-sm text-muted-foreground mt-4">
          No account?{" "}
          <Link href="/register">
            <span className="text-primary hover:underline cursor-pointer font-medium">Create one</span>
          </Link>
        </p>
        <p className="text-center text-sm text-muted-foreground mt-2">
          <Link href="/forgot-password">
            <span className="text-primary hover:underline cursor-pointer font-medium">Forgot password?</span>
          </Link>
        </p>
        <p className="text-center text-sm text-muted-foreground mt-2">
          Having trouble?{" "}
          <FeedbackButton variant="link" />
        </p>
      </div>
    </div>
  );
}
