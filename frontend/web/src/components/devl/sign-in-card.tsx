"use client";

import {
  ArrowLeftIcon,
  CheckIcon,
  CircleAlertIcon,
  EyeIcon,
  EyeOffIcon,
  MailOpenIcon,
} from "lucide-react";
import {
  AnimatePresence,
  motion,
  useAnimationControls,
  useReducedMotion,
} from "motion/react";
import {
  type FormEvent,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";

import { cn } from "@/lib/utils";

export type SignInMethod = "password" | "code";
export type AuthMode = "sign-in" | "sign-up";
export type Provider = "oauth_google" | "oauth_linkedin_oidc";
export type CodePurpose = AuthMode | "reset";
type CardView = "form" | "reset" | "sent" | "new-password";

export interface AuthActions {
  password(identifier: string, password: string): Promise<"verify" | void>;
  sendCode(email: string, purpose: "sign-in" | "reset"): Promise<"sent" | void>;
  resend(purpose: CodePurpose): Promise<void>;
  verifyCode(
    code: string,
    purpose: CodePurpose,
  ): Promise<"new-password" | void>;
  newPassword(password: string): Promise<void>;
  social(provider: Provider): Promise<void>;
}

const ease = [0.23, 1, 0.32, 1] as const;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function useMeasuredHeight<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [height, setHeight] = useState<number | "auto">("auto");
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setHeight(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, height] as const;
}

function MethodSwitch({
  value,
  onChange,
}: {
  value: SignInMethod;
  onChange: (m: SignInMethod) => void;
}) {
  const reduce = useReducedMotion();
  const layoutId = useId();
  const options: { value: SignInMethod; label: string }[] = [
    { value: "password", label: "Password" },
    { value: "code", label: "Email code" },
  ];
  return (
    <div
      aria-label="Sign-in method"
      className="grid grid-cols-2 rounded-lg bg-muted p-0.5"
      role="radiogroup"
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <label
            className={cn(
              "relative grid h-8 cursor-pointer place-items-center rounded-[calc(var(--radius-lg)-2px)] font-medium text-sm transition-colors duration-150 has-focus-visible:ring-2 has-focus-visible:ring-ring",
              active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
            key={o.value}
          >
            <input
              type="radio"
              name={layoutId}
              className="sr-only"
              checked={active}
              value={o.value}
              onChange={() => onChange(o.value)}
            />
            {active && (
              <motion.span
                className="absolute inset-0 rounded-[inherit] bg-background shadow-xs/5 dark:bg-accent"
                layoutId={layoutId}
                transition={
                  reduce
                    ? { duration: 0 }
                    : { type: "spring", stiffness: 500, damping: 40 }
                }
              />
            )}
            <span className="relative">{o.label}</span>
          </label>
        );
      })}
    </div>
  );
}

function FieldMessage({ id, children }: { id: string; children?: string }) {
  return (
    <AnimatePresence initial={false}>
      {children && (
        <motion.p
          animate={{ height: "auto", opacity: 1 }}
          className="overflow-hidden text-destructive-foreground text-xs"
          exit={{ height: 0, opacity: 0 }}
          id={id}
          initial={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.18, ease }}
        >
          <span className="block pt-1.5">{children}</span>
        </motion.p>
      )}
    </AnimatePresence>
  );
}

function formatClock(s: number) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function SignInCard({
  mode,
  actions,
  unavailable,
}: {
  mode: AuthMode;
  actions?: AuthActions;
  unavailable?: string;
}) {
  const signup = mode === "sign-up";
  const reduce = useReducedMotion();
  const uid = useId();
  const [contentRef, height] = useMeasuredHeight<HTMLDivElement>();
  const shake = useAnimationControls();
  const passwordRef = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [view, setView] = useState<CardView>("form");
  const [method, setMethod] = useState<SignInMethod>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [purpose, setPurpose] = useState<CodePurpose>(mode);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [emailError, setEmailError] = useState<string>();
  const [passwordError, setPasswordError] = useState<string>();
  const [formError, setFormError] = useState<string>();
  const [cooldown, setCooldown] = useState(0);
  const locked = !actions || busy;
  const needsPassword =
    view === "new-password" ||
    (view === "form" && (signup || method === "password"));
  const acceptsUsername = !signup && view === "form" && method === "password";

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  function changeView(next: CardView) {
    setFormError(undefined);
    setEmailError(undefined);
    setPasswordError(undefined);
    setPassword("");
    setShowPassword(false);
    setCode("");
    setView(next);
  }

  async function run(action: (auth: AuthActions) => Promise<void>) {
    if (!actions || busy) return;
    setBusy(true);
    setFormError(undefined);
    try {
      await action(actions);
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : "Could not complete the request. Try again.",
      );
      if (!reduce)
        void shake.start({
          x: [0, -6, 6, -3, 3, 0],
          transition: { duration: 0.32, ease: "easeOut" },
        });
    } finally {
      setBusy(false);
    }
  }

  function sent(forPurpose: CodePurpose) {
    setPurpose(forPurpose);
    setCooldown(30);
    changeView("sent");
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (locked) return;
    const identifier = email.trim();
    const needsIdentifier = view === "form" || view === "reset";
    const badEmail =
      needsIdentifier &&
      (!identifier || (!acceptsUsername && !EMAIL.test(identifier)))
        ? acceptsUsername
          ? "Enter your email or username."
          : "Enter a valid email address."
        : undefined;
    const badPassword =
      needsPassword && !password ? "Enter a password." : undefined;
    setEmailError(badEmail);
    setPasswordError(badPassword);
    if (badEmail || badPassword) {
      document
        .getElementById(uid + (badEmail ? "-email" : "-password"))
        ?.focus();
      if (!reduce)
        void shake.start({
          x: [0, -4, 4, 0],
          transition: { duration: 0.24, ease: "easeOut" },
        });
      return;
    }
    void run(async (auth) => {
      if (view === "sent") {
        if (!code.trim()) throw new Error("Enter the verification code.");
        if ((await auth.verifyCode(code.trim(), purpose)) === "new-password")
          changeView("new-password");
      } else if (view === "new-password") {
        await auth.newPassword(password);
      } else if (view === "reset" || (!signup && method === "code")) {
        const forPurpose = view === "reset" ? "reset" : "sign-in";
        if ((await auth.sendCode(identifier, forPurpose)) === "sent")
          sent(forPurpose);
      } else if ((await auth.password(identifier, password)) === "verify") {
        sent("sign-up");
      }
    });
  }

  const title =
    view === "sent"
      ? "Check your inbox"
      : view === "reset"
        ? "Reset your password"
        : view === "new-password"
          ? "Choose a new password"
          : signup
            ? "Create a Mitos account"
            : "Sign in to Mitos";
  const primary =
    view === "sent"
      ? "Verify code"
      : view === "new-password"
        ? "Save password"
        : view === "reset"
          ? "Send reset code"
          : signup
            ? "Create account"
            : method === "code"
              ? "Send sign-in code"
              : "Sign in";
  const viewMotion = {
    initial: reduce
      ? { opacity: 0, y: 0, filter: "blur(0px)" }
      : { opacity: 0, y: 8, filter: "blur(4px)" },
    animate: { opacity: 1, y: 0, filter: "blur(0px)" },
    exit: reduce
      ? { opacity: 0, y: 0, filter: "blur(0px)" }
      : { opacity: 0, y: -8, filter: "blur(4px)" },
  };
  return (
    <div className="mx-auto w-full max-w-[400px]">
      <div className="overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-xs/5">
        <motion.div
          animate={{ height }}
          className="relative"
          initial={false}
          transition={
            reduce
              ? { duration: 0 }
              : { type: "spring", stiffness: 420, damping: 40 }
          }
        >
          <div ref={contentRef}>
            <AnimatePresence initial={false} mode="popLayout">
              <motion.div
                key={view}
                {...viewMotion}
                transition={{ duration: reduce ? 0 : 0.22, ease }}
                onAnimationComplete={() => {
                  if (view !== "form") heading.current?.focus();
                }}
              >
                <div className="px-6 pt-7 pb-6 sm:px-8">
                  <header className="flex flex-col items-center text-center">
                    {view === "sent" ? (
                      <Envelope />
                    ) : (
                      <img
                        src="/brand/mitos-c-64.png"
                        srcSet="/brand/mitos-c-64.png 1.5x, /brand/mitos-c-mark.png 3x"
                        alt=""
                        width="40"
                        height="40"
                      />
                    )}
                    <h1
                      ref={heading}
                      tabIndex={-1}
                      className="mt-4 text-balance text-lg"
                    >
                      {title}
                    </h1>
                    {view === "sent" && (
                      <p className="mt-1 text-pretty text-muted-foreground text-sm">
                        Enter the code sent to{" "}
                        <strong className="font-medium text-foreground wrap-anywhere">
                          {email.trim()}
                        </strong>
                        .
                      </p>
                    )}
                  </header>
                  {view === "form" && (
                    <>
                      <div className="mt-6 grid grid-cols-2 gap-2">
                        <Button
                          disabled={locked}
                          variant="outline"
                          onClick={() =>
                            void run((auth) => auth.social("oauth_google"))
                          }
                        >
                          Google
                        </Button>
                        <Button
                          disabled={locked}
                          variant="outline"
                          onClick={() =>
                            void run((auth) =>
                              auth.social("oauth_linkedin_oidc"),
                            )
                          }
                        >
                          LinkedIn
                        </Button>
                      </div>
                      <div className="my-5 flex items-center gap-3 text-muted-foreground text-xs">
                        <span className="h-px flex-1 bg-border" />
                        or
                        <span className="h-px flex-1 bg-border" />
                      </div>
                    </>
                  )}
                  <motion.form animate={shake} noValidate onSubmit={submit}>
                    <fieldset disabled={busy} className="min-w-0">
                      {!signup && view === "form" && (
                        <MethodSwitch
                          value={method}
                          onChange={(value) => {
                            setMethod(value);
                            setPassword("");
                            setFormError(undefined);
                            setEmailError(undefined);
                            setPasswordError(undefined);
                          }}
                        />
                      )}
                      {formError && (
                        <div
                          role="alert"
                          className="mt-4 flex gap-2.5 rounded-xl border border-destructive/20 bg-destructive/6 p-3 text-sm"
                        >
                          <CircleAlertIcon className="mt-0.5 size-4 shrink-0 text-destructive-foreground" />
                          {formError}
                        </div>
                      )}
                      {(view === "form" || view === "reset") && (
                        <div className="mt-4 grid gap-2">
                          <label
                            className="font-medium text-sm"
                            htmlFor={uid + "-email"}
                          >
                            {acceptsUsername
                              ? "Email or username"
                              : "Email address"}
                          </label>
                          <Input
                            id={uid + "-email"}
                            value={email}
                            autoComplete={
                              acceptsUsername ? "username" : "email"
                            }
                            type={acceptsUsername ? "text" : "email"}
                            autoCapitalize="none"
                            spellCheck={false}
                            required
                            placeholder={
                              acceptsUsername
                                ? "you@company.com or username"
                                : "you@company.com"
                            }
                            aria-describedby={
                              emailError ? uid + "-email-error" : undefined
                            }
                            aria-invalid={Boolean(emailError)}
                            onChange={(e) => {
                              setEmail(e.target.value);
                              setEmailError(undefined);
                            }}
                          />
                          <FieldMessage id={uid + "-email-error"}>
                            {emailError}
                          </FieldMessage>
                        </div>
                      )}
                      <AnimatePresence initial={false}>
                        {needsPassword && (
                          <motion.div
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            initial={{ height: 0, opacity: 0 }}
                            className="-mx-1 -mb-1 overflow-hidden px-1"
                            transition={{ duration: reduce ? 0 : 0.22, ease }}
                          >
                            <div className="pt-4 pb-1">
                              <div className="flex items-center justify-between">
                                <label
                                  className="font-medium text-sm"
                                  htmlFor={`${uid}-password`}
                                >
                                  {view === "new-password"
                                    ? "New password"
                                    : "Password"}
                                </label>
                                {mode === "sign-in" && view === "form" && (
                                  <button
                                    className="relative -my-1 cursor-pointer rounded px-1 py-1 text-muted-foreground text-xs after:absolute after:-inset-x-1 after:-inset-y-1.5 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                                    disabled={busy}
                                    onClick={() => changeView("reset")}
                                    type="button"
                                  >
                                    Forgot password?
                                  </button>
                                )}
                              </div>
                              <div className="mt-2">
                                <InputGroup>
                                  <InputGroupInput
                                    aria-describedby={
                                      passwordError
                                        ? `${uid}-password-error`
                                        : undefined
                                    }
                                    aria-invalid={
                                      passwordError || formError
                                        ? true
                                        : undefined
                                    }
                                    autoComplete={
                                      signup || view === "new-password"
                                        ? "new-password"
                                        : "current-password"
                                    }
                                    id={`${uid}-password`}
                                    onChange={(e) => {
                                      setPassword(e.target.value);
                                      if (passwordError)
                                        setPasswordError(undefined);
                                    }}
                                    placeholder={
                                      signup || view === "new-password"
                                        ? "Create a password"
                                        : "Your password"
                                    }
                                    required
                                    ref={passwordRef}
                                    type={showPassword ? "text" : "password"}
                                    value={password}
                                  />
                                  <InputGroupAddon align="inline-end">
                                    <Button
                                      aria-label={
                                        showPassword
                                          ? "Hide password"
                                          : "Show password"
                                      }
                                      aria-pressed={showPassword}
                                      onClick={() => setShowPassword((s) => !s)}
                                      size="icon-xs"
                                      variant="ghost"
                                    >
                                      <AnimatePresence
                                        initial={false}
                                        mode="popLayout"
                                      >
                                        <motion.span
                                          animate={{ opacity: 1, scale: 1 }}
                                          className="flex"
                                          exit={{ opacity: 0, scale: 0.6 }}
                                          initial={{ opacity: 0, scale: 0.6 }}
                                          key={showPassword ? "hide" : "show"}
                                          transition={{ duration: 0.14, ease }}
                                        >
                                          {showPassword ? (
                                            <EyeOffIcon />
                                          ) : (
                                            <EyeIcon />
                                          )}
                                        </motion.span>
                                      </AnimatePresence>
                                    </Button>
                                  </InputGroupAddon>
                                </InputGroup>
                              </div>
                              <FieldMessage id={`${uid}-password-error`}>
                                {passwordError}
                              </FieldMessage>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                      {view === "sent" && (
                        <div className="mt-5 grid gap-2">
                          <label
                            htmlFor={uid + "-code"}
                            className="font-medium text-sm"
                          >
                            Verification code
                          </label>
                          <Input
                            id={uid + "-code"}
                            autoComplete="one-time-code"
                            inputMode="numeric"
                            value={code}
                            placeholder="123456"
                            required
                            onChange={(e) => setCode(e.target.value)}
                          />
                        </div>
                      )}
                      {signup && view === "form" && <div id="clerk-captcha" />}
                      {unavailable && (
                        <output className="mt-4 block text-sm text-muted-foreground">
                          {unavailable}
                        </output>
                      )}
                      <div className="mt-5 grid gap-2">
                        <Button
                          loading={busy}
                          disabled={locked}
                          size="lg"
                          type="submit"
                        >
                          {primary}
                        </Button>
                        {view === "sent" && (
                          <Button
                            disabled={locked || cooldown > 0}
                            variant="outline"
                            onClick={() =>
                              void run(async (auth) => {
                                await auth.resend(purpose);
                                setCooldown(30);
                              })
                            }
                          >
                            {cooldown
                              ? "Resend in " + formatClock(cooldown)
                              : "Resend code"}
                          </Button>
                        )}
                        {view !== "form" && (
                          <Button
                            variant="ghost"
                            disabled={busy}
                            onClick={() => changeView("form")}
                          >
                            <ArrowLeftIcon />
                            Back to {signup ? "signup" : "sign in"}
                          </Button>
                        )}
                      </div>
                    </fieldset>
                  </motion.form>
                </div>
                {view === "form" && (
                  <footer className="border-t bg-muted/40 px-6 py-3.5 text-center text-muted-foreground text-sm sm:px-8">
                    {signup ? "Already have an account?" : "New to Mitos?"}{" "}
                    <a
                      href={signup ? "/sign-in" : "/sign-up"}
                      className="rounded font-medium text-foreground underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {signup ? "Sign in" : "Create an account"}
                    </a>
                  </footer>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

function Envelope() {
  const reduce = useReducedMotion();
  return (
    <div className="relative mx-auto size-16">
      <motion.span
        animate={{ scale: 1, opacity: 1, rotate: 0 }}
        className="absolute inset-0 flex items-center justify-center rounded-2xl border bg-muted text-foreground"
        initial={reduce ? false : { scale: 0.85, opacity: 0, rotate: -6 }}
        transition={{ type: "spring", stiffness: 380, damping: 22 }}
      >
        <MailOpenIcon className="size-7" strokeWidth={1.5} />
      </motion.span>
      <motion.span
        animate={{ scale: 1, opacity: 1 }}
        className="absolute -top-1.5 -right-1.5 flex size-6 items-center justify-center rounded-full border-2 border-card bg-success text-success-foreground"
        initial={reduce ? false : { scale: 0.5, opacity: 0 }}
        transition={{
          type: "spring",
          stiffness: 500,
          damping: 24,
          delay: 0.18,
        }}
      >
        <CheckIcon className="size-3.5" strokeWidth={3} />
      </motion.span>
    </div>
  );
}
