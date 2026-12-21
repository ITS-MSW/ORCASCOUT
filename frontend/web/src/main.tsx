import "./lib/display-preferences";
import { lazy, Suspense } from "react";
import { WorkspaceProviders } from "./lib/workspace-providers";
import { createRoot } from "react-dom/client";
import { App } from "./app";
import { local } from "./data/jobs";
import { mirageEnabled } from "./lib/browser-workspace";
import "./styles/global.css";
import { LogoLoader } from "./components/animations/logo-loader";

const AccountApp = lazy(() => import("./lib/account-app"));
const Feedback = import.meta.env.DEV
  ? lazy(() => import("agentation").then(({ Agentation }) => ({ default: Agentation })))
  : null;
const root = createRoot(document.getElementById("root")!);

async function start() {
  const accountEnabled = window.isSecureContext && !!import.meta.env.VITE_CONVEX_URL
    && /^pk_(test|live)_/.test(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY ?? "");
  let workspace = <App />;
  if (import.meta.env.DEV && mirageEnabled) {
    const { prepareMirage } = await import("./dev/mirage/start");
    await prepareMirage();
    workspace = <App account={{ store: local, accountName: "Sam Vale", authMessage: "Account sign-in is unavailable in this workspace." }} />;
  } else if (accountEnabled) {
    workspace = (
      <Suspense fallback={<LogoLoader label="Loading your account" />}>
        <AccountApp />
      </Suspense>
    );
  }
  root.render(<WorkspaceProviders>{workspace}{Feedback && <Suspense fallback={null}><Feedback /></Suspense>}</WorkspaceProviders>);
}

void start().catch(() => root.render(<main><h1>Workspace unavailable</h1><p>Reload to try again.</p></main>));
