/** Reserved position outside the ordinary (nonnegative) card ordering. */
export const WAITING_POSITION = -1;

export interface PlanningAllocation {
  planning_date: string | null;
  desired_delivery_date?: string | null;
  position: number | null;
}

export function effectivePlanningDate(project: PlanningAllocation): string | null {
  if (project.position === WAITING_POSITION) return null;
  return project.planning_date ?? project.desired_delivery_date ?? null;
}

export function planningAllocationPatch(dateISO: string | null, waiting = false) {
  return { planning_date: dateISO, position: waiting ? WAITING_POSITION : 0 };
}

/** Only explicit day targets and the waiting shelf can receive a project. */
export function planningDropTarget(id: string): string | null | undefined {
  if (id === "d:none") return null;
  const date = id.startsWith("d:") ? id.slice(2) : "";
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined;
}