import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app";
import "./styles/global.css";
const AccountApp = lazy(() => import("./lib/account-app"));
const enabled =
  window.isSecureContext &&
  !!import.meta.env.VITE_CONVEX_URL &&
  /^pk_(test|live)_/.test(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY ?? "");
createRoot(document.getElementById("root")!).render(
  enabled ? (
    <Suspense
      fallback={<App account={{ authMessage: "Connecting to sign-in…" }} />}
    >
      <AccountApp />
    </Suspense>
  ) : (
    <App />
  ),
);
