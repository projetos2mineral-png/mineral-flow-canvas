import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { isAssigneeHidden } from "./board-visibility";
import { normalizeAssigneeName } from "./dashboard";

describe("visibilidade compartilhada entre Kanban e Capacidade", () => {
  it("oculta Aline quando estiver desmarcada no Kanban, inclusive com variação de nome", () => {
    const hidden = new Set([normalizeAssigneeName("Aline")]);
    expect(isAssigneeHidden(" Aline ", hidden)).toBe(true);
  });
  it("mantém os responsáveis exibidos no Kanban disponíveis na Capacidade", () => {
    const hidden = new Set([normalizeAssigneeName("Aline")]);
    expect(isAssigneeHidden("Caio", hidden)).toBe(false);
    expect(isAssigneeHidden("Aline", new Set())).toBe(false);
  });
});