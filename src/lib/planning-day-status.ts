import { STATUSES, normalizePlanningStatus, type PlanningStatus } from "@/lib/dashboard";

/**
 * Status gerais presentes em um dia do Calendário, sem repetição e na ordem do catálogo.
 * Usado na visão Ano para pintar os pontos com a mesma cor de status das outras visões.
 */
export function distinctDayStatuses(
  items: readonly { planning_status: string | null }[],
): PlanningStatus[] {
  const present = new Set<PlanningStatus>(
    items.map((item) => normalizePlanningStatus(item.planning_status)),
  );
  return (STATUSES as readonly PlanningStatus[]).filter((status) => present.has(status));
}
