import { Switch, Route, Router as WouterRouter, Redirect } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { SocketProvider } from "@/contexts/SocketContext";
import { CallProvider } from "@/contexts/CallContext";
import { IncomingCallModal } from "@/components/IncomingCallModal";
import { ActiveCallScreen } from "@/components/ActiveCallScreen";
import NotFound from "@/pages/not-found";
import LoginPage from "@/pages/LoginPage";
import RegisterPage from "@/pages/RegisterPage";
import ForgotPasswordPage from "@/pages/ForgotPasswordPage";
import ResetPasswordPage from "@/pages/ResetPasswordPage";
import OnboardingFlow, { isOnboardingDone } from "@/pages/onboarding/OnboardingFlow";
import HomePage from "@/pages/HomePage";
import ChatPage from "@/pages/ChatPage";
import GroupChatPage from "@/pages/GroupChatPage";
import SearchPage from "@/pages/SearchPage";
import RequestsPage from "@/pages/RequestsPage";
import ProfilePage from "@/pages/ProfilePage";
import UserProfilePage from "@/pages/UserProfilePage";
import BlockedPage from "@/pages/BlockedPage";
import SettingsPage from "@/pages/SettingsPage";
import VerifyEmailPage from "@/pages/VerifyEmailPage";
import AdminPage from "@/pages/AdminPage";
import ChangePasswordPage from "@/pages/ChangePasswordPage";
import CallsPage from "@/pages/CallsPage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 0,
      retry: 1,
      refetchOnWindowFocus: true,
    },
  },
});

function LoadingScreen() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
        <span className="text-sm text-muted-foreground">Loading...</span>
      </div>
    </div>
  );
}

function ProtectedRoute({ component: Component }: { component: React.ComponentType }) {
  const { user, isLoading, token } = useAuth();
  if (isLoading) return <LoadingScreen />;
  if (!token || !user) return <Redirect to="/login" />;
  if (!user.emailVerified) return <Redirect to="/verify-email" />;
  return <Component />;
}

function VerifyEmailRoute() {
  const { user, isLoading, token } = useAuth();
  if (isLoading) return <LoadingScreen />;
  if (!token || !user) return <Redirect to="/login" />;
  return <VerifyEmailPage />;
}

function AdminRoute() {
  const { user, isLoading, token, isAdmin } = useAuth();
  if (isLoading) return <LoadingScreen />;
  if (!token || !user) return <Redirect to="/login" />;
  if (!isAdmin) return <Redirect to="/" />;
  return <AdminPage />;
}

function PublicRoute({ component: Component }: { component: React.ComponentType }) {
  const { user, token } = useAuth();
  if (token && user) {
    if (!user.emailVerified) return <Redirect to="/verify-email" />;
    return <Redirect to="/" />;
  }
  if (!isOnboardingDone()) return <Redirect to="/onboarding" />;
  return <Component />;
}

function OnboardingRoute() {
  const { user, token } = useAuth();
  if (token && user) return <Redirect to="/" />;
  if (isOnboardingDone()) return <Redirect to="/login" />;
  return <OnboardingFlow />;
}

function Router() {
  return (
    <Switch>
      <Route path="/onboarding" component={OnboardingRoute} />
      <Route path="/login" component={() => <PublicRoute component={LoginPage} />} />
      <Route path="/register" component={() => <PublicRoute component={RegisterPage} />} />
      <Route path="/forgot-password" component={() => <PublicRoute component={ForgotPasswordPage} />} />
      <Route path="/reset-password" component={ResetPasswordPage} />
      <Route path="/verify-email" component={VerifyEmailRoute} />
      <Route path="/admin" component={AdminRoute} />
      <Route path="/" component={() => <ProtectedRoute component={HomePage} />} />
      <Route path="/chat/:friendId" component={() => <ProtectedRoute component={ChatPage} />} />
      <Route path="/groups/:groupId" component={() => <ProtectedRoute component={GroupChatPage} />} />
      <Route path="/search" component={() => <ProtectedRoute component={SearchPage} />} />
      <Route path="/requests" component={() => <ProtectedRoute component={RequestsPage} />} />
      <Route path="/profile" component={() => <ProtectedRoute component={ProfilePage} />} />
      <Route path="/users/:userId" component={() => <ProtectedRoute component={UserProfilePage} />} />
      <Route path="/blocked" component={() => <ProtectedRoute component={BlockedPage} />} />
      <Route path="/settings" component={() => <ProtectedRoute component={SettingsPage} />} />
      <Route path="/change-password" component={() => <ProtectedRoute component={ChangePasswordPage} />} />
      <Route path="/calls" component={() => <ProtectedRoute component={CallsPage} />} />
      <Route component={NotFound} />
    </Switch>
  );
}

function AppInner() {
  return (
    <SocketProvider>
      <CallProvider>
        <ActiveCallScreen />
        <IncomingCallModal />
        <Router />
      </CallProvider>
    </SocketProvider>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <AuthProvider>
            <AppInner />
          </AuthProvider>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
