[![Mitos — a job application tracker. A violet thread forms the Mitos mark above a dithered landscape.](docs/media/mitos-cover.png)](https://orcascout.vercel.app)

# Mitos

Pick up a job application where you left it. Mitos keeps the listing, the people you’ve contacted, and your outreach in one workspace. Its name comes from *mítos*, the thread Ariadne gave Theseus to find his way back through the labyrinth.

**[Open Mitos](https://orcascout.vercel.app)** · [Run locally](#run-locally) · [Contribute](#contribute)

## From a listing to a follow-up

1. **Save a role.** Paste a public job link into **Add job**. Review the imported title, company, location, and salary before saving. If the site blocks the import, paste the description instead.
2. **Track the application.** Move the card between stages as you apply, interview, or hear back. Open the dashboard to see recent activity or filter the chart by stage.
3. **Prepare your outreach.** Find the company and its contacts in **Email DB**, preview a résumé in **Resume**, and copy a subject or message from **Templates**.

Let your agents save jobs too. Create a key under **Settings → API keys** and [connect an agent](docs/agents.md) over MCP or HTTP.

Press **⌘K** on macOS or **Ctrl+K** on Windows and Linux to find an application or jump to another page.

## Run locally

Mitos uses React, TanStack Router and Query, Vite, Clerk, and Convex. Install the Bun version pinned in [package.json](package.json), then install the workspace dependencies.

```sh
bun install --frozen-lockfile
```

**Explore with sample data.** Put the following in `frontend/web/.env.development.local`. Start or restart Vite with `bun run dev`, then open `/dashboard?mirage=populated` on the localhost URL it prints.

```dotenv
VITE_MIRAGE=true
```

**Use your development account.** Turn Mirage off, copy [frontend/web/.env.example](frontend/web/.env.example) to `frontend/web/.env.local`, and set `VITE_CONVEX_URL` and `VITE_CLERK_PUBLISHABLE_KEY` for the same environment. Run `bun run dev` and open the printed URL. Sign-in from another device requires HTTPS.

<details>
<summary>Backend setup and development tools</summary>

- To work on backend functions, copy [backend/.env.example](backend/.env.example) to `backend/.env.local`, select your development deployment, and run `bunx convex dev` from `backend/`. This syncs functions to that deployment. Pair the existing Clerk issuer and Convex JWT template when testing sign-in.
- The Vercel build also accepts `NEXT_PUBLIC_CONVEX_URL` and `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` when their Vite equivalents are empty. Keep server credentials out of `VITE_` variables.
- With Mirage enabled, open `/jobs?mirage=empty`, `loading`, `error`, or `populated` by changing the value of the `mirage` parameter. Append `&mirage-reset=1` to restore that scenario. Agentation is available in the desktop development toolbar.

</details>

## Contribute

Branch from `v2.0`, link the feature spec in your PR, and target `v2.0`. Approved releases go from `v2.0` to `main`. Run both checks before opening a PR.

```sh
bun run check
bun run build
```

[Contributor guide](AGENTS.md) · [Feature backlog](backlog.md) · [Workspace architecture](specs/foundation.md)
