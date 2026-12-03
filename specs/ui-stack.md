# OrcaScout UI stack

Coss UI supplies the Base UI primitives and form controls. Devl supplies advanced screens, blocks, charts, numerical transitions and interactions. Install the actual registry source and record its origin. Use stock variants, sizes and motion. Adapt data, actions and copy to the application's workflows. Use the official Coss light and dark theme. The only theme override is a purple `--accent` in each mode. Keep the stock accent foreground, primary, focus rings, surfaces, borders and radii. Keep the brand logo, compact layout and shared top-bar actions.

Sonner delivers action feedback. Zustand owns shared client UI state. TanStack Query continues to own server data. Use shadcn's `cn` helper (clsx plus tailwind-merge) for conditional classes. next-themes owns light, dark and system mode. Preserve the saved theme and the D shortcut outside editable fields.

## Screens and data

| Official Devl source | OrcaScout use |
| --- | --- |
| [Kanban board](https://devl.dev/blocks/kanban-board) | Display seven job stages. Open the job details, persist stage moves, retain keyboard and pointer access, full-width cards and hidden scrollbars. |
| [Issue tracker](https://devl.dev/screens/issue-tracker) | Provide an alternate Jobs list over the same applications. Preserve selection, filters, edit access and links from other pages. |
| [Profile settings](https://devl.dev/screens/profile-settings) | Save the current role, skills, timezone and email signature. Retain account actions and the shared Save action. |
| [Appearance settings](https://devl.dev/screens/appearance-settings) | Expose appearance preferences in the app. Wire theme choice to next-themes. Each additional setting shown must affect the workspace and survive reload. |
| [Money](https://devl.dev/screens/money) | Adapt its analytics layout and chart interactions to Dashboard with application counts, dates, stage totals and rates. Keep the existing metric definitions. |

Use the [Coss UI](https://coss.com/ui/docs) and [Devl](https://devl.dev/docs) registries. Bind the screens to the existing providers. Sample banking transactions, issue tasks, identities and preview copy belong outside the product. Mirage supplies fictional test data.

## Acceptance

Dashboard lists the five most recently created applications, newest first, even when the data source returns them out of order. Selecting one opens that application. Opening a dialog from the keyboard moves focus inside it before the application background becomes hidden from assistive technology. Closing the dialog returns focus to its opener when it still exists.

Exercise every route, light/dark/system modes, keyboard shortcuts inside and outside fields, save/reload, dialog focus and success/error feedback. Move a card and reopen the same application from the list and dashboard. Check desktop and phone, full-width cards, hidden scrollbars and offscreen reachability. Retest directory, CV and template workflows with Coss controls. Record provenance, functional adaptations and verification limits. Run the repository checks and production build.
