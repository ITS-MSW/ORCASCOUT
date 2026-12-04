# Identify and open a saved CV

Written against `d75574a`.

The CVs route opens `CvLibrary`. Its list currently renders a series of large panels containing a title button and an unlabeled date. Whether a version has a file is only disclosed after opening it. In the detail dialog the file actions appear as small links while Rename and Delete occupy the prominent footer. The user reports that the page is difficult to understand.

## Design decision

Use the full width of the workspace for a grid of CV cards. Follow the supplied reference with a tinted inset cover, a pill showing the upload date, a prominent version name, and a separate footer with attachment status and Details. Show three columns on desktop, two on tablet and one on narrow phones. Use Devl theme colors in both modes and the stock Coss button. The cover and Details open the same CV. In the dialog, prioritize opening a PDF or downloading the document. Keep management actions secondary and keep deletion confirmation.

## Implementation and verification

Keep file metadata in the info dialog body. Put Delete, Rename, Download and Open in one footer, with Open primary for PDFs and images and Download primary for Word files. Check the footer at phone width and preserve deletion confirmation.

Keep the cover colors. Place the file icon at the top right and show the first page of a PDF or the uploaded image below the version name, inset into the colored cover. Use the same owner-scoped file access as Details and load previews near the viewport. Accept PNG, JPEG and WebP images alongside PDF and existing Word uploads, with the same 10 MiB limit. Check both supplied résumé formats in local browser storage.

- Update `frontend/web/src/components/custom/cv-library.tsx`. Use the existing Coss controls, Devl theme, document icons and stock dialog parts. Keep Upload CV in the shared top bar.
- Show only metadata the record contains. Obtain format and size from the selected file when it is opened. Preserve lazy, owner-scoped file access and the existing upload limits.
- Support long version names, files with missing attachments, the empty library, loading and retry. Check a populated library on desktop and at phone width.
- Verify PDF open and download actions, DOCX download, upload, rename, cancel and confirmed deletion using disposable Mirage records. Check keyboard focus and run `bun run check` and `bun run build`.
