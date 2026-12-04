import type { ComponentProps } from "react";
import {
  HandleSSOCallback,
  SignIn,
  SignUp,
  useClerk,
  useSignIn,
  useSignUp,
} from "@clerk/react";
import {
  SignInCard,
  type AuthActions,
  type CodePurpose,
} from "../components/devl/sign-in-card";
import type { EntryProps } from "./auth-entry";

type Response = { error: { message: string; longMessage?: string } | null };
async function checked(request: Promise<Response>) {
  const { error } = await request;
  if (error) throw new Error(error.longMessage || error.message);
}

const continueSignIn = "/sign-in?continuation=true";
const continueSignUp = "/sign-up?continuation=true";

export function ClerkEntry({ mode, continuation }: EntryProps) {
  const clerk = useClerk();
  const { signIn } = useSignIn();
  const { signUp } = useSignUp();

  async function navigate({
    session,
    decorateUrl,
  }: Parameters<ComponentProps<typeof HandleSSOCallback>["navigateToApp"]>[0]) {
    if (session.currentTask) {
      await clerk.redirectToTasks({ redirectUrl: "/jobs" });
    } else {
      window.location.replace(decorateUrl("/jobs"));
    }
  }

  if (mode === "sso-callback") {
    const pending = Boolean(signIn.id || signUp.id || signIn.existingSession || signUp.existingSession);
    return (
      <section className="grid max-w-sm justify-items-start gap-3">
        <h1 className="text-xl font-semibold">{pending ? "Finishing sign-in" : "Sign-in link unavailable"}</h1>
        <p className="text-sm text-muted-foreground">
          {pending ? "If sign-in does not finish, you can start again." : "Start a new sign-in to connect your account."}
        </p>
        <a className="underline" href="/sign-in">Return to sign in</a>
        <HandleSSOCallback
          navigateToApp={navigate}
          navigateToSignIn={() => window.location.replace(continueSignIn)}
          navigateToSignUp={() => window.location.replace(continueSignUp)}
        />
      </section>
    );
  }

  if (continuation)
    return mode === "sign-up" ? (
      <SignUp
        routing="hash"
        signInUrl={continueSignIn}
        forceRedirectUrl="/jobs"
      />
    ) : (
      <SignIn
        routing="hash"
        signUpUrl={continueSignUp}
        forceRedirectUrl="/jobs"
      />
    );

  async function finishSignIn() {
    if (signIn.status === "complete")
      await checked(signIn.finalize({ navigate }));
    else window.location.replace(continueSignIn);
  }

  async function finishSignUp() {
    if (signUp.status === "complete")
      await checked(signUp.finalize({ navigate }));
    else window.location.replace(continueSignUp);
  }

  async function sendExistingCode(purpose: CodePurpose) {
    if (purpose === "sign-up")
      await checked(signUp.verifications.sendEmailCode());
    else if (purpose === "reset")
      await checked(signIn.resetPasswordEmailCode.sendCode());
    else await checked(signIn.emailCode.sendCode());
  }

  const actions: AuthActions = {
    async password(identifier, password) {
      if (mode === "sign-in") {
        await checked(signIn.password({ identifier, password }));
        await finishSignIn();
      } else {
        await checked(signUp.password({ emailAddress: identifier, password }));
        if (
          signUp.status === "missing_requirements" &&
          signUp.unverifiedFields.includes("email_address") &&
          !signUp.missingFields.length
        ) {
          await sendExistingCode("sign-up");
          return "verify";
        }
        await finishSignUp();
      }
    },
    async sendCode(email, purpose) {
      await checked(signIn.create({ identifier: email }));
      if (signIn.status !== "needs_first_factor") {
        await finishSignIn();
        return;
      }
      await sendExistingCode(purpose);
      return "sent";
    },
    resend: sendExistingCode,
    async verifyCode(code, purpose) {
      if (purpose === "sign-up") {
        await checked(signUp.verifications.verifyEmailCode({ code }));
        await finishSignUp();
      } else if (purpose === "reset") {
        await checked(signIn.resetPasswordEmailCode.verifyCode({ code }));
        if (signIn.status === "needs_new_password") return "new-password";
        await finishSignIn();
      } else {
        await checked(signIn.emailCode.verifyCode({ code }));
        await finishSignIn();
      }
    },
    async newPassword(password) {
      await checked(signIn.resetPasswordEmailCode.submitPassword({ password }));
      await finishSignIn();
    },
    async social(strategy) {
      const options = {
        strategy,
        redirectUrl: new URL("/sso-callback", window.location.origin).href,
        redirectUrlComplete: new URL("/jobs", window.location.origin).href,
      };
      const provider = strategy === "oauth_google" ? "Google" : "LinkedIn";
      try {
        // A provider button starts a fresh attempt even after an identifier was rejected.
        const attempt = mode === "sign-up" ? clerk.client.signUp : clerk.client.signIn;
        await attempt.authenticateWithRedirect(options);
      } catch {
        throw new Error(`Could not open ${provider}. Try again or continue with email.`);
      }
    },
  };
  return <SignInCard key={mode} mode={mode} actions={actions} />;
}
