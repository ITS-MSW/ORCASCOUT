# OrcaScout v2

OrcaScout tracks job applications. The v2 workspace pairs a client-rendered TanStack web app with the existing Convex backend. The [feature backlog](backlog.md) inventories v1 and tracks the rebuild. The [foundation spec](specs/foundation.md) describes the first slice.

## Run locally

Install the Bun version pinned in the root package.json. From the repository root:

```sh
bun install --frozen-lockfile
bun run dev
```

To connect an existing development account, copy frontend/web/.env.example to frontend/web/.env.local and supply the public Convex URL and Clerk publishable key for the same environment. In a v1 checkout these were NEXT_PUBLIC_CONVEX_URL and NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY. The new names are VITE_CONVEX_URL and VITE_CLERK_PUBLISHABLE_KEY. Vite exposes VITE_ variables to the browser. Keep every server credential out of that namespace.

The web app can use the existing Convex deployment directly. For backend development, copy backend/.env.example to backend/.env.local, configure your development deployment, then run the following from backend/:

```sh
bunx convex dev
```

This command syncs backend code to the selected development deployment. Keep the existing Clerk issuer and Convex JWT template paired when testing real sign-in.

## Test on the same network

From the repository root:

```sh
bun run --cwd frontend/web dev --host 0.0.0.0 --port 5173 --strictPort
```

Open the Network URL printed by Vite on the other computer. On a plain HTTP LAN address choose **Try local board**. Applications added there stay in that browser. For the Clerk account flow, open the app on localhost or a trusted HTTPS origin. Both computers need access to the same local network. Vite serves development source, so run this on a trusted LAN.

## Verify

```sh
bun run check
bun run build
```

## Component reference

The source reference belongs under the ignored inspo/ directory:

```sh
git clone https://github.com/Imfa-Solutions/boardui.git inspo/boardui
```

## Contribute

Start a feature or fix branch from v2.0. Link its spec in the PR and target v2.0. The release PR goes from v2.0 to main after the rebuild is approved. See [AGENTS.md](AGENTS.md) for shared implementation rules.
