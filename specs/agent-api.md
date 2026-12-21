# Agent API and MCP server

## Problem

Saving a job requires opening Mitos and filling **Add job**. The user's own agents and bots (Claude, Codex, Grok and others) find roles the user wants to track, but they have no way to put them on the board. The same agents tailor resumes and write outreach messages, and they need to add those to the Resume and Templates libraries and move a job once they apply.

## Experience

**Settings → API keys** lists the endpoints and the user's keys. **Create key** asks for a name and its permissions (read saved jobs, read and add resumes, read and add templates, all on by default), then shows the key once with a copy action. **Edit permissions** changes an existing key's permissions; the agent keeps the same key and the change applies to its next request. Each key shows its name, its first characters, its permissions, when it was created and when it was last used. **Revoke** deletes a key after confirmation, and requests that use it fail at once.

Agents connect in one of two ways, both with `Authorization: Bearer <key>` (or `X-API-Key: <key>`):

- **MCP server** at `https://orcascout.vercel.app/api/mcp` (Streamable HTTP, stateless). Job tools: `list_jobs` (stage filter, word search, one line per job without notes), `get_job` (one job with its notes), `create_job`, `import_job_from_url`, `set_job_status` (stage as an enum, optional note) and `update_job` (change or clear fields, append notes). Resume tools: `list_resumes`, `get_resume`, `add_resume` (`fileId` or `file.base64`), `start_resume_upload` and `update_resume`. Template tools: `list_templates`, `get_template`, `create_template` and `update_template`. Each result is a short text line for the agent plus the data in `structuredContent`, never the same JSON twice.
- **HTTP API** on the Convex HTTP actions origin, `https://<deployment>.convex.site/api/v1`:
  - `POST /jobs` saves a job from fields. `title` and `companyName` are required. `url`, `companyWebsite`, `location`, `salary`, `remoteType` (`remote`, `hybrid`, `onsite`), `notes`, `tags`, `status` (a board stage, `saved` by default) and `resumeId` (the resume sent, from `GET /resumes`; another user's or an unknown id is a 400) are optional. Unknown fields are rejected. Jobs report `resumeId` when one is set.
  - `POST /jobs/import` reads a public listing (`url`) or posting text (`text`) with the same importer as **Add job**, then saves it. It uses the user's monthly AI import allowance.
  - `GET /jobs?status=&q=&fields=&limit=` lists saved jobs, newest first (50 by default, 200 at most). `q` keeps jobs whose role, company, location or tags contain every word. `fields=summary` leaves out `notes`.
  - `GET /jobs/{id}` returns one job with its notes. It needs `jobs:read`.
  - `PATCH /jobs/{id}` changes only the fields sent: the job fields above, `null` or `""` to clear an optional one (including `resumeId`), and `appendNotes` to add text after the current notes. It needs `jobs:write` and answers 404 for a job that isn't on the key owner's board.
  - `GET /resumes?limit=` lists resume versions, newest first (100 at most): `id`, `name`, `fileType` (`pdf`, `docx`, `png`, `jpg`, `webp`), `size`, `hasText` and `createdAt`. It needs `resumes:read`.
  - `GET /resumes/{id}` adds the saved `text` and a `downloadUrl`. The link opens the file without a key.
  - `POST /resumes` adds a version. Send the raw file as the body with its `Content-Type` and the version name as `?name=`, or JSON with `name`, optional `text` (50,000 characters at most) and the file as `file` (`base64`, optional `contentType`, `filename`) or as `fileId`. Files are PDF, Word (.docx), PNG, JPEG or WebP up to 10 MiB, recognised by their bytes: a mislabeled file answers 400 with its real type. When the user already has a version with the same file contents, the API returns it with `created: false`. It needs `resumes:write`.
  - `POST /resumes/upload-url` returns `uploadUrl`, a one-time link valid for an hour. POST the file there with its `Content-Type`; it answers `{ "storageId" }`, which `POST /resumes` takes as `fileId`. A file that isn't a resume is deleted when it is claimed.
  - `PATCH /resumes/{id}` renames a version (`name`) or replaces its `text` (`null` clears it). The file can't change; add a new version instead.
  - `GET /templates?q=&tag=&fields=&limit=` lists message templates, newest first. `q` keeps templates whose title, subject or body contain every word; each `tag` keeps templates with any of the tags; `fields=summary` leaves out `body`. It needs `templates:read`.
  - `GET /templates/{id}` returns one template with its body.
  - `POST /templates` saves a template: `title` (200 characters) and `body` (20,000) are required, `subject` (300) and `tags` are optional. The same title, subject and body again returns the saved template with `created: false`. It needs `templates:write`.
  - `PATCH /templates/{id}` changes only the fields sent; `null` clears `subject`, `tags` replaces all tags.
  - `GET /me` returns the key's name and permissions.

Saving is idempotent by listing link: when a job with the same listing is already on the board, the API returns it with `created: false` and HTTP 200 instead of adding a duplicate. A new job returns HTTP 201. Links are compared without `www.`, letter case, trailing slashes, the fragment, the order of query parameters and tracking parameters (`utm_*`, `trk`, `trackingId`, `refId`, `ref`, `gclid`, `fbclid` and similar). LinkedIn, Indeed and Greenhouse links collapse to their job page, so a LinkedIn search link with `currentJobId` matches `/jobs/view/<id>/`. Links are stored cleaned, and rows saved before cleaning still match.

Errors are JSON, `{ "error": { "code", "message" } }`, with 400, 401, 403, 404, 413, 415, 422, 429 or 500. A 403 names the missing permission and says where to turn it on. A failed import (`import_failed`) adds `details.problem`: `blocked` (HTTP 401 or 403, or a bot check), `not_found` (HTTP 404 or 410, or an expired posting), `unreadable` (the page has no single job posting), `unsupported`, `rate_limited` or `unavailable`. Every case can be retried with the posting `text`.

## Design

- Keys are `mitos_` followed by 32 random bytes in base64url, generated in a Convex action. Only the SHA-256 hash and the first ten characters are stored, in `api_keys`. Lookup uses the `by_hash` index.
- Permissions are `jobs:write` (always granted by Settings), `jobs:read`, `resumes:read`, `resumes:write`, `templates:read` and `templates:write`. Settings grants each library's read and write together. `apiKeys.setScopes` changes a key's permissions. A user can keep 20 keys.
- Each key may make 120 requests a minute (fixed window stored on the key). The response is 429 with `Retry-After`.
- Request bodies are limited to 64 KB (templates 128 KB, resumes the 10 MiB file or its base64) and validated in `backend/agent-api/job-input.ts`, `resume-input.ts` and `template-input.ts`, which share `input.ts`. Resume routes live in `backend/convex/agentResumes.ts` and template routes in `agentTemplates.ts`; they write the same `cv_versions` and `email_templates` rows as the Resume and Templates pages, with no schema change. Job writes reuse `insertJob` from `backend/convex/jobs.ts`, and imports reuse the importer behind `jobImport.preview`.
- A file sent inline through MCP must fit a Vercel Function request (4.5 MB), so `file.base64` is limited to 4,000,000 characters (about 3 MB); `start_resume_upload` covers larger files.
- The MCP server (`api/mcp.ts`) is a Vercel Function using `mcp-handler`. It holds no data: every tool forwards the caller's key to the HTTP API, so authentication, limits and validation live in one place. It checks the key when a client connects, and a warm instance remembers a valid key (by its SHA-256) for five minutes so reconnecting skips that round trip. Tool calls are always checked by the HTTP API. It advertises `tools.listChanged: false`, answers the CORS preflight without a key, adds CORS headers to every answer and accepts clients that send only one of `application/json` and `text/event-stream` in `Accept`. A client whose `Accept` leaves out `text/event-stream` gets the JSON-RPC answer as plain `application/json`; the others get the event stream. `add_resume` declares `oneOf` `fileId` or `file`, matching the server's rule that exactly one is sent.
- `vercel.json` sends every path except `/api/*` to the single-page app.

## Acceptance

- Create a key, copy it, reload and confirm only its start is shown. Revoke it and confirm `GET /api/v1/me` answers 401.
- With a key, `POST /api/v1/jobs` creates a job that appears in its stage on the board. Repeat it with the same URL and confirm no second job appears.
- `POST /api/v1/jobs/import` with a public LinkedIn link saves the imported role. An unreadable link answers 422 with the importer's message.
- A key without read permission answers 403 on `GET /api/v1/jobs`.
- Connect an MCP client to `/api/mcp` with the key, list the tools and save a job with `create_job`. A wrong key fails to connect with 401.
- With a key that has resume permissions, `add_resume` with a small PDF adds a version that appears on the Resume page and downloads intact. `start_resume_upload` then `curl` then `add_resume` with `fileId` does the same for a large file. A key without them answers 403 naming `resumes:read` or `resumes:write`; turning them on with **Edit permissions** makes the next call work.
- `create_template` adds a template that appears on the Templates page with its subject, body and tags, and `list_templates` finds it by a word and a tag.
- `set_job_status` moves a job to another column on the board and adds its note.
- `bun run check` covers key handling, validation, routes and an MCP client talking to the routes (`backend/agent-api.test.js`, `api/_mcp.test.js`).

## Later

OAuth sign-in for MCP clients that cannot send a header (Clerk as the authorization server), key expiry, deleting jobs, resumes or templates, and a separate permission for updates if keys need to add jobs without changing them.
