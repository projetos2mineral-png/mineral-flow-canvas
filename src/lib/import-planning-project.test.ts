import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";

const mocks = vi.hoisted(() => ({
  runSingleSync: vi.fn(),
  setProjectTracking: vi.fn(),
  fetchPlanningProjects: vi.fn(),
}));

vi.mock("@/lib/batch-update-store", () => ({ runSingleSync: mocks.runSingleSync }));
vi.mock("@/lib/projects", () => ({ setProjectTracking: mocks.setProjectTracking }));
vi.mock("@/lib/dashboard", () => ({ fetchPlanningProjects: mocks.fetchPlanningProjects }));

import { importPlanningProject } from "./import-planning-project";

describe("importar projeto pelo Calendário e Selecionar Projetos", () => {
  beforeEach(() => vi.clearAllMocks());

  it("ativa a exibição na Central depois de importar", async () => {
    mocks.runSingleSync.mockResolvedValue({ ok: true, error: null });
    mocks.fetchPlanningProjects.mockResolvedValue([{ runrunit_project_id: 123456 }]);

    const project = await importPlanningProject("123456", new QueryClient());

    expect(mocks.setProjectTracking).toHaveBeenCalledWith(123456, true);
    expect(project?.runrunit_project_id).toBe(123456);
  });

  it("não ativa a exibição quando a importação falha", async () => {
    mocks.runSingleSync.mockResolvedValue({ ok: false, error: "Projeto não encontrado" });

    await expect(importPlanningProject("123456", new QueryClient())).rejects.toThrow("Projeto não encontrado");
    expect(mocks.setProjectTracking).not.toHaveBeenCalled();
  });

  it("atualiza as consultas das duas telas e confirma a visibilidade", async () => {
    mocks.runSingleSync.mockResolvedValue({ ok: true, error: null });
    mocks.fetchPlanningProjects.mockResolvedValue([{ runrunit_project_id: 123456 }]);
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");

    await importPlanningProject("123456", queryClient);

    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["runrunit_projects"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["dashboard"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["planning", "projects"] });
    expect(queryClient.getQueryData(["planning", "projects"])).toEqual([
      { runrunit_project_id: 123456 },
    ]);
  });
});