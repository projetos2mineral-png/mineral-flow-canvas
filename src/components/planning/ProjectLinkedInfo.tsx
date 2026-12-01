import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  collectRunrunitTaskAssignees,
  fetchRunrunitTasksByProject,
  runrunitTaskStatusLabel,
  runrunitTaskStatusTone,
  type RunrunitTaskStatusTone,
} from "@/lib/runrunit-tasks";
import { cn } from "@/lib/utils";

export interface ProjectLinkedInfoProps {
  projectId: number;
  /** Responsáveis que têm card deste projeto no Kanban. */
  boardAssignees: readonly string[];
}

const TONE_CLASS: Record<RunrunitTaskStatusTone, string> = {
  done: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
  active: "bg-sky-100 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300",
  neutral: "bg-muted text-muted-foreground",
};

const nameKey = (name: string) => name.trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");

/** Une os responsáveis do Kanban com os das tarefas, sem repetir nomes. */
export function mergeLinkedPeople(
  boardAssignees: readonly string[],
  taskAssignees: readonly string[],
): string[] {
  const byKey = new Map<string, string>();
  for (const name of [...boardAssignees, ...taskAssignees]) {
    const key = nameKey(name);
    if (key && !byKey.has(key)) byKey.set(key, name.trim());
  }
  return [...byKey.values()].sort((a, b) => a.localeCompare(b, "pt-BR", { sensitivity: "base" }));
}

/** Pessoas vinculadas e tarefas do projeto (somente leitura, dados já sincronizados). */
export function ProjectLinkedInfo({ projectId, boardAssignees }: ProjectLinkedInfoProps) {
  const tasksQ = useQuery({
    queryKey: ["runrunit_tasks", "project", projectId],
    queryFn: () => fetchRunrunitTasksByProject(projectId),
    staleTime: 60_000,
  });
  const tasks = useMemo(() => tasksQ.data ?? [], [tasksQ.data]);
  const people = useMemo(
    () =>
      mergeLinkedPeople(
        boardAssignees,
        collectRunrunitTaskAssignees(tasks).map((a) => a.name),
      ),
    [boardAssignees, tasks],
  );

  return (
    <div className="space-y-3">
      <section aria-label="Pessoas vinculadas">
        <h3 className="text-xs font-medium text-muted-foreground">
          Pessoas vinculadas{people.length > 0 ? ` (${people.length})` : ""}
        </h3>
        {people.length === 0 ? (
          <p className="mt-1 text-xs text-muted-foreground">
            {tasksQ.isLoading ? "Carregando…" : "Nenhuma pessoa vinculada."}
          </p>
        ) : (
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {people.map((name) => (
              <li
                key={name}
                className="rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[11px] text-foreground/90"
              >
                {name}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Tarefas">
        <h3 className="text-xs font-medium text-muted-foreground">
          Tarefas{tasks.length > 0 ? ` (${tasks.length})` : ""}
        </h3>
        {tasksQ.isLoading ? (
          <p className="mt-1 text-xs text-muted-foreground">Carregando tarefas…</p>
        ) : tasksQ.isError ? (
          <p className="mt-1 text-xs text-destructive">Não foi possível carregar as tarefas.</p>
        ) : tasks.length === 0 ? (
          <p className="mt-1 text-xs text-muted-foreground">Nenhuma tarefa vinculada.</p>
        ) : (
          <div className="mt-1.5 max-h-44 overflow-y-auto rounded-lg border border-border/60 bg-muted/10 p-2 [scrollbar-width:thin]">
            <ul className="grid grid-cols-1 gap-x-4 gap-y-1.5 sm:grid-cols-2">
              {tasks.map((task) => (
                <li
                  key={task.id}
                  className="flex min-w-0 items-start justify-between gap-2 text-[11px] leading-snug"
                >
                  <span className="min-w-0 flex-1 break-words text-foreground/80" title={task.title}>
                    {task.title}
                    {task.responsible_name ? (
                      <span className="block text-[10px] text-muted-foreground">
                        {task.responsible_name}
                      </span>
                    ) : null}
                  </span>
                  <span
                    className={cn(
                      "shrink-0 whitespace-nowrap rounded-sm px-1.5 py-0.5 text-[10px] font-medium",
                      TONE_CLASS[runrunitTaskStatusTone(task)],
                    )}
                  >
                    {runrunitTaskStatusLabel(task)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
