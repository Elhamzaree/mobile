import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link } from "wouter";
import { useRegister } from "@workspace/api-client-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Loader2, Zap } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { FeedbackButton } from "@/components/FeedbackModal";

const registerSchema = z.object({
  email: z
    .string()
    .email("Enter a valid email")
    .refine((e) => e.toLowerCase().endsWith("@gmail.com"), "Only Gmail addresses (@gmail.com) are supported"),
  username: z.string().min(3, "At least 3 characters").max(30, "Max 30 characters").regex(/^[a-zA-Z0-9_]+$/, "Letters, numbers, underscores only"),
  displayName: z.string().min(1, "Display name is required").max(50),
  password: z.string().min(8, "At least 8 characters"),
});

type RegisterForm = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const { login } = useAuth();
  const { toast } = useToast();
  const registerMutation = useRegister();

  const form = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: { email: "", username: "", displayName: "", password: "" },
  });

  const onSubmit = (data: RegisterForm) => {
    registerMutation.mutate(
      { data },
      {
        onSuccess: (res) => {
          login(res.token, res.user);
        },
        onError: (err: any) => {
          const message = err?.data?.error ?? "Registration failed";
          toast({ title: "Registration failed", description: message, variant: "destructive" });
        },
      },
    );
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4 relative overflow-hidden">
      {/* Decorative background blobs */}
      <div className="absolute top-0 right-1/4 w-72 h-72 bg-primary/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-1/4 w-96 h-96 bg-violet-500/8 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-sm relative z-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
        {/* Logo */}
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary to-violet-500 flex items-center justify-center mb-4 shadow-xl shadow-primary/30 ring-1 ring-primary/20">
            <Zap className="w-8 h-8 text-white" fill="white" />
          </div>
          <h1 className="text-3xl font-bold text-foreground tracking-tight">ElhamChat</h1>
          <p className="text-muted-foreground text-sm mt-1.5">Join the conversation</p>
        </div>

        {/* Card */}
        <div className="bg-card/80 backdrop-blur border border-border rounded-2xl p-6 shadow-xl">
          <h2 className="text-lg font-semibold text-foreground mb-5">Create account</h2>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="displayName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Display name</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="Your full name" data-testid="input-displayname" className="bg-background/60 border-border focus:border-primary transition-colors" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="username"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Username</FormLabel>
                    <FormControl>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">@</span>
                        <Input {...field} placeholder="username" data-testid="input-username" className="bg-background/60 border-border focus:border-primary transition-colors pl-7" />
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Email</FormLabel>
                    <FormControl>
                      <Input {...field} type="email" placeholder="you@example.com" data-testid="input-email" className="bg-background/60 border-border focus:border-primary transition-colors" />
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
                      <Input {...field} type="password" placeholder="Min 8 characters" data-testid="input-password" className="bg-background/60 border-border focus:border-primary transition-colors" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button
                type="submit"
                className="w-full mt-1 bg-gradient-to-r from-primary to-violet-500 hover:opacity-90 transition-opacity shadow-lg shadow-primary/20"
                data-testid="button-register"
                disabled={registerMutation.isPending}
              >
                {registerMutation.isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Creating account...
                  </>
                ) : (
                  "Create account"
                )}
              </Button>
            </form>
          </Form>

        </div>

        <p className="text-center text-sm text-muted-foreground mt-4">
          Already have an account?{" "}
          <Link href="/login">
            <span className="text-primary hover:underline cursor-pointer font-medium">Sign in</span>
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
