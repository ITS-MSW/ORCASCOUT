# Component sources

The shared header uses a static rendering of the [leo.here night sky](https://leo.here), built on [dithercn](https://dithercn.dev/). The mask samples the warped simplex-noise cloud field at its still time of 14, with the night glow and lower fade, 17 tone levels, and a 4×4 Bayer threshold. Stars and rain are omitted. The two ink densities use the current theme’s `--accent`. Square cells are baked into a 1536×132 alpha mask and the header crops the sky on phones.

The Jobs, Profile, Appearance and Dashboard screens use [Devl registry source](https://devl.dev/docs). Each registry statement below names the unmodified UTF-8 source file by SHA-256. The installed files under `src/components/devl` adapt these screens to OrcaScout's data and navigation.

| Registry entry | Use in OrcaScout | Upstream source SHA-256 |
| --- | --- | --- |
| [Accounts CRM](https://devl.dev/r/accounts-crm.json) | Stage icons, descriptions, animated counts and application move feedback | `c505041a2e7f6ea4c1f8006673d39345531f6890e03f23d092bf92c3fe28619a` |
| [Liquid Segments](https://devl.dev/r/liquid-segments.json) | Workspace view, filter and settings selectors. The track, segments, pill and count use the button radius scale (`rounded-xl` track, `rounded-lg` segments and pill, `rounded-md` count) instead of full pills, so tabs match the buttons. The workspace dock pill follows the same radius. | `56092dc2fa03c6307b389d0393c0e91821c7e8ec6e87570ca330cbce4cb3f30b` |
| [Launcher](https://devl.dev/r/launcher.json) | Global command shortcut, ranked application search, navigation, job creation and theme actions | `428d41f2dc3e6c49f3cb4b6168dd042b83a99a316393b8e90dd027990476c697` |
| [Kanban board](https://devl.dev/r/kanban-board.json) | Application cards and stage lanes on Jobs | `efb2622f710465dff4a5c9b51fad1e9518d9306f178138367d574f96dabba3a3` |
| [Issue tracker](https://devl.dev/r/issue-tracker.json) | A list over the same applications and job editor | `d00182a88f994e5ef84465763da552a7fb42d0ddd1e387b97481e362e59abf8e` |
| [Appearance settings](https://devl.dev/r/appearance-settings.json) | Theme previews and workspace text size | `65dd0517843d1b1470c9bffcf992d21b3c4ac02954cd7abe12dd0afa775bc5fa` |
| [Profile settings](https://devl.dev/r/profile-settings.json) | Account fields, edit indicators and timezone clock | `746dba301b900574b41e700f5b002a6d3a6e139c66fd3c5961bae5ae80d41f4c` |
| [Sign-in card](https://devl.dev/r/sign-in-card.json) | Sign-in and signup cards, password reveal, method switch and verification transitions. Clerk handles authentication and email codes. | `bb94d4678e3863658af10eaabb4f9d784d5048b9296e8a377cda901726ca6d60` |
| [Money](https://devl.dev/r/money.json) | Dashboard activity chart with application counts, dates and stage filter | `22bbbd489585a31d0f735c3c9d6fc21dd509422f20bad6739eee09656c208983` |

The previous board used the [BoardUI project-board template](https://github.com/Imfa-Solutions/boardui/tree/065ad9a2d1dad61b15fbbb29f72f7c9d8ba7caf7/components/application/project-board) under separate publishing permission for OrcaScout. [BoardUI license](https://www.boardui.com/license).

The workspace uses [Devl global stylesheet](https://github.com/sean-brydon/devl.dev/blob/4484fc08d1a461c08772b74612e1a2b5f725dcfd/src/app/globals.css), including its radius scale, chart palette and motion utilities. OrcaScout binds its local fonts, scopes the light preview swatch and overrides the `--accent` token with purple in each mode. The official [Coss agent skills](https://coss.com/ui/docs/skills), `coss` and `coss-particles`, are installed in the project's `.agents/skills` directory and pinned in `skills-lock.json`.

OrcaScout installs [Coss UI](https://coss.com/ui/docs) from its official registry at `https://coss.com/ui/r/{name}.json`. Source imports resolve to `@/components/ui` and the shadcn class merger at `@/lib/utils`. The design check verifies those resolved sources. Stock Coss input-group forwards pointer focus from an addon to its input, and its spinner announces loading on an SVG. The two file-specific lint exceptions preserve those upstream behaviors.

The workspace dock uses the [Coss Tooltip](https://coss.com/ui/r/tooltip.json). Its trigger renders the existing navigation link or launcher button, and its popup follows the dock orientation.

The directory, CV and template screens compose Coss fields, dialogs and buttons around the existing account operations. Base UI supplies keyboard selection and focus management. Sonner reports completed actions and failures. The next-themes provider retains the saved preference under `orcascout.theme`. Zustand holds the current top-bar outlet in memory; page actions unmount with their routes.

Vite uses React DOM by default. With TanStack Redact 0.3.1, opening the job dialog with the stock Select raised a DOM reconciliation error. The same dialog opens under React DOM, accepts keyboard selection and closes with Escape. The optional `build:redact` script remains available for compatibility checks. Browser history deployments need an index.html fallback for app routes.

The job details panel composes the Base UI [Drawer](https://base-ui.com/react/components/drawer) part by part, with its layout in `global.css`. The Coss Drawer registry entry could not be fetched when the panel was built; replace the composition with `@coss/drawer` once it is installed from the registry. The loading mark in `components/animations/logo-loader.tsx` traces the approved Mitos C artwork.
