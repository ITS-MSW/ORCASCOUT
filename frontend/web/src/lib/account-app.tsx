import { Component, useMemo, type ReactNode } from "react";
import { ClerkProvider, useAuth, useClerk, useUser } from "@clerk/react";
import { accountStore, guest } from "../data/jobs";
import { App } from "../app";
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
  return (
    <App
      account={{
        store,
        accountName: user?.fullName ?? user?.primaryEmailAddress?.emailAddress,
        authMessage: isLoaded ? "Sign in to your account." : "Signing in…",
        signIn:
          isLoaded && !isSignedIn
            ? () => clerk.openSignIn({ fallbackRedirectUrl: "/jobs" })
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
    return this.state.failed ? (
      <App
        account={{
          store: guest,
          authMessage: "Sign-in is unavailable. Reload to try again.",
        }}
      />
    ) : (
      this.props.children
    );
  }
}
export default function AccountApp() {
  return (
    <AuthBoundary>
      <ClerkProvider
        publishableKey={import.meta.env.VITE_CLERK_PUBLISHABLE_KEY}
      >
        <Connected />
      </ClerkProvider>
    </AuthBoundary>
  );
}
