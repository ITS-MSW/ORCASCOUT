# OrcaScout v2 foundation

**For owner review.** This milestone delivers a local web shell with a usable application board and preserves the Convex application for the feature rebuild. The [backlog](../backlog.md) records the behavior each later milestone should restore.

## Problem Statement

A job seeker’s existing applications, recruiters, CVs and email templates belong to their account. Replacing the Next.js interface should preserve that work. The team also needs a shell it can review on a phone before rebuilding six screens. Neither task requires running a model or sending a résumé to a provider.

## Solution

Use one Bun workspace for the existing Convex backend and a client-rendered Vite web app with TanStack Router. Jobs hosts the first usable board. In development, open Jobs directly and use the board. Account records remain scoped to their authenticated session. Make the shell reviewable on the development machine and over the local network. Its top actions and floating navigation rail establish the shared interaction pattern. A destination is complete when its manual workflow works. Keep tracking of unfinished milestones in the backlog. Start new boards empty.

## User Stories

1. As a returning user, I want the familiar destinations to have stable URLs so that my bookmarks continue to lead to the right place.
2. As a desktop user, I want to move among Dashboard, Jobs, Email DB, CVs, Templates and Profile and recognize my current location.
3. As a phone user, I want the same destinations and available top actions within reach without controls covering the content.
4. As a keyboard user, I want named controls, visible focus and a predictable return from menus or dialogs so that I can navigate independently.
5. As a job seeker, I want to open Jobs and add an application directly, with visible labels and useful example values in the empty fields.
6. As an existing account holder, I want the rebuild to preserve my identity, application statuses, relationships and document references.
7. As a local reviewer, I want to open a nested URL directly, refresh it and use browser history on desktop and phone.
8. As a contributor, I want one install and reproducible build, with reusable controls whose source I can inspect.
9. As a job seeker, I want to open an application and move it between stages on the first board so that I can evaluate the tracking workflow.
10. As a job seeker, I want the manual tracker to work independently of any model account or API key.

## Implementation Decisions

| Contract | Foundation decision |
| --- | --- |
| Workspace | One root Bun workspace and lockfile. `backend/convex` owns the existing functions, configuration, generated API and schema. `frontend/web` owns the Vite single-page application. Upgrade the Convex package and align the client version. Compare the moved functions against the pinned baseline. Preserve module names, query/mutation/action arguments, tables, indexes, identity keys and storage references. |
| Routing | Use TanStack Router’s Vite file-route plugin, client-side mounting and a shared shell layout. Serve the app entry point on direct requests to nested web routes. Preserve the six app URLs recorded in the backlog. Public entry and sign-in boundaries must remain distinguishable from the workspace. Review-only shell content may render without credentials. Private records may render only with verified identity. Full Clerk journeys have their own milestone. |
| Navigation | Keep global actions in the top area and destinations in the floating rail. Reuse one destination list and active state across breakpoints. Short labels or accessible names identify icons. On narrow screens the rail and actions remain reachable, including with touch and after a route change. Only expose actions with a working outcome. |
| Components | Use editable components from the official shadcn/ui React Aria registry selected with `--base aria`. Use the real board implementation from Imfa-Solutions/boardui, pinned to `065ad9a2d1dad61b15fbbb29f72f7c9d8ba7caf7`. Preserve upstream provenance and applicable license alongside adapted source. Wire application cards and stage changes to it. [Official shadcn/ui Aria base](https://ui.shadcn.com/docs/changelog/2026-07-react-aria) · [Pinned BoardUI source](https://github.com/Imfa-Solutions/boardui/tree/065ad9a2d1dad61b15fbbb29f72f7c9d8ba7caf7) |
| Icons and theme | Use the requested duotone and fill icon styles for UI controls. The matching Keyline Icons React exports are `/duotone` and `/fill`. Preserve product artwork as artwork. Use purple accents on black surfaces. Define shared colors, typography, spacing, radii, shadows and interaction states in one `global.css`. Source components consume those tokens, including focus and active states. [Icon styles](https://keylineicons.com/install) |
| Runtime | Try TanStack Redact through its Vite integration with normal React imports. Adopt it only after the production build and actual shell journeys pass. If a failure is specific to Redact and the same journey passes under React, keep React and record the affected journey, versions and outcome. [Redact integration and compatibility checks](https://tanstack.com/redact/latest/docs/quick-start) |
| Local review | Provide root commands for the web dev server, type check and production build. Enable development on the intended LAN interface and report the actual private address and port. A phone must be able to refresh a nested route without addressing itself as localhost. Keep secrets server-side. Shell review requires neither a production connection nor an AI key. [Bun workspaces](https://bun.com/docs/pm/workspaces) · [TanStack Router file routes](https://tanstack.com/router/latest/docs/routing/file-based-routing) · [Vite host binding](https://vite.dev/config/server-options.html#server-host) |

## Testing Decisions

The main verification surface is the running web app. Use a source comparison for backend preservation and for the provenance of copied components. The baseline declares dev, build, start and lint scripts and contains no tracked test suite.

| Check | MS-QA acceptance |
| --- | --- |
| Cold workspace | Install from the committed root lockfile, type-check both workspaces and build the web app. Run the documented local entry point. Record the commands and exit results. |
| Backend preservation | Compare the original Convex tree to its new home. Reconcile generated or toolchain differences separately from application behavior. Confirm all ten tables, indexes, function modules and auth configuration survive and generated imports resolve. Verify the move locally and leave the existing backend deployment untouched. |
| Desktop navigation | Open a nested route directly. Visit each destination from the rail, reload, then use Back and Forward. URL, page title and active item must agree. The top actions work with both pointer and keyboard. Capture the shell at desktop width. |
| Phone and accessibility | Open the reported LAN URL from another device on the same network, visit a nested route and refresh. Verify the floating rail does not obscure the last control, that navigation fits without horizontal page overflow, and that overlays dismiss and return focus. Capture the narrow layout. Distinguish viewport emulation from a second-device connection. |
| Component and runtime check | Identify the React Aria primitive and BoardUI source used by visible controls. Load the built single-page app directly on Jobs. Open an application card, move it between two stages and verify the card and column counts agree. Exercise navigation, focus and overlay dismissal under the selected runtime. Record the data source and whether edits survive a reload. Check for browser errors. State which runtime passed. Recheck compatibility when later milestones introduce Clerk or live subscriptions. |
| Scope and data | Inspect the client journeys for AI controls, model calls or uploads to model services. A reviewer can traverse the shell with no AI credentials. Mark authenticated live behavior as unverified until it has been exercised against an authorized development environment. |

## Out of Scope

The current deliverable covers the workspace, shell, first application board and compatible Convex package upgrade. The later milestones restore full authentication, account-backed board persistence and remaining product workflows. Migrations and changes to the existing backend deployment are outside this scope. All AI capabilities in both source versions remain deferred, including actions triggered indirectly by file upload. Preserve the inherited backend source and stored fields without connecting those actions to v2.

## Further Notes

For the v2 account integration, normal development and production both open the Clerk sign-in gate for private routes. An enrolled account uses Convex for jobs, directory entries, CVs, templates and profile data. Missing configuration, a signed-out session, an insecure origin or an old Mirage query parameter must never select a browser-backed workspace. Fixture scenarios require an explicit local development opt-in.

On Vercel, accept the existing public Convex URL and Clerk publishable key under their v1 names when the corresponding Vite names are unset. Verify the two public settings reach the preview build.

The baseline is `c6b790c`. The sibling’s local v1.3 commit and uncommitted changes are historical evidence only. The [backlog](../backlog.md) distinguishes working source paths, partial flows, documentation claims and deferred work. This local spec follows [Matt Pocock’s to-spec](https://github.com/mattpocock/skills/blob/main/skills/engineering/to-spec/SKILL.md).
