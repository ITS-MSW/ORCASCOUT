# Component sources

The board adapts [BoardUI's project-board template](https://github.com/Imfa-Solutions/boardui/tree/065ad9a2d1dad61b15fbbb29f72f7c9d8ba7caf7/components/application/project-board). OrcaScout has separate permission to publish this Pro template adaptation in this repository. BoardUI retains ownership of the upstream source. See the [BoardUI license](https://www.boardui.com/license). The original checkout stays under the ignored `inspo/boardui` directory.

- `project-board.tsx` supplies BoardColumn, SortableTicket, TicketPresence, TicketCard, collision detection, drag dimensions, sensors, auto-scroll and the portaled drop overlay. Cards use job titles, companies and locations. Dragging between stages previews the move and saves the job status on drop. Within-stage ordering follows the source records. The card editor also exposes a stage selector.
- `project-board-empty-state.tsx` supplies the layered vector artwork, timing and reduced-motion behavior.
- The template's sample tickets, people, teams, priorities, notification feed, capacity limits and project filters have no equivalents in the saved job model.

Forms use the official shadcn React Aria Nova Button, Input, Textarea, Checkbox, Dialog and Select. Select uses the registry's Popover and InputGroup. The files in `src/components/ui` retain their upstream contents. Vite and TypeScript resolve the registry's icon placeholder to Keyline duotone icons and its class merger to the app's `cn` utility. The design check verifies the installed files against their recorded checksums. Use the stock variants and sizes in product screens. [shadcn/ui registry](https://ui.shadcn.com) · [MIT license](https://github.com/shadcn-ui/ui/blob/main/LICENSE.md).

Vite uses React DOM by default. With TanStack Redact 0.3.1, opening the job dialog with the stock Select raised a DOM reconciliation error. The same dialog opens under React DOM, accepts keyboard selection and closes with Escape. The optional `build:redact` script remains available for compatibility checks. Browser history deployments need an index.html fallback for app routes.
