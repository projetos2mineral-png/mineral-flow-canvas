import { describe, it, expect } from "vitest";
import { planningEffectiveDate } from "./dashboard";
import { WAITING_POSITION } from "./planning-allocation";
import { buildCalendarExportRows } from "./export-projects";

describe("buildCalendarExportRows", () => {
  it("exporta os títulos e separa data original da data efetiva no Calendário", () => {
    const rows = buildCalendarExportRows([
      {
        project_name: "Projeto A",
        client_name: "Cliente A",
        project_group_name: "Grupo",
        desired_delivery_date: "2026-12-06",
        planning_date: null,
        position: 0,
      },
      {
        project_name: "Projeto B",
        client_name: null,
        project_group_name: null,
        desired_delivery_date: "2026-12-08",
        planning_date: null,
        position: 0,
      },
      {
        project_name: "Projeto C",
        client_name: null,
        project_group_name: null,
        desired_delivery_date: "2026-10-02",
        planning_date: "2026-12-10",
        position: 0,
      },
    ]);

    expect(rows[0]).toEqual([
      "Nome do projeto/card",
      "Cliente",
      "Grupo",
      "Data Runrun.it",
      "Data no calendário",
      "Status geral",
      "Detalhes internos do planejamento",
    ]);
    expect(rows[1].slice(3, 5)).toEqual(["06/12/2026", "06/12/2026"]);
    expect(rows[2].slice(3, 5)).toEqual(["08/12/2026", "08/12/2026"]);
    expect(rows[3].slice(3, 5)).toEqual(["02/10/2026", "10/12/2026"]);
  });

  it("deixa a data no calendário vazia para cards em Aguardando", () => {
    const rows = buildCalendarExportRows([
      {
        project_name: "Aguardando",
        client_name: null,
        project_group_name: null,
        desired_delivery_date: "2026-12-12",
        planning_date: null,
        position: WAITING_POSITION,
      },
    ]);

    const expectedDate = planningEffectiveDate({
      planning_date: null,
      desired_delivery_date: "2026-12-12",
      position: WAITING_POSITION,
    } as Parameters<typeof planningEffectiveDate>[0]);

    expect(expectedDate).toBeNull();
    expect(rows[1].slice(3, 5)).toEqual(["12/12/2026", ""]);
  });
});
