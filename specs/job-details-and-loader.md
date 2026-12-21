# Logo loader and job details panel

## Problem

Loading states show plain text such as "Loading?" at the top left of the page. Job details open in a centered modal that stacks the stage picker, a few facts and the Email DB connection with little hierarchy and no quick actions.

## Experience

### Loader

`components/animations/logo-loader.tsx` draws the Mitos mark. The two halves of the loop draw at the same time, each starting where it passes under the crossing stroke and turning around its lobe, then the two bars grow toward the crossing and the mark fades before the next cycle. Page loads center the mark in the viewport (`placement="page"`); loads inside a panel or card center it in that area (`placement="inline"`). The mark uses the `--mark` token, appears after 120 ms so quick loads do not flash, and announces its label through an `output` element. With reduced motion the finished mark shows without animation.

It replaces the account, route, Jobs list, application, resume, template, key, profile, launcher, linked record and resume preview loading states. Button spinners stay on the stock Coss button.

### Job details

Opening a card opens a side panel on wide screens and a bottom sheet on phones, both swipeable to close. The panel reads top to bottom:

- Bar: Application label, more actions (copy posting link, copy role and company, delete) and close.
- Identity: company logo or monogram, role, company and location, stage, work setup and salary badges.
- Quick actions: Move stage, Open posting, Add note, Edit.
- Summary: stage and its description, progress across Saved, Applied, Interview and Offer, when it was added and last changed.
- Details: company, website, location, work setup, salary, posting, source and added date with icon labels.
- Notes with an inline composer that appends a note.
- Linked records: the Email DB contact or company with copyable emails, and the existing link and create flow.
- Timeline: added, applied and last updated, from the stored timestamps.

Edit and delete open inside the same panel. Adding a job keeps the existing form dialog.

The jobs table records no stage history, so the timeline lists only the stored added, applied and updated times.

## Acceptance

- Open a card from the board, the list, the dashboard and the launcher, and by direct link. Move the stage, add a note, edit and save, cancel a delete, and close with Escape, the close button and a swipe. Focus returns to the card.
- Check desktop and 390 px widths in both themes, a sparse job and a job with every field.
- Load each page with the Mirage `loading` scenario and confirm the mark is centered and announced. Confirm the static mark with reduced motion.
- Run `bun run check` and `bun run build`.
