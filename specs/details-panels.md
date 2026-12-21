# Details panels and the resume sent for a job

## Problem

Job details open in a side panel with quick actions, but companies, contacts, resumes and templates still open centered dialogs in another style. Resume details show only the file type and size. A job can't record which resume version was sent, although `jobs.cvVersionId` exists in the schema.

## Experience

### One panel

`components/custom/side-panel.tsx` owns the panel the job details introduced: a side panel on wide screens and a swipeable bottom sheet on phones, with a bar (what the panel shows, a "…" menu, close), a scrolling body and a footer for forms. Jobs, companies, contacts, resumes and templates all open in it. Edit, rename and delete open inside the same panel and Cancel returns to the details. Adding a job, contact, company, resume or template keeps its dialog.

- **Company:** monogram or logo, name, website, contact and job counts, tags. Quick actions: Write email, Open website, LinkedIn, Edit. Details with copyable emails, notes, contacts (open in the same panel) and linked jobs with their stage. Menu: copy emails, copy name, delete.
- **Contact:** role and company (opens the company), job count, tags. Quick actions: Write email, LinkedIn, Log contact, Edit. Last contacted summary, details, notes, linked jobs with their stage.
- **Resume:** a large first-page preview, name, upload date, file type and how many jobs it was sent for. Quick actions: Open PDF or image, Download, Rename. Details (file name, size, uploaded) and the jobs it was sent for. Menu: copy name, delete. Cards on the Resume page say "Sent for N jobs" in place of "File attached". `/resume?selected=<id>` opens a resume's panel.
- **Template:** title, subject, tags. Quick actions: Copy all, Copy subject, Copy message, Edit. Subject and message with placeholders highlighted, the placeholders to fill and the length. Menu: copy subject, copy message, delete.

### Motion

The panel slides in from the right with a light spring and a slight scale on wide screens, or rises from the bottom on phones, over a fading backdrop (about 380 ms). It leaves faster, accelerating away (about 240 ms), before it unmounts, whether it closes with Escape, the close button, the backdrop, Cancel or a swipe. When it opens and when it switches between details, edit and delete, the view's sections rise in one after another out of a slight blur, the footer rises from the bottom edge, the bar label slides in, and the phone sheet eases to its new height. A linked record that replaces an open panel appears in place. Reduced motion shows every state at once.

### Resume sent

A job's panel has a Resume sent section with the resume's name and upload date, linking to its panel, and a picker to change or clear it. The add and edit forms carry the same picker. Deleting a resume takes it off its jobs; the jobs stay.

Backend: `jobs.create` takes `cvVersionId`, `jobs.update` takes `cvVersionId` (`null` clears it, left out it stays). Both accept only the user's own resumes. `cvs.deleteCV` clears it from the user's jobs. No schema change. The agent API and MCP `create_job` and `update_job` take `resumeId` under the existing `jobs:write` permission, and jobs report `resumeId`.

## Acceptance

- Open a company, a contact, a resume and a template on desktop and at 390 px in both themes. Edit and cancel, edit and save, cancel a delete. Close with Escape, the close button and a swipe; focus returns to the card.
- Choose a resume in a job's panel, see it after reload, change it in Edit, clear it. The resume's panel lists the job; deleting the resume clears it from the job.
- Open and close each panel and switch to Edit and back: the panel and the view ease in and out instead of snapping. With reduced motion on they change at once.
- `bun test backend/job-resume.test.js`, `bun run check` and `bun run build`.
