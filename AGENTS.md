# Project rules

- Capacity initial periods use the browser-safe `capacity-period.ts` formatter and are included in the period options even without data. Why: entering the page always selects a valid current-month option without changing calculations.

- Calendar and project-selection imports reuse the existing single-project synchronization and tracking functions through `import-planning-project.ts`, and confirm visibility by reading the planning query before reporting success. Why: both entry points enable display consistently without changing refresh or allocation rules.

- Actions that affect a project's cards on every assignee board (status, suspend, send to a lane) live in `src/lib/project-global-actions.ts`; Kanban and Calendar both call it. Why: one rule source, no drift between screens.
- Calendar (`/planejamento`) UI pieces live in `src/components/planning/`; the route file only wires data and filters. Why: route files cannot export components and the page was growing past 1000 lines.
- Calendar "Dia" (continuous) and "Semana" views both render `WeekLanesView`; `DayFlowView` only adds scrolling and load-more, and the day list comes from `src/lib/planning-day-range.ts`. Why: one lane/card/drag implementation for both views.
- Calendar project status (`planning_status`) reuses the Kanban catalog (`STATUSES`, `STATUS_LABEL`, `STATUS_CARD_CLASS`, `STATUS_DOT_CLASS`) in `src/lib/dashboard.ts`; no separate planning label/color maps. Why: one status list and palette for both screens.
- The status picker shown on cards is `StatusSelect` in `src/components/dashboard/CardStatusSelect.tsx`; Kanban (`CardStatusSelect`) and Calendar cards both render it. Why: one control and one status list on every card.
- The Calendar batch status action goes through `setProjectStatusEverywhere` (planning status + all boards); changing the status on the Calendar card writes only `planning_status`. Why: batch keeps both in sync, the card stays independent.
