import { describe, it, expect, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import {
  findSuspendedLane,
  monthlyLaneTitleOptions,
  setProjectStatusEverywhere,
  statusPatchForBoard,
  summarizeProjectCards,
} from "./project-global-actions";
import type { ProjectCardRow } from "./dashboard";

function card(patch: Partial<ProjectCardRow>): ProjectCardRow {
  return {
    id: "c",
    runrunit_project_id: 1,
    assignee_name: "Laura",
    lane_id: null,
    status: "a iniciar",
    position: 0,
    internal_note: null,
    review_status: null,
    review_requested_by: null,
    review_requested_to: null,
    correction_note: null,
    manually_positioned: false,
    is_tec: false,
    is_geo: false,
    ...patch,
  };
}

describe("statusPatchForBoard", () => {
  it("suspenso leva o card para o topo da fila SUSPENSO/AG. INFORMAÇÃO do quadro", () => {
    expect(statusPatchForBoard("suspenso", "susp")).toEqual({
      status: "suspenso",
      lane_id: "susp",
      position: -1,
      manually_positioned: true,
    });
  });

  it("concluído vai para a fila Concluídos quando ela existe no quadro", () => {
    expect(statusPatchForBoard("concluído", "done")).toEqual({
      status: "concluído",
      lane_id: "done",
    });
  });

  it("concluído sem fila Concluídos e demais status preservam a fila", () => {
    expect(statusPatchForBoard("concluído", null)).toEqual({ status: "concluído" });
    expect(statusPatchForBoard("em andamento", "done")).toEqual({ status: "em andamento" });
  });
});

describe("findSuspendedLane", () => {
  const lanes = [
    { id: "nov", assignee_name: "Laura", title: "Novembro/2026", position: 0 },
    { id: "susp-laura", assignee_name: "Laura", title: "Suspenso / Ag. Informacao", position: 1 },
    { id: "susp-caio", assignee_name: "Caio", title: "SUSPENSO/AG. INFORMAÇÃO", position: 0 },
  ];

  it("acha a fila de suspensos do próprio quadro, ignorando caixa, acento e espaços", () => {
    expect(findSuspendedLane(lanes, "Laura")?.id).toBe("susp-laura");
    expect(findSuspendedLane(lanes, "Caio")?.id).toBe("susp-caio");
  });

  it("não usa a fila de suspensos de outro responsável", () => {
    expect(findSuspendedLane(lanes, "João")).toBeNull();
  });
});

describe("summarizeProjectCards", () => {
  it("soma horas dos responsáveis, une classificações e detecta status divergente", () => {
    const summary = summarizeProjectCards([
      card({
        assignee_name: "Laura",
        total_estimated_hours: 2,
        is_tec: true,
        status: "em andamento",
      }),
      card({
        assignee_name: "Caio",
        total_estimated_hours: 1.5,
        is_campo: true,
        status: "a iniciar",
      }),
      card({ runrunit_project_id: 2, assignee_name: "Caio", status: "suspenso" }),
    ]);
    expect(summary.get(1)).toEqual({
      assignees: ["Laura", "Caio"],
      hours: 3.5,
      status: "misto",
      is_tec: true,
      is_geo: false,
      is_rev: false,
      is_campo: true,
    });
    expect(summary.get(2)?.status).toBe("suspenso");
    expect(summary.get(2)?.hours).toBeNull();
  });
});

describe("monthlyLaneTitleOptions", () => {
  it("lista só filas mensais, sem repetir, em ordem cronológica", () => {
    expect(
      monthlyLaneTitleOptions([
        { title: "Dezembro/2026" },
        { title: "Concluídos" },
        { title: "Novembro/2026" },
        { title: "dezembro/2026" },
        { title: "Janeiro/2027" },
      ]),
    ).toEqual(["Novembro/2026", "Dezembro/2026", "Janeiro/2027"]);
  });
});

describe("setProjectStatusEverywhere", () => {
  it("atualiza o status do Calendário junto com todos os quadros do Kanban", async () => {
    const savePlanning = vi.fn().mockResolvedValue({ id: "pl-1" });
    const setBoards = vi.fn().mockResolvedValue({ total: 3, updated: 3, failed: [] });

    const result = await setProjectStatusEverywhere(
      { runrunit_project_id: 42, planning_id: "pl-1" },
      "aguardando órgão",
      "Lucas",
      { savePlanning, setBoards },
    );

    expect(savePlanning).toHaveBeenCalledWith({
      planning_id: "pl-1",
      runrunit_project_id: 42,
      planning_status: "aguardando órgão",
    });
    expect(setBoards).toHaveBeenCalledWith(42, "aguardando órgão", "Lucas");
    expect(result.updated).toBe(3);
  });
});
