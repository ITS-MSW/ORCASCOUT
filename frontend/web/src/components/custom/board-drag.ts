import {
  closestCorners,
  closestCenter,
  pointerWithin,
  defaultDropAnimationSideEffects,
  type CollisionDetection,
} from "@dnd-kit/core";
export const DROP_TRANSITION = {
  duration: 320,
  easing: "cubic-bezier(0.22, 1, 0.36, 1)",
};
export const DROP_SIDE_EFFECTS = defaultDropAnimationSideEffects({
  styles: { active: { opacity: "0" } },
});

// Pick the column under the pointer first. Comparing every card's corners
// across columns makes short lists steal the drop from a neighbouring list.
export const boardCollisionDetection: CollisionDetection = (args) => {
  if (!args.pointerCoordinates) return closestCorners(args);
  const columnHit = pointerWithin({
    ...args,
    droppableContainers: args.droppableContainers.filter(
      (item) => item.data.current?.type === "column",
    ),
  })[0];
  if (!columnHit) return [];
  const tickets = args.droppableContainers.filter(
    (item) =>
      item.data.current?.type === "ticket" &&
      item.data.current.columnId === columnHit.id,
  );
  if (!tickets.length) return [columnHit];
  return closestCenter({ ...args, droppableContainers: tickets });
};
