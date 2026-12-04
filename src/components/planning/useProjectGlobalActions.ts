import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useCurrentDashboardUser } from "@/lib/auth";
import {
  fetchCards,
  fetchLanes,
  STATUS_LABEL,
  type CardStatus,
  type PlanningProject,
} from "@/lib/dashboard";
import {
  monthlyLaneTitleOptions,
  sendProjectToDeliveryAllBoards,
  sendProjectToMonthAllBoards,
  setProjectStatusAllBoards,
  setProjectStatusEverywhere,
  SUSPENDED_LANE_TITLE,
  summarizeProjectCards,
  type MoveAllBoardsResult,
  type ProjectCardSummary,
} from "@/lib/project-global-actions";

/** Ações do Calendário que afetam o Kanban de todos os responsáveis. */
export interface ProjectGlobalActions {
  monthTitles: string[];
  onSendToMonth: (project: PlanningProject, laneTitle: string) => void;
  onSendToDelivery: (project: PlanningProject) => void;
  onSetStatus: (project: PlanningProject, status: CardStatus) => void;
  onSuspend: (project: PlanningProject) => void;
}

function reportMove(id: string | number, result: MoveAllBoardsResult, destination: string): void {
  if (result.total === 0) {
    toast.warning("Nenhum card encontrado para este projeto.", { id });
    return;
  }
  if (result.moved > 0)
    toast.success(`${result.moved} card(s) enviados para ${destination}`, { id });
  else toast.info("Nenhum card precisou ser movido.", { id });
  if (result.missing.length) toast.warning(`Fila inexistente em: ${result.missing.join(", ")}`);
  if (result.failed.length) toast.error(`Falha ao mover em: ${result.failed.join(", ")}`);
}

export function useProjectGlobalActions(): {
  actions: ProjectGlobalActions;
  summaries: Map<number, ProjectCardSummary>;
  /** Aplica o status em todos os quadros; lança erro em caso de falha. */
  applyStatusAllBoards: (project: PlanningProject, status: CardStatus) => Promise<number>;
} {
  const qc = useQueryClient();
  const { me } = useCurrentDashboardUser();
  const updatedBy = me?.name ?? "usuário";

  const cardsQ = useQuery({
    queryKey: ["dashboard", "cards"],
    queryFn: () => fetchCards(),
    staleTime: 30_000,
  });
  const lanesQ = useQuery({
    queryKey: ["dashboard", "lanes"],
    queryFn: fetchLanes,
    staleTime: 30_000,
  });

  const summaries = useMemo(() => summarizeProjectCards(cardsQ.data ?? []), [cardsQ.data]);
  const monthTitles = useMemo(() => monthlyLaneTitleOptions(lanesQ.data ?? []), [lanesQ.data]);

  const refreshKanban = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["dashboard", "cards"] }),
      qc.invalidateQueries({ queryKey: ["dashboard", "projects"] }),
      // Suspender pode criar a fila de suspensos em algum quadro.
      qc.invalidateQueries({ queryKey: ["dashboard", "lanes"] }),
    ]);

  const applyStatusAllBoards = async (project: PlanningProject, status: CardStatus) => {
    const result = await setProjectStatusAllBoards(project.runrunit_project_id, status, updatedBy);
    await refreshKanban();
    if (result.failed.length) {
      throw new Error(`não foi possível atualizar: ${result.failed.join(", ")}`);
    }
    return result.updated;
  };

  // Ação em lote do menu ⋮: Calendário + todos os quadros do Kanban.
  const runStatus = async (project: PlanningProject, status: CardStatus) => {
    const id = toast.loading("Atualizando status no Calendário e em todos os quadros…");
    try {
      const result = await setProjectStatusEverywhere(project, status, updatedBy);
      const label = STATUS_LABEL[status];
      if (result.failed.length) {
        toast.error(
          `${label} aplicado no Calendário, mas falhou no Kanban de: ${result.failed.join(", ")}`,
          { id },
        );
      } else if (result.total === 0) {
        toast.success(`${label} aplicado no Calendário (projeto sem cards no Kanban)`, { id });
      } else {
        toast.success(`${label} aplicado no Calendário e em ${result.updated} quadro(s)`, { id });
      }
    } catch (e) {
      toast.error("Falha ao atualizar status: " + (e as Error).message, { id });
    }
    await Promise.all([refreshKanban(), qc.invalidateQueries({ queryKey: ["planning", "projects"] })]);
  };

  const runMove = async (run: () => Promise<MoveAllBoardsResult>, destination: string) => {
    const id = toast.loading("Enviando cards…");
    try {
      reportMove(id, await run(), destination);
    } catch (e) {
      toast.error("Falha ao enviar cards: " + (e as Error).message, { id });
    }
    await refreshKanban();
  };

  const actions: ProjectGlobalActions = {
    monthTitles,
    onSendToMonth: (project, laneTitle) =>
      void runMove(
        () => sendProjectToMonthAllBoards(project.runrunit_project_id, laneTitle, updatedBy),
        `"${laneTitle}"`,
      ),
    onSendToDelivery: (project) => {
      const desired = project.desired_delivery_date ?? null;
      if (!desired) {
        toast.warning("Este projeto não tem data de entrega.");
        return;
      }
      void runMove(
        () => sendProjectToDeliveryAllBoards(project.runrunit_project_id, desired, updatedBy),
        "a fila da data de entrega",
      );
    },
    onSetStatus: (project, status) => void runStatus(project, status),
    onSuspend: (project) => {
      if (
        !window.confirm(
          `Suspender "${project.project_name}" no Calendário e em todos os quadros? Os cards irão para a fila "${SUSPENDED_LANE_TITLE}".`,
        )
      )
        return;
      void runStatus(project, "suspenso");
    },
  };

  return { actions, summaries, applyStatusAllBoards };
}
