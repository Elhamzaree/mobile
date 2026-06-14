import { useState, useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { z } from "zod";
import { Zap, MessageCircle, Shield, Zap as FastIcon, Lock, Globe, ChevronRight, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const ONBOARDING_KEY = "elhamchat_onboarding_done";
const EMAIL_KEY = "elhamchat_onboarding_email";

const gmailSchema = z.string().email("Enter a valid email").refine(
  (e) => e.toLowerCase().endsWith("@gmail.com"),
  "Only Gmail addresses (@gmail.com) are supported"
);

function SplashScreen({ onNext }: { onNext: () => void }) {
  useEffect(() => {
    const t = setTimeout(onNext, 2600);
    return () => clearTimeout(t);
  }, [onNext]);

  return (
    <div
      className="flex flex-col items-center justify-center h-full gap-6 cursor-pointer select-none"
      onClick={onNext}
    >
      <div className="relative">
        <div className="absolute inset-0 w-24 h-24 rounded-3xl bg-primary/30 blur-2xl animate-pulse" />
        <div className="relative w-24 h-24 rounded-3xl bg-gradient-to-br from-primary to-violet-500 flex items-center justify-center shadow-2xl shadow-primary/40 ring-1 ring-primary/30">
          <Zap className="w-12 h-12 text-white" fill="white" />
        </div>
      </div>
      <div className="text-center">
        <h1 className="text-4xl font-bold text-foreground tracking-tight">ElhamChat</h1>
        <p className="text-muted-foreground mt-2 text-base">Private messaging for real connections</p>
      </div>
      <div className="flex gap-1.5 mt-8">
        <div className="w-6 h-1.5 bg-primary rounded-full" />
        <div className="w-1.5 h-1.5 bg-muted-foreground/30 rounded-full" />
        <div className="w-1.5 h-1.5 bg-muted-foreground/30 rounded-full" />
        <div className="w-1.5 h-1.5 bg-muted-foreground/30 rounded-full" />
      </div>
    </div>
  );
}

function GetStartedScreen({ onNext }: { onNext: () => void }) {
  const features = [
    { icon: <MessageCircle className="w-5 h-5 text-primary" />, title: "Real-time messaging", desc: "Instant messages, reactions, and media sharing" },
    { icon: <Shield className="w-5 h-5 text-emerald-400" />, title: "Private & secure", desc: "Your conversations stay between you and your contacts" },
    { icon: <FastIcon className="w-5 h-5 text-amber-400" />, title: "Voice & video calls", desc: "Crystal-clear HD calls powered by WebRTC" },
    { icon: <Globe className="w-5 h-5 text-violet-400" />, title: "Global reach", desc: "Connect with people anywhere in the world" },
  ];

  return (
    <div className="flex flex-col h-full px-6 py-8">
      <div className="flex-1 flex flex-col justify-center gap-8">
        <div className="text-center">
          <h2 className="text-3xl font-bold text-foreground tracking-tight">Welcome to ElhamChat</h2>
          <p className="text-muted-foreground mt-2 text-sm">A modern, secure messaging experience built for everyone.</p>
        </div>
        <div className="space-y-3">
          {features.map((f, i) => (
            <div key={i} className="flex items-start gap-4 bg-card/60 border border-border rounded-2xl px-4 py-4 backdrop-blur">
              <div className="w-9 h-9 rounded-xl bg-card border border-border flex items-center justify-center flex-shrink-0 mt-0.5">
                {f.icon}
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">{f.title}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{f.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="pt-4 space-y-3">
        <div className="flex gap-1.5 justify-center mb-4">
          <div className="w-1.5 h-1.5 bg-muted-foreground/30 rounded-full" />
          <div className="w-6 h-1.5 bg-primary rounded-full" />
          <div className="w-1.5 h-1.5 bg-muted-foreground/30 rounded-full" />
          <div className="w-1.5 h-1.5 bg-muted-foreground/30 rounded-full" />
        </div>
        <Button
          onClick={onNext}
          className="w-full bg-gradient-to-r from-primary to-violet-500 hover:opacity-90 transition-opacity shadow-lg shadow-primary/20 text-base h-12 rounded-xl font-semibold"
        >
          Get Started
          <ChevronRight className="w-4 h-4 ml-1" />
        </Button>
      </div>
    </div>
  );
}

function TermsScreen({ onNext }: { onNext: () => void }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [accepted, setAccepted] = useState(false);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 20) setAccepted(true);
  };

  return (
    <div className="flex flex-col h-full px-6 py-8">
      <div className="flex-1 flex flex-col min-h-0">
        <div className="text-center mb-6">
          <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mx-auto mb-4">
            <Lock className="w-7 h-7 text-emerald-400" />
          </div>
          <h2 className="text-2xl font-bold text-foreground">Terms & Privacy</h2>
          <p className="text-muted-foreground text-sm mt-1">Please read and accept to continue</p>
        </div>

        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto bg-card/60 border border-border rounded-2xl p-5 text-sm text-muted-foreground space-y-4 leading-relaxed"
        >
          <div>
            <h3 className="font-semibold text-foreground text-base mb-2">Terms of Service</h3>
            <p>By using ElhamChat, you agree to use the app responsibly and in good faith. You must not use the service to transmit harmful, illegal, or abusive content.</p>
          </div>
          <div>
            <h3 className="font-semibold text-foreground mb-2">Your Account</h3>
            <p>You are responsible for maintaining the security of your account. You must not share your credentials with others or attempt to access other users' accounts.</p>
          </div>
          <div>
            <h3 className="font-semibold text-foreground mb-2">Privacy Policy</h3>
            <p>We are committed to protecting your privacy. Messages are transmitted securely and are only visible to intended recipients. We do not sell your personal data to third parties.</p>
          </div>
          <div>
            <h3 className="font-semibold text-foreground mb-2">Data Storage</h3>
            <p>Your messages and profile information are stored securely on our servers. Profile photos and media are retained to provide the service. You may delete your account and data at any time.</p>
          </div>
          <div>
            <h3 className="font-semibold text-foreground mb-2">Prohibited Conduct</h3>
            <p>You agree not to harass, threaten, or harm other users. Impersonating others, spreading misinformation, or using the app for spam is strictly prohibited and may result in account termination.</p>
          </div>
          <div>
            <h3 className="font-semibold text-foreground mb-2">Changes to Terms</h3>
            <p>We may update these terms from time to time. Continued use of the app after changes constitutes your acceptance of the new terms.</p>
          </div>
          <p className="text-xs text-muted-foreground/60 pt-2">Last updated: May 2025 · Scroll to the bottom to accept.</p>
        </div>
      </div>

      <div className="pt-4 space-y-3">
        <div className="flex gap-1.5 justify-center mb-2">
          <div className="w-1.5 h-1.5 bg-muted-foreground/30 rounded-full" />
          <div className="w-1.5 h-1.5 bg-muted-foreground/30 rounded-full" />
          <div className="w-6 h-1.5 bg-primary rounded-full" />
          <div className="w-1.5 h-1.5 bg-muted-foreground/30 rounded-full" />
        </div>
        <Button
          onClick={onNext}
          disabled={!accepted}
          className="w-full bg-gradient-to-r from-primary to-violet-500 hover:opacity-90 transition-opacity shadow-lg shadow-primary/20 text-base h-12 rounded-xl font-semibold disabled:opacity-40"
        >
          {accepted ? "Accept & Continue" : "Scroll to read"}
        </Button>
      </div>
    </div>
  );
}

function ContinueWithEmailScreen({ onFinish }: { onFinish: () => void }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [, setLocation] = useLocation();

  const handleContinue = () => {
    const result = gmailSchema.safeParse(email);
    if (!result.success) {
      setError(result.error.errors[0].message);
      return;
    }
    sessionStorage.setItem(EMAIL_KEY, email);
    localStorage.setItem(ONBOARDING_KEY, "done");
    onFinish();
    setLocation("/login");
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleContinue();
  };

  return (
    <div className="flex flex-col h-full px-6 py-8">
      <div className="flex-1 flex flex-col justify-center gap-8">
        <div className="text-center">
          <div className="w-16 h-16 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center mx-auto mb-4">
            <Mail className="w-8 h-8 text-primary" />
          </div>
          <h2 className="text-2xl font-bold text-foreground">Continue with Email</h2>
          <p className="text-muted-foreground text-sm mt-2">Enter your Gmail address to get started. Only Google accounts are supported.</p>
        </div>

        <div className="space-y-3">
          <div className="relative">
            <Input
              type="email"
              placeholder="you@gmail.com"
              value={email}
              onChange={e => { setEmail(e.target.value); setError(""); }}
              onKeyDown={handleKeyDown}
              className="bg-card/60 border-border focus:border-primary transition-colors h-12 rounded-xl text-base pr-4"
              autoFocus
              autoComplete="email"
            />
          </div>
          {error && (
            <p className="text-xs text-destructive flex items-center gap-1.5 px-1">
              <span>⚠</span> {error}
            </p>
          )}
          <div className="flex items-start gap-2 px-1">
            <Shield className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
            <p className="text-xs text-muted-foreground">We only accept Gmail addresses to keep ElhamChat secure and verified.</p>
          </div>
        </div>
      </div>

      <div className="pt-4 space-y-3">
        <div className="flex gap-1.5 justify-center mb-2">
          <div className="w-1.5 h-1.5 bg-muted-foreground/30 rounded-full" />
          <div className="w-1.5 h-1.5 bg-muted-foreground/30 rounded-full" />
          <div className="w-1.5 h-1.5 bg-muted-foreground/30 rounded-full" />
          <div className="w-6 h-1.5 bg-primary rounded-full" />
        </div>
        <Button
          onClick={handleContinue}
          disabled={!email.trim()}
          className="w-full bg-gradient-to-r from-primary to-violet-500 hover:opacity-90 transition-opacity shadow-lg shadow-primary/20 text-base h-12 rounded-xl font-semibold disabled:opacity-40"
        >
          Continue
          <ChevronRight className="w-4 h-4 ml-1" />
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          Already have an account?{" "}
          <button
            onClick={() => { localStorage.setItem(ONBOARDING_KEY, "done"); onFinish(); setLocation("/login"); }}
            className="text-primary hover:underline font-medium"
          >
            Sign in
          </button>
        </p>
      </div>
    </div>
  );
}

export function isOnboardingDone(): boolean {
  return localStorage.getItem(ONBOARDING_KEY) === "done";
}

const STEPS = ["splash", "getstarted", "terms", "email"] as const;

export default function OnboardingFlow() {
  const [step, setStep] = useState(0);
  const [exiting, setExiting] = useState(false);

  const advance = () => {
    setExiting(true);
    setTimeout(() => {
      setStep(s => s + 1);
      setExiting(false);
    }, 200);
  };

  const stepKey = STEPS[step] ?? "done";

  return (
    <div className="min-h-screen bg-background flex items-center justify-center relative overflow-hidden">
      <div className="absolute top-0 left-1/4 w-72 h-72 bg-primary/8 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-violet-500/6 rounded-full blur-3xl pointer-events-none" />

      <div
        className={`w-full max-w-sm h-[680px] relative z-10 transition-all duration-200 ${exiting ? "opacity-0 translate-y-2" : "opacity-100 translate-y-0 animate-in fade-in slide-in-from-bottom-3 duration-300"}`}
        key={stepKey}
      >
        {step === 0 && <SplashScreen onNext={advance} />}
        {step === 1 && <GetStartedScreen onNext={advance} />}
        {step === 2 && <TermsScreen onNext={advance} />}
        {step === 3 && <ContinueWithEmailScreen onFinish={() => {}} />}
      </div>
    </div>
  );
}
