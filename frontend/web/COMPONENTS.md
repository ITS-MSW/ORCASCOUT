# Component sources

The board adapts [BoardUI's project-board template](https://github.com/Imfa-Solutions/boardui/tree/065ad9a2d1dad61b15fbbb29f72f7c9d8ba7caf7/components/application/project-board). OrcaScout has separate permission to publish this Pro template adaptation in this repository. BoardUI retains ownership of the upstream source. See the [BoardUI license](https://www.boardui.com/license). The original checkout stays under the ignored `inspo/boardui` directory.

- `project-board.tsx` supplies BoardColumn, SortableTicket, TicketPresence, TicketCard, collision detection, drag dimensions, sensors, auto-scroll and the portaled drop overlay. Cards use job titles, companies and locations. Dragging between stages previews the move and saves the job status on drop. Within-stage ordering follows the source records. The card editor also exposes a stage selector.
- `project-board-empty-state.tsx` supplies the layered vector artwork, timing and reduced-motion behavior. Empty column labels distinguish the public preview from an actual empty board.
- The template's sample tickets, people, teams, priorities, notification feed, capacity limits and project filters have no equivalents in the saved job model.

The editable [button](https://ui.shadcn.com/r/styles/aria-nova/button.json), [input](https://ui.shadcn.com/r/styles/aria-nova/input.json) and [dialog](https://ui.shadcn.com/r/styles/aria-nova/dialog.json) are from the official shadcn/ui React Aria Nova registry. They retain React Aria press, field, modal, heading and dismissal primitives. The local class merger, semantic palette, reduced-motion styling and Keyline close icon adapt registry placeholders to this app. See [shadcn/ui's MIT license](https://github.com/shadcn-ui/ui/blob/main/LICENSE.md). When adding registry items, replace any generated icon placeholder with the corresponding Keyline duotone or fill export.

The Vite production build uses Redact. The `react-dom` build mode selects React DOM with the same routes and components. Browser history deployments need an index.html fallback for app routes.
