# OrcaScout v2

## Development workflow

- Write or update the feature spec before implementation. Use Matt Pocock’s to-spec structure, the actual legacy behavior, acceptance criteria, and a user-visible verification path.
- Keep the feature inventory and its status in backlog.md. Defer every AI feature. Keep existing backend records and contracts compatible.
- Branch from v2.0 for features and fixes. Make small, focused commits and target v2.0 in pull requests. Reserve the v2.0 → main PR for the approved release.
- Use Bun workspaces, the committed lockfile and Oxlint. Run the repository checks and the production build before opening a PR.

## Ownership and UI

- Keep each file responsible for one job. Give shared domain types, query definitions, navigation and design tokens one owner. Import existing definitions before introducing new ones.
- Keep Convex functions and generated API types under backend/convex. Preserve the deployed data model and authentication contract. Keep server credentials out of the web workspace.
- Build the client under frontend/web with TanStack. Use one QueryClient and share resource options with route loaders. Check direct links and keyboard navigation.
- Follow `specs/ui-stack.md`. Install official Coss UI primitives and Devl advanced components from source. Use stock variants and sizes. Do not override appearance or interaction of installed UI primitives at call sites. Enforce the rule with shadcn lint. Keep page actions in the shared top bar. Record upstream sources and functional adaptations.
- Place project components under components/custom, animations under components/animations and reusable UI primitives under components/ui.
- Define the design system in a single global.css. Use its semantic tokens throughout components and Tailwind classes. Keep literal colors and component-level color overrides out of feature code.
- Use the Devl global theme in both modes. Override only `--accent` with purple. Keep a visible label and an example or prompt in each empty text field, text area and unselected picker.
- Keep setup instructions, demo labels, roadmap messages and explanatory filler out of the product. Network access is a dev-server flag. Present only controls, data and feedback relevant to the user's task.
- Use duotone and fill Keyline icons for custom components. Keep the original icons in installed Coss UI and Devl components. Preserve focus visibility, reduced motion, stable layout and usable narrow-screen navigation.
- Check Emil’s fix-layout-shift and emil-design-eng guidance and Jakub’s make-interfaces-feel-better guidance when changing the interface.

## Framework guidance

- For TanStack routing, read the installed React Router skill at frontend/web/node_modules/@tanstack/react-router/skills/react-router/SKILL.md. The router-query composition skill ships in the same package.
- For backend work, use the official get-convex/agent-skills guidance and read the existing schema before changing any functions.
