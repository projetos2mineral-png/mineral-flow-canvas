# Project rules

- Actions that affect a project's cards on every assignee board (status, suspend, send to a lane) live in `src/lib/project-global-actions.ts`; Kanban and Calendar both call it. Why: one rule source, no drift between screens.
- Calendar (`/planejamento`) UI pieces live in `src/components/planning/`; the route file only wires data and filters. Why: route files cannot export components and the page was growing past 1000 lines.
- Calendar "Dia" (continuous) and "Semana" views both render `WeekLanesView`; `DayFlowView` only adds scrolling and load-more, and the day list comes from `src/lib/planning-day-range.ts`. Why: one lane/card/drag implementation for both views.
