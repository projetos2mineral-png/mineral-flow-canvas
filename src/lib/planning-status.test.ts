import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { PLANNING_STATUSES, STATUSES, normalizePlanningStatus } from "./dashboard";

describe("status geral do projeto no Calendário", () => {
  it("oferece os mesmos status do Kanban", () => {
    expect([...PLANNING_STATUSES]).toEqual([...STATUSES]);
  });

  it("começa em 'a iniciar' quando não há status salvo", () => {
    expect(normalizePlanningStatus(null)).toBe("a iniciar");
    expect(normalizePlanningStatus(undefined)).toBe("a iniciar");
    expect(normalizePlanningStatus("")).toBe("a iniciar");
    expect(normalizePlanningStatus("valor desconhecido")).toBe("a iniciar");
  });

  it("mantém o status salvo, inclusive os que antes viravam 'em andamento'", () => {
    expect(normalizePlanningStatus("suspenso")).toBe("suspenso");
    expect(normalizePlanningStatus(" Aguardando Órgão ")).toBe("aguardando órgão");
    expect(normalizePlanningStatus("em andamento")).toBe("em andamento");
  });
});
