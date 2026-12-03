# Review workspace

Open any workspace route during development with Mirage enabled. The real screens show related fictional applications, companies, contacts, templates, CVs and profile information. Edits survive refresh in the selected browser scenario. A reset restores fixtures. Populated, empty, slow-loading and error scenarios must be selectable without touching account data. Disabling Mirage restores the existing startup path. Production excludes Mirage fixtures and Agentation.

Agentation lets a desktop reviewer select an element, write a note and export the annotation. Keep feedback local unless the owner separately configures a destination.

The populated scenario exercises all seven job stages with multiple screens of applications, long and short titles, linked and unlinked records, different work arrangements, independent contacts and different outreach histories. Templates cover multiple stages and tag combinations. CVs include both PDF and DOCX downloads. Existing reviewers receive additional examples on refresh without losing edits or resurrecting deleted original records. Use `?mirage=interview-week` for a crowded interview column and `?mirage=starting-out` for a small pipeline with empty stages. Each scenario keeps its own changes.

Use stock React Aria shadcn primitives, their supplied variants and sizes, and global semantic theme tokens. Put page actions in the top bar across all six routes. Use compact titles, narrow navigation, and small gutters. The job board fills the space below its header and scrolls within its columns. Test light and dark themes, the D shortcut outside editable fields, keyboard focus and mobile navigation.

On a populated board, stage lists hide their scrollbar tracks and thumbs. Scrolling a stage reaches its last card while the page stays in place.
