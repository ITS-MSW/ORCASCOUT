import { Component, useMemo, type ReactNode } from "react";
import {
  ClerkProvider,
  ClerkLoaded,
  ClerkLoading,
  ClerkFailed,
  RedirectToTasks,
  useAuth,
  useClerk,
  useUser,
} from "@clerk/react";
import { ClerkEntry } from "./clerk-entry";
import { accountStore, guest } from "../data/jobs";
import { App } from "../app";
import { LogoLoader } from "../components/animations/logo-loader";
function Connected() {
  const { isLoaded, isSignedIn, sessionId } = useAuth();
  const clerk = useClerk();
  const { user } = useUser();
  const store = useMemo(() => {
    if (!isLoaded || (isSignedIn && !sessionId)) return guest;
    if (!isSignedIn) return;
    return accountStore(sessionId, async () => {
      const session = clerk.session;
      if (session?.id !== sessionId) return null;
      const token = await session.getToken({ template: "convex" });
      return clerk.session?.id === sessionId ? token : null;
    });
  }, [clerk, isLoaded, isSignedIn, sessionId]);
  if (!isLoaded) return <LogoLoader label="Loading your account" />;
  if (clerk.session?.currentTask && location.pathname !== "/sso-callback")
    return <RedirectToTasks redirectUrl="/jobs" />;
  return (
    <App
      account={{
        store,
        authEntry: ClerkEntry,
        accountName: user?.fullName ?? user?.primaryEmailAddress?.emailAddress,
        authMessage: "Sign in to your account.",
        signIn:
          !isSignedIn
            ? () => window.location.assign("/sign-in")
            : undefined,
        signOut: isSignedIn
          ? () => clerk.signOut({ redirectUrl: "/" })
          : undefined,
      }}
    />
  );
}
class AuthBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <UnavailableAccount /> : this.props.children;
  }
}

function UnavailableAccount() {
  return <App account={{ store: guest, authMessage: "Sign-in is unavailable. Reload to try again." }} />;
}

export default function AccountApp() {
  return (
    <AuthBoundary>
      <ClerkProvider
        publishableKey={import.meta.env.VITE_CLERK_PUBLISHABLE_KEY}
        signInForceRedirectUrl="/jobs"
        signUpForceRedirectUrl="/jobs"
      >
        <ClerkLoading><LogoLoader label="Loading your account" /></ClerkLoading>
        <ClerkFailed><UnavailableAccount /></ClerkFailed>
        <ClerkLoaded><Connected /></ClerkLoaded>
      </ClerkProvider>
    </AuthBoundary>
  );
}
