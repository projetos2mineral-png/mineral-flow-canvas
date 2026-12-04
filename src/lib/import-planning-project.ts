import type { QueryClient } from "@tanstack/react-query";
import { runSingleSync } from "@/lib/batch-update-store";
import { setProjectTracking } from "@/lib/projects";
import { fetchPlanningProjects, type PlanningProject } from "@/lib/dashboard";

/** Importação explícita ativa a exibição; refresh comum não muda a seleção. */
export async function importPlanningProject(
  input: string,
  queryClient: QueryClient,
): Promise<PlanningProject | null> {
  const id = Number(input.trim());
  if (!/^\d+$/.test(input.trim()) || !Number.isSafeInteger(id) || id <= 0) {
    throw new Error("Informe um ID numérico válido do projeto no Runrun.it");
  }
  const result = await runSingleSync(id, queryClient);
  if (!result) return null; // A rotina existente já informa conflito de sincronização.
  if (!result.ok) throw new Error(result.error ?? "Falha na importação");
  await setProjectTracking(id, true);
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ["runrunit_projects"] }),
    queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
    queryClient.invalidateQueries({ queryKey: ["planning", "projects"] }),
  ]);
  // Readback: só confirmar exibição quando o projeto estiver na consulta real.
  const projects = await queryClient.fetchQuery({
    queryKey: ["planning", "projects"],
    queryFn: fetchPlanningProjects,
    staleTime: 0,
  });
  const project = projects.find((p) => p.runrunit_project_id === id);
  if (!project) {
    throw new Error("Projeto importado, mas não aparece no Calendário. Verifique se está aberto e possui data desejada.");
  }
  return project;
}