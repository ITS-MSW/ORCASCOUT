# Dashboard

## Goal

Make it easy to see when jobs were added, where they stand now, and which application to open next. The existing dashboard separates four counts from a full-width activity chart, a plain list of five jobs and three ratios.

## Layout and behavior

Pair the Devl Money activity chart with the current pipeline. The chart leads with the number added in the last 60 local calendar days including today. Keep the stage filter, pointer readout and daily counts table. Filtering uses each job’s current stage. Pipeline counts cover the entire workspace and stay fixed when the chart filter changes.

Show a count and proportional bar for each of the seven stages, including zero counts. Include historical stages present in the records. Keep the existing applied-to-total, interview-to-applied and offer-to-interview ratios together under a disclosure. Label them as current-stage comparisons. An undefined comparison has no percentage.

Show up to five recent applications by creation date, newest first. Each card opens its exact job and contains the company identity, role, current stage and date added. Use the existing directory-linked company avatar with its initials fallback. Leave room for long names. Build rounded inset panels with existing theme tokens, following the supplied job-card and dashboard references. Stack activity and pipeline on small screens. Keep View job board in the top bar.

## Acceptance

- Cross-check the activity total against its 60 daily values and the pipeline total against its stage counts. Check the first included date, the preceding date, tomorrow and a daylight-saving transition. The horizontal axis, pointer readout and table share these dates. Change the filter and verify the pipeline and recent list remain workspace-wide.
- Open a recent job by keyboard and verify its selected ID. Confirm desktop and narrow phone layouts in both themes, with no horizontal overflow or clipped card controls.
- Exercise populated, empty, slow and failed Mirage routes. Reuse the scoped jobs query and existing optional logo directory. Run the repository check and production build.
