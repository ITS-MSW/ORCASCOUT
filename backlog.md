# OrcaScout v2 backlog

The [UI stack spec](specs/ui-stack.md) defines the current components and screen mappings. The [foundation spec](specs/foundation.md) records the original foundation. Rebuild the manual application tracker in the milestones below. A source-implemented flow has a route or control connected to code at the pinned revision. That classification does not establish a successful production run.

## What exists

In the v2 review workspace, the dashboard, application board, directory, CVs, templates and profile now have working manual flows. Browser verification used fictional Mirage records, including job stage changes, directory links, file downloads, template edits and profile persistence. Real account sign-in, cloud file storage and deployment still require verification. The v2 sign-in and signup pages use the Devl card for password and email-code flows, email-code recovery, and Google and LinkedIn sign-in. Additional account requirements continue in Clerk. The baseline inventory below describes the original app.

Jobs support an optional [company website](specs/job-company-website.md) for application logos without creating a directory entry.

The user's agents can save, list, search, read, move and update jobs, add and read resumes, and add and edit message templates with personal API keys, through the [agent HTTP API and MCP server](specs/agent-api.md).

Templates now show the saved subject and body together in full-width message cards, with the filters and copy actions described in the [template library spec](specs/template-library.md). Dashboard activity covers 60 local calendar days including today and can be filtered by current stage.

The fresh checkout starts at `c6b790c92913ffe83755c4e066c6cbe6c35bde19` (v1.2 changelog). The older sibling checkout is one commit ahead, at `81fdcad96c0c1cb17f2ff5ae3d3449fb31fa1bd8` on local `v1.3`, with additional uncommitted work. Evidence paths below refer to the original source tree at the stated revision. Use `git show <revision>:<path>` after the workspace move.

| Route or entry point | Source-implemented behavior at the fresh baseline | Evidence |
| --- | --- | --- |
| `/` | Guest landing, release announcement and sign-in action. A signed-in visitor can enter Dashboard. | `src/app/(guest)/page.tsx` |
| `/sign-in/*`, `/sign-up/*`, `/sso-callback` | Clerk email/password sign-in, signup with email verification and resend, Google and LinkedIn redirect flows, callback and session activation. Auth handlers land on Jobs. The provider bridges Clerk to Convex, then stores the signed-in viewer by token identifier. The account menu and theme toggle live in the app shell. | `src/app/(auth)`, `src/app/ConvexClientProvider.tsx`, `src/components/user-sync.tsx`, `src/middleware.ts`, `convex/users.ts` |
| `/dashboard` | Total Jobs, Applied, Interviews and Offers, five recent jobs, a link to Jobs, and three rates. Counts reflect current status. Applied rate divides Applied by Total, Interview rate divides Interview by Applied, Offer rate divides Offer by Interview. Zero denominators yield zero. All statuses contribute to total, and the backend groups Ghosted with Rejected in its rejected count. | `src/app/(app)/dashboard/page.tsx`, `convex/jobs.ts` (`getStats`, `getRecent`) |
| `/jobs` | Manual add starts in Saved. Seven columns use `saved`, `applied`, `interview`, `offer`, `rejected`, `ghosted`, `archived`. Dragging across columns persists status. Cards open a detail sheet, then an edit dialog or confirmed deletion. The user can maintain title, company name, source URL, location, salary, remote type and notes, and open the original listing. | `src/app/(app)/jobs/page.tsx`, `src/components/{add-job-dialog,job-detail-sheet,job-detail-dialog}.tsx`, `convex/jobs.ts` |
| Job detail → linked connection | Select or unlink a contact or a company from Email DB. The selector clears the old connection when changing it. Company name typed on a job and the linked directory company ID are distinct. The selector also contains add-contact/company entry points. Job details offer email copy for a linked contact. | `src/components/{email-db-selector,job-detail-sheet}.tsx`, `convex/jobs.ts` |
| `/emails` | Email DB is an address book with All, Companies and Contacts tabs, search, counts, cards, detail panels, create/edit and confirmed deletion. Companies have one or more email addresses, LinkedIn links, notes, tags, related contacts and jobs. Contacts carry email, LinkedIn, phone, position, optional company, notes and tags. Log Contact updates last-contact time. Copy email, launch a mail client or open LinkedIn from the relevant control. Removing a contact detaches jobs. Removing a company detaches contacts and jobs. | `src/app/(app)/emails/page.tsx`, `src/components/{company,contact}-detail-view.tsx`, `convex/{contacts,companies}.ts` |
| `/cvs` | Named PDF/DOCX versions. The UI enforces allowed file types and a 10 MiB ceiling. Request an upload URL, upload the file and save its metadata. List newest first, rename, open the file URL or confirm removal of the record and stored file. Baseline upload supplies file metadata without extracting document text. | `src/components/{cv-upload-dialog,cv-card}.tsx`, `convex/cvs.ts` |
| `/templates` | Create/edit/delete a template with title, optional subject, body and tags. Search title, subject and body, combine with a match on any selected tag, open details, copy subject, body or combined text. These are manual templates. | `src/app/(app)/templates/page.tsx`, `src/components/{add-template-dialog,template-card,template-detail-view}.tsx`, `convex/templates.ts` |
| `/profile` | Save job title, add/remove skills, select timezone and keep a default email signature. Clerk account controls are separate from this application profile. | `src/components/profile-form.tsx`, `convex/users.ts` |

### Data that must survive the move

| Tables | Existing contract |
| --- | --- |
| `users`, `jobs` | Identity lookup by token and email. Jobs belong to a user, with user/status, contact and linked-company indexes. Preserve optional fields such as source, applied date, tags, CV link, fit score/rationale and both timestamps. The board writes status changes and update time. It has no persisted within-column ordering. |
| `companies`, `contacts` | User-owned directory with company membership and reverse job lookups. Company indexes cover owner and name separately. Contact indexes cover owner, company and email separately. |
| `cv_versions`, `email_templates` | User-owned versions retain file reference, optional text and creation date. Templates retain subject/body/tags. Both have a user index. |
| `ai_requests`, `generated_content` | Preserve usage records and per-job saved email/cover letter data even while their UI is deferred. Indexes cover user/time, job/type and user. |
| `activities`, `notifications` | Schema records for activity payloads and scheduled reminders exist. No corresponding end-user feed writer or notification delivery flow was found. Preserve tables and indexes without scheduling a feature. |

`convex/schema.ts` at `c6b790c` defines all ten tables and their indexes.

### Partial flows and documentation claims

- **Deep links.** Company/contact details navigate to `/jobs?selected=<id>`. The Jobs page initializes selection locally and does not consume this parameter. Resolve it against the viewer’s jobs when rebuilding the directory link. Dashboard recent cards link to the board without an ID.
- **Dashboard semantics.** “Recent activity” reads five jobs in descending creation order on the user index. It does not read the activities table or sort by last update. Rates are ratios of current buckets, not a historical conversion funnel. Preserve these definitions unless a later spec changes them.
- **Auth edges.** The landing page and changelog point to Dashboard, but credential and OAuth completion lead to Jobs. `/forgot-password` is linked without a route. `/debug-auth` is a public developer diagnostic. `page-backup.tsx` is inactive source. Keep these distinct from product pages.
- **Directory creation inside Jobs.** The selector contains nested add dialogs, but their success callback neither links a returned ID nor proves the nested dialog opened. Acceptance belongs to the complete select/create/link journey.
- **CV attachment and extraction.** The schema permits a job CV version and CV text. Baseline CV selection appears in generation forms. A persistent manual “attach CV to job” flow was not found. Keep basic upload independent of text extraction.
- **Templates and delivery.** Copy and mail-client links exist. No first-party email delivery or inbox flow was found. A Chrome extension is marked “Coming Soon.” Keyword matching is advertised without a separate analysis route. Dashboard statistics are the evidenced analytics surface.

### Job import, deferred AI and older-only work

| Found where | Evidence and disposition |
| --- | --- |
| Fresh baseline, connected actions | URL extraction fills job fields and places the extracted description in notes. Fit Score stores a score and rationale. Job detail offers tailored email and cover-letter generation, optional CV for email, required CV for letters, customization, regenerate, copy, explicit save and reopen. Restore only the [reviewable job import](specs/job-import.md). Fit scoring and document generation remain deferred. See `convex/ai.ts`, `src/components/{add-job-dialog,job-ai-view,job-detail-sheet,cv-selector}.tsx`. |
| Fresh baseline, backend support | Usage recording and monthly usage/quota queries exist. The limit field is named `aiDailyQuota` despite a monthly counting window. The source does not establish a complete user-facing quota/enforcement feature. See `convex/{ai,aiUsage,users}.ts`. |
| Sibling v1.3, committed only there | “Review Resume (Teacher Mode)” opens from a job. The reviewer picks a CV, inherits job context when launched from a job, and receives a score, summary and annotated quotes with positive/negative/neutral notes. The renderer supports circles, strikes, underlines and margin comments. The review is persisted in `cv_reviews` with CV/user lookup indexes. The action requires stored CV text, which baseline uploads do not populate. A saved result is read by review ID and no history browser was found. The same commit swaps sidebar anchors for Next links. Neither change adds a route. See sibling `81fdcad`, `convex/{ai_review,schema}.ts` and `src/components/resume-review/`. |
| Sibling v1.3, uncommitted | The upload dialog adds a PDF-only Gemini Vision step after saving, with retries and an internal CV text update. Extraction failure leaves the upload intact. The sibling also has manifest/generated changes and an untracked Bun lockfile. This is local work in progress. Keep the sibling untouched and omit model extraction from every manual upload milestone. |

## Delivery order and acceptance

Each milestone ends with a user journey. For account data use an authorized development identity and disposable records. The following checks describe future acceptance, not checks already performed.

| Milestone | Depends on | Acceptance |
| --- | --- | --- |
| **F · Foundation** | — | Meet the [foundation acceptance checks](specs/foundation.md#testing-decisions). A reviewer can reach the Vite app over the LAN, open a card in the first BoardUI application board and move it across stages. Open Jobs directly and track feature delivery here. Verify separation of account and development records. Record the React/Redact decision and the component sources. |
| **1 · Account and profile** | F | Start as a guest, open a private link, sign in and reach the workspace. Verify signup/code/resend and configured OAuth callback, account menu/sign-out, repeat login to the same Convex viewer, and a second account with its own data. Save and reopen title, skills, timezone and signature. Keep the current Jobs completion destination unless the owner changes it. Surface a working recovery option only if implemented. |
| **2 · Account-backed application board** | 1 | Connect the foundation board to the viewer’s Convex jobs and restore the full manual workflow. With an empty account add a job manually. It appears once in Saved. Move it to Interview, reload, edit notes, reopen the source URL, cancel deletion, then confirm deletion on a disposable job. All seven columns and their counts match the stored jobs. Offer a keyboard/touch way to change status. No model credential is needed. |
| **3 · Dashboard** | 2 | With example jobs in Saved, Applied, Interview and Offer, verify four cards and the three formulas above against the records. Empty and zero-denominator cases give sensible results. Create six jobs and verify five recent entries ordered by creation. A board status change updates counts without creating a spurious activity. |
| **4 · Directory and job relationships** | 1, 2 | Add a company and contact, search each from its tab, edit, log contact and verify the updated time. From a job select a contact, switch to a company, then remove the link. Verify reverse counts, links back to the exact job, explicit handling of a stale link, and dependent references after deletion. Keep unrelated records. Before exposing writes, verify ownership on both sides of a relationship, including the newly selected target. |
| **5 · CV library** | 1 | Upload a named PDF and DOCX, recover from an invalid type/oversized file, refresh, rename, open/download and delete a disposable version. Verify file and record removal. Check that only the owner can retrieve its download URL before enabling private downloads. The baseline URL lookup accepts a storage ID directly. Uploading makes no model call. |
| **6 · Manual template library** | 1 | Create, edit and reopen templates with and without subjects. Test text search with two selected tags, clear filters, copy subject/body/combined and confirm deletion. Report clipboard failure honestly on origins that restrict it. The library works with no generation or email provider. |

Once identity is available, the CV and template milestones can proceed independently of the board. Deferred candidates needing separate owner scope include the extension, reminders, historical analytics and manual job-to-CV attachments. Preserve the original backend contracts for historical AI records. Job import is the approved exception. Deterministic extraction is available by default, with optional server-controlled enrichment.
