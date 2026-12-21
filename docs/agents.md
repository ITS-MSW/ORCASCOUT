# Connect an agent to Mitos

Your agents can save and move jobs on your board, add resumes to your Resume library and add message templates with a personal API key. Create one in Mitos under **Settings → API keys**, then copy it. Mitos shows a key only once.

Each key has permissions: adding and updating jobs, reading jobs, reading and adding resumes, and reading and adding templates. **Edit permissions** changes them for a key your agents already use, without a new key.

## MCP clients

The MCP server is `https://orcascout.vercel.app/api/mcp`. It offers:

- **Jobs:** `list_jobs` (filter by stage or search), `get_job`, `create_job`, `import_job_from_url`, `set_job_status` (move a job to another stage, with a note) and `update_job` (fix its fields or add notes).
- **Resumes:** `list_resumes`, `get_resume` (its saved text and a download link), `add_resume`, `start_resume_upload` and `update_resume` (rename it or change its text).
- **Templates:** `list_templates` (search or filter by tag), `get_template`, `create_template` and `update_template`.

`add_resume` takes a PDF, Word (.docx), PNG, JPEG or WebP file up to 10 MiB. An agent can send a file under about 3 MB as `file.base64`. For a larger file, or to keep the file out of the conversation, `start_resume_upload` gives a one-time link: the agent uploads the file there with `curl` and passes the `storageId` it gets back to `add_resume` as `fileId`. Saving the resume's plain text as `text` lets other agents read it with `get_resume`.

**Claude (claude.ai and the desktop app):** In **Customize → Connectors**, select **Add custom connector**, enter the server URL, choose **No sign-in** and add a request header `authorization` with the value `Bearer mitos_…`. Request headers are in beta and may not be available to every account yet.

**Claude Code:**

```sh
claude mcp add --transport http mitos https://orcascout.vercel.app/api/mcp --header "Authorization: Bearer mitos_…"
```

**Codex** (`~/.codex/config.toml`):

```toml
[mcp_servers.mitos]
url = "https://orcascout.vercel.app/api/mcp"
bearer_token_env_var = "MITOS_API_KEY"
```

**Cursor and other clients** (`mcp.json`):

```json
{
  "mcpServers": {
    "mitos": {
      "url": "https://orcascout.vercel.app/api/mcp",
      "headers": { "Authorization": "Bearer mitos_…" }
    }
  }
}
```

A client that only runs local servers can use `npx mcp-remote https://orcascout.vercel.app/api/mcp --header "Authorization: Bearer mitos_…"`.

## HTTP API

Any bot that can send an HTTP request can use the API. **Settings → API keys** shows its base URL, which ends in `.convex.site/api/v1`.

```sh
# Save a job from fields
curl -X POST "$MITOS_API/jobs" -H "Authorization: Bearer $MITOS_API_KEY" -H "Content-Type: application/json" \
  -d '{"title":"Platform engineer","companyName":"Acme","url":"https://jobs.acme.com/42","status":"saved"}'

# Save a job from a listing link
curl -X POST "$MITOS_API/jobs/import" -H "Authorization: Bearer $MITOS_API_KEY" -H "Content-Type: application/json" \
  -d '{"url":"https://www.linkedin.com/jobs/view/1234567890"}'

# List jobs in one stage, without notes
curl "$MITOS_API/jobs?status=applied&fields=summary&limit=20" -H "Authorization: Bearer $MITOS_API_KEY"

# Search, read one job, and move it to Interview with a note
curl "$MITOS_API/jobs?q=react%20oujda" -H "Authorization: Bearer $MITOS_API_KEY"
curl "$MITOS_API/jobs/$JOB_ID" -H "Authorization: Bearer $MITOS_API_KEY"
curl -X PATCH "$MITOS_API/jobs/$JOB_ID" -H "Authorization: Bearer $MITOS_API_KEY" -H "Content-Type: application/json" \
  -d '{"status":"interview","appendNotes":"Recruiter call on Monday"}'

# Record the resume you sent (null takes it off)
curl -X PATCH "$MITOS_API/jobs/$JOB_ID" -H "Authorization: Bearer $MITOS_API_KEY" -H "Content-Type: application/json" \
  -d '{"resumeId":"'"$RESUME_ID"'"}'
```

```sh
# Add a resume from a file, then save its plain text
curl -X POST "$MITOS_API/resumes?name=Frontend%202026" -H "Authorization: Bearer $MITOS_API_KEY" \
  -H "Content-Type: application/pdf" --data-binary @resume.pdf
curl -X PATCH "$MITOS_API/resumes/$RESUME_ID" -H "Authorization: Bearer $MITOS_API_KEY" -H "Content-Type: application/json" \
  -d '{"text":"Ada Lovelace, frontend engineer…"}'

# Add a message template and find it again
curl -X POST "$MITOS_API/templates" -H "Authorization: Bearer $MITOS_API_KEY" -H "Content-Type: application/json" \
  -d '{"title":"Follow-up","subject":"After our call","body":"Hi [Name], thank you for your time.","tags":["interview"]}'
curl "$MITOS_API/templates?q=follow&tag=interview&fields=summary" -H "Authorization: Bearer $MITOS_API_KEY"
```

Stages are `saved`, `applied`, `interview`, `offer`, `rejected`, `ghosted` and `archived`. Sending the same listing link twice, even with tracking parameters, returns the saved job with `"created": false`. When an import fails, `error.details.problem` says why (`blocked`, `not_found`, `unreadable` and others), and sending the posting `text` works in every case. Sending the same resume file twice returns the saved version. Each key can make 120 requests a minute. The [agent API spec](../specs/agent-api.md) lists every field and error.
