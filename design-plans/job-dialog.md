# Arrange job details and application fields around the task

Written against `864c16a`.

## Evidence and scope

The populated Jobs board opens `frontend/web/src/components/custom/job-editor.tsx`. The Product designer card at Tideline Studio shows the company, location, stage, directory connection and six buttons in a single narrow stack. The contact's email and its copy action appear alongside two equally prominent creation actions. The edit form separates location from work arrangement with salary and URL. The screenshot and the owner's feedback identify field placement as the issue.

## Design decision

Group the job identity, application status, job facts and directory relationship in that reading order. Open a card to read it. Keep the frequent stage change easy to reach and make secondary connection management available on demand. Use the existing purple-and-black tokens, stock shadcn React Aria primitives and their supported variants. Compose the header, body and footer in the application layer.

## Implementation

- **Details.** Keep the title and company together. Place the stage in a predictable position near the identity. Group location, work arrangement and salary as facts, with the source link and multiline notes when present. Give the connected person or company a single readable area. Keep link, unlink, copy email and nested creation accessible, including the unlinked and stale states. Use one primary action in the footer and retain deletion confirmation.
- **Add and Edit.** Put role and company first. Pair location with work arrangement when there is room. Place salary with job metadata. Give the URL and notes their own rows. Keep visible labels, example placeholders and stock field controls. At narrow widths follow the same reading order in a single column.
- **Ownership.** Change the job editor and its connection composition. Confine changes to the shared picker to an opt-in layout used here. Keep stock registry files byte-identical and preserve form submission, pending states, errors, focus return and account data contracts.

## Acceptance

Exercise a sparse application and a long populated title, keyboard selection, nested contact creation, changing a stage, saving an edit and cancelling deletion. Verify the details and edit views at desktop and 320–390 px widths, including a short viewport. The footer must be reachable and the page behind the dialog must stay in place. Inspect both themes and capture the rendered result for review. Run `bun run check` and `bun run build`.
