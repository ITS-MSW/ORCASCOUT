# Identify and open a saved CV

Written against `d75574a`.

The CVs route opens `CvLibrary`. Its list currently renders a series of large panels containing a title button and an unlabeled date. Whether a version has a file is only disclosed after opening it. In the detail dialog the file actions appear as small links while Rename and Delete occupy the prominent footer. The user reports that the page is difficult to understand.

## Design decision

Present the files as one compact, responsive document library. Lead with the CV name, label the upload date, show attachment availability, and make the action to view file details explicit. In the detail dialog give the file action first priority. PDF can open in the browser and Word files can be downloaded. Keep management actions secondary and keep deletion confirmation.

## Implementation and verification

- Update `frontend/web/src/components/custom/cv-library.tsx`. Use the existing Coss controls, Devl theme, document icons and stock dialog parts. Keep Upload CV in the shared top bar.
- Show only metadata the record contains. Obtain format and size from the selected file when it is opened. Preserve lazy, owner-scoped file access and the existing upload limits.
- Support long version names, files with missing attachments, the empty library, loading and retry. Check a populated library on desktop and at phone width.
- Verify PDF open and download actions, DOCX download, upload, rename, cancel and confirmed deletion using disposable Mirage records. Check keyboard focus and run `bun run check` and `bun run build`.
