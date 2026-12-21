# OrcaScout UI stack

Coss UI supplies the Base UI primitives and form controls. Devl supplies advanced screens, blocks, charts, numerical transitions and interactions. Install the actual registry source and record its origin. Use stock variants, sizes and motion. Adapt data, actions and copy to the application's workflows. Use the [Devl global stylesheet](https://github.com/sean-brydon/devl.dev/blob/4484fc08d1a461c08772b74612e1a2b5f725dcfd/src/app/globals.css) for both modes. The only theme override is a purple `--accent` in each mode. Keep the stock accent foreground, primary, focus rings, surfaces, borders and radii. Keep the brand logo, compact layout and shared top-bar actions.

Sonner delivers action feedback. Zustand owns shared client UI state. TanStack Query continues to own server data. Use shadcn's `cn` helper (clsx plus tailwind-merge) for conditional classes. next-themes owns light, dark and system mode. Preserve the saved theme and the D shortcut outside editable fields.

## Screens and data

| Official Devl source | OrcaScout use |
| --- | --- |
| [Kanban board](https://devl.dev/blocks/kanban-board) | Display seven job stages. Open the job details, persist stage moves, retain keyboard and pointer access, full-width cards and hidden scrollbars. |
| [Issue tracker](https://devl.dev/screens/issue-tracker) | Provide an alternate Jobs list over the same applications. Preserve selection, filters, edit access and links from other pages. |
| [Accounts CRM](https://devl.dev/r/accounts-crm.json) | Identify Jobs stages by icon, label and description. Roll the application count on a stage move and highlight the updated application. An offer gets a distinct success cue. Respect reduced motion. |
| [Liquid Segments](https://devl.dev/r/liquid-segments.json) | Switch Jobs views, stage filters, directory entry types and settings pages by pointer or keyboard. Keep Jobs view persistence, directory counts, settings URLs and browser history. |
| [Profile settings](https://devl.dev/screens/profile-settings) | Save the current role, skills, timezone and email signature. Retain account actions and the shared Save action. |
| [Appearance settings](https://devl.dev/screens/appearance-settings) | Expose appearance preferences in the app. Wire theme choice to next-themes. Each additional setting shown must affect the workspace and survive reload. |
| [Money](https://devl.dev/screens/money) | Adapt its analytics layout and chart interactions to Dashboard with application counts, dates, stage totals and rates. Keep the existing metric definitions. |

Use the [Coss UI](https://coss.com/ui/docs) and [Devl](https://devl.dev/docs) registries. Bind the screens to the existing providers. Sample banking transactions, issue tasks, identities and preview copy belong outside the product. Mirage supplies fictional test data.

## Acceptance

Dashboard lists the five most recently created applications, newest first, even when the data source returns them out of order. Selecting one opens that application. Opening a dialog from the keyboard moves focus inside it before the application background becomes hidden from assistive technology. Closing the dialog returns focus to its opener when it still exists.

Exercise every route, light/dark/system modes, keyboard shortcuts inside and outside fields, save/reload, dialog focus and success/error feedback. Move a card and reopen the same application from the list and dashboard. Check desktop and phone, full-width cards, hidden scrollbars and offscreen reachability. Retest directory, CV and template workflows with Coss controls. Record provenance, functional adaptations and verification limits. Run the repository checks and production build.

## Board, workspace navigation and commands

Place a shallow, irregular bank of pixel clouds at the top of each workspace page. Use the theme accent for the solid crests. Break the lower edges into bands of progressively sparser square pixels, leaving open space between the crests. Keep the artwork behind the header, in document flow as it scrolls away, and transparent to pointer input.

- Use Devl Accounts CRM status treatments and motion for the seven application stages. Give each column a meaningful label and description. Keep drag, keyboard movement, reduced motion and access to every card.
- Install Devl Liquid Segments for tab-style choices. Tab selection must keep route history, filters, accessible names and keyboard navigation working. Tabs and the dock pill use the button radius, not full pills, so they match the buttons beside them.
- Mark the current workspace link with a solid, contrasting pill that slides between dock icons using the Liquid Segments spring. Follow the URL on direct entry, keyboard navigation and browser history. Respect reduced motion and both dock orientations. On pages outside the dock, leave the destination links unselected.
- Open Profile from the trailing account control beside the theme switch on desktop and phone. Mark the account control active on Profile and Appearance. In Profile, keep the local clock and time readable beside the time-zone picker and stack the controls when space is limited.
- Center the Devl Launcher in the viewport on desktop and phones. Provide a search button in the navigation rail. Cmd+K on macOS and Ctrl+K on other platforms must open it from anywhere in the workspace. Keep ranked search, grouped commands, recent commands, nested pages, keyboard selection, empty results, completion feedback and reduced motion. Bind actions to workspace routes, job creation and selection, and theme preferences. Never expose records from another account.
- Enforce stock UI composition at application call sites with the official shadcn Oxlint plugin and its no-restyle rule. Use supported props and variants for controls, including dialogs. Put application layout on surrounding elements. Verify a restyling violation fails lint as well as checking clean application code.
