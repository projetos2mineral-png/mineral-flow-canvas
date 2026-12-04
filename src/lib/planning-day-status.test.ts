import { describe, expect, it } from "vitest";
import { distinctDayStatuses } from "@/lib/planning-day-status";

describe("distinctDayStatuses", () => {
  it("retorna cada status uma vez, na ordem do catálogo", () => {
    expect(
      distinctDayStatuses([
        { planning_status: "concluído" },
        { planning_status: "em andamento" },
        { planning_status: "concluído" },
      ]),
    ).toEqual(["em andamento", "concluído"]);
  });

  it("trata projeto sem status salvo como A Iniciar", () => {
    expect(distinctDayStatuses([{ planning_status: null }])).toEqual(["a iniciar"]);
  });

  it("não devolve nada para um dia vazio", () => {
    expect(distinctDayStatuses([])).toEqual([]);
  });
});
