# Agent API and MCP server

## Problem

Saving a job requires opening Mitos and filling **Add job**. The user's own agents and bots (Claude, Codex, Grok and others) find roles the user wants to track, but they have no way to put them on the board.

## Experience

**Settings → API keys** lists the endpoints and the user's keys. **Create key** asks for a name and whether the key may also read saved jobs, then shows the key once with a copy action. Each key shows its name, its first characters, its permissions, when it was created and when it was last used. **Revoke** deletes a key after confirmation, and requests that use it fail at once.

Agents connect in one of two ways, both with `Authorization: Bearer <key>` (or `X-API-Key: <key>`):

- **MCP server** at `https://orcascout.vercel.app/api/mcp` (Streamable HTTP, stateless). Tools: `list_jobs` (stage filter, word search, one line per job without notes), `get_job` (one job with its notes), `create_job`, `import_job_from_url` and `update_job` (move a stage, change or clear fields, append notes). Each result is a short text line for the agent plus the data in `structuredContent`, never the same JSON twice.
- **HTTP API** on the Convex HTTP actions origin, `https://<deployment>.convex.site/api/v1`:
  - `POST /jobs` saves a job from fields. `title` and `companyName` are required. `url`, `companyWebsite`, `location`, `salary`, `remoteType` (`remote`, `hybrid`, `onsite`), `notes`, `tags` and `status` (a board stage, `saved` by default) are optional. Unknown fields are rejected.
  - `POST /jobs/import` reads a public listing (`url`) or posting text (`text`) with the same importer as **Add job**, then saves it. It uses the user's monthly AI import allowance.
  - `GET /jobs?status=&q=&fields=&limit=` lists saved jobs, newest first (50 by default, 200 at most). `q` keeps jobs whose role, company, location or tags contain every word. `fields=summary` leaves out `notes`.
  - `GET /jobs/{id}` returns one job with its notes. It needs `jobs:read`.
  - `PATCH /jobs/{id}` changes only the fields sent: the job fields above, `null` or `""` to clear an optional one, and `appendNotes` to add text after the current notes. It needs `jobs:write` and answers 404 for a job that isn't on the key owner's board.
  - `GET /me` returns the key's name and permissions.

Saving is idempotent by listing link: when a job with the same listing is already on the board, the API returns it with `created: false` and HTTP 200 instead of adding a duplicate. A new job returns HTTP 201. Links are compared without `www.`, letter case, trailing slashes, the fragment, the order of query parameters and tracking parameters (`utm_*`, `trk`, `trackingId`, `refId`, `ref`, `gclid`, `fbclid` and similar). LinkedIn, Indeed and Greenhouse links collapse to their job page, so a LinkedIn search link with `currentJobId` matches `/jobs/view/<id>/`. Links are stored cleaned, and rows saved before cleaning still match.

Errors are JSON, `{ "error": { "code", "message" } }`, with 400, 401, 403, 404, 413, 422, 429 or 500. A failed import (`import_failed`) adds `details.problem`: `blocked` (HTTP 401 or 403, or a bot check), `not_found` (HTTP 404 or 410, or an expired posting), `unreadable` (the page has no single job posting), `unsupported`, `rate_limited` or `unavailable`. Every case can be retried with the posting `text`.

## Design

- Keys are `mitos_` followed by 32 random bytes in base64url, generated in a Convex action. Only the SHA-256 hash and the first ten characters are stored, in `api_keys`. Lookup uses the `by_hash` index.
- Permissions are `jobs:write` (always granted) and `jobs:read` (optional). A user can keep 20 keys.
- Each key may make 120 requests a minute (fixed window stored on the key). The response is 429 with `Retry-After`.
- Request bodies are limited to 64 KB and validated in `backend/agent-api/job-input.ts`. Job writes reuse `insertJob` from `backend/convex/jobs.ts`, and imports reuse the importer behind `jobImport.preview`.
- The MCP server (`api/mcp.ts`) is a Vercel Function using `mcp-handler`. It holds no data: every tool forwards the caller's key to the HTTP API, so authentication, limits and validation live in one place. It checks the key when a client connects, and a warm instance remembers a valid key (by its SHA-256) for five minutes so reconnecting skips that round trip. Tool calls are always checked by the HTTP API. It advertises `tools.listChanged: false`, answers the CORS preflight without a key, adds CORS headers to every answer and accepts clients that send only one of `application/json` and `text/event-stream` in `Accept`.
- `vercel.json` sends every path except `/api/*` to the single-page app.

## Acceptance

- Create a key, copy it, reload and confirm only its start is shown. Revoke it and confirm `GET /api/v1/me` answers 401.
- With a key, `POST /api/v1/jobs` creates a job that appears in its stage on the board. Repeat it with the same URL and confirm no second job appears.
- `POST /api/v1/jobs/import` with a public LinkedIn link saves the imported role. An unreadable link answers 422 with the importer's message.
- A key without read permission answers 403 on `GET /api/v1/jobs`.
- Connect an MCP client to `/api/mcp` with the key, list the three tools and save a job with `create_job`. A wrong key fails to connect with 401.
- `bun run check` covers key handling, validation, routes and an MCP client talking to the routes (`backend/agent-api.test.js`, `api/_mcp.test.js`).

## Later

OAuth sign-in for MCP clients that cannot send a header (Clerk as the authorization server), key expiry, deleting a job, and a separate permission for updates if keys need to add jobs without changing them.
