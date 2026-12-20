# Agent API and MCP server

## Problem

Saving a job requires opening Mitos and filling **Add job**. The user's own agents and bots (Claude, Codex, Grok and others) find roles the user wants to track, but they have no way to put them on the board.

## Experience

**Settings → API keys** lists the endpoints and the user's keys. **Create key** asks for a name and whether the key may also read saved jobs, then shows the key once with a copy action. Each key shows its name, its first characters, its permissions, when it was created and when it was last used. **Revoke** deletes a key after confirmation, and requests that use it fail at once.

Agents connect in one of two ways, both with `Authorization: Bearer <key>` (or `X-API-Key: <key>`):

- **MCP server** at `https://orcascout.vercel.app/api/mcp` (Streamable HTTP, stateless). Tools: `create_job`, `import_job_from_url`, `list_jobs`.
- **HTTP API** on the Convex HTTP actions origin, `https://<deployment>.convex.site/api/v1`:
  - `POST /jobs` saves a job from fields. `title` and `companyName` are required. `url`, `companyWebsite`, `location`, `salary`, `remoteType` (`remote`, `hybrid`, `onsite`), `notes`, `tags` and `status` (a board stage, `saved` by default) are optional. Unknown fields are rejected.
  - `POST /jobs/import` reads a public listing (`url`) or posting text (`text`) with the same importer as **Add job**, then saves it. It uses the user's monthly AI import allowance.
  - `GET /jobs?status=&limit=` lists saved jobs, newest first (50 by default, 200 at most).
  - `GET /me` returns the key's name and permissions.

Saving is idempotent by listing link: when a job with the same URL (ignoring `www.`, a trailing slash and the fragment) is already on the board, the API returns it with `created: false` and HTTP 200 instead of adding a duplicate. A new job returns HTTP 201. Errors are JSON, `{ "error": { "code", "message" } }`, with 400, 401, 403, 413, 422, 429 or 500.

## Design

- Keys are `mitos_` followed by 32 random bytes in base64url, generated in a Convex action. Only the SHA-256 hash and the first ten characters are stored, in `api_keys`. Lookup uses the `by_hash` index.
- Permissions are `jobs:write` (always granted) and `jobs:read` (optional). A user can keep 20 keys.
- Each key may make 120 requests a minute (fixed window stored on the key). The response is 429 with `Retry-After`.
- Request bodies are limited to 64 KB and validated in `backend/agent-api/job-input.ts`. Job writes reuse `insertJob` from `backend/convex/jobs.ts`, and imports reuse the importer behind `jobImport.preview`.
- The MCP server (`api/mcp.ts`) is a Vercel Function using `mcp-handler`. It holds no data: every tool forwards the caller's key to the HTTP API, so authentication, limits and validation live in one place. It checks the key when a client connects.
- `vercel.json` sends every path except `/api/*` to the single-page app.

## Acceptance

- Create a key, copy it, reload and confirm only its start is shown. Revoke it and confirm `GET /api/v1/me` answers 401.
- With a key, `POST /api/v1/jobs` creates a job that appears in its stage on the board. Repeat it with the same URL and confirm no second job appears.
- `POST /api/v1/jobs/import` with a public LinkedIn link saves the imported role. An unreadable link answers 422 with the importer's message.
- A key without read permission answers 403 on `GET /api/v1/jobs`.
- Connect an MCP client to `/api/mcp` with the key, list the three tools and save a job with `create_job`. A wrong key fails to connect with 401.
- `bun run check` covers key handling, validation, routes and an MCP client talking to the routes (`backend/agent-api.test.js`, `api/_mcp.test.js`).

## Later

OAuth sign-in for MCP clients that cannot send a header (Clerk as the authorization server), key expiry, and tools to move or update a job.
