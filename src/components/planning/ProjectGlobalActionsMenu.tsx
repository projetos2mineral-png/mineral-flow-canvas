import { ArrowRightLeft, CalendarCheck, CircleDot, MoreVertical, PauseCircle } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { STATUSES, STATUS_DOT_CLASS, STATUS_LABEL, type PlanningProject } from "@/lib/dashboard";
import { cn } from "@/lib/utils";
import type { ProjectGlobalActions } from "./useProjectGlobalActions";

export interface ProjectGlobalActionsMenuProps {
  project: PlanningProject;
  actions: ProjectGlobalActions;
  className?: string;
}

/** Menu ⋮ do card do Calendário: ações em lote (status vale para o Calendário e todos os quadros). */
export function ProjectGlobalActionsMenu({
  project,
  actions,
  className,
}: ProjectGlobalActionsMenuProps) {
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Ações em todos os quadros: ${project.project_name}`}
          onPointerDown={stop}
          onKeyDown={stop}
          className={cn(
            "rounded-md p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
            className,
          )}
        >
          <MoreVertical className="h-3.5 w-3.5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onPointerDown={stop}>
        <DropdownMenuLabel className="text-[11px] font-medium text-muted-foreground">
          Todos os quadros do Kanban
        </DropdownMenuLabel>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <ArrowRightLeft className="mr-2 h-4 w-4" /> Enviar todos para fila
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="max-h-80 overflow-y-auto">
            {actions.monthTitles.length === 0 && (
              <DropdownMenuItem disabled>Nenhuma fila mensal</DropdownMenuItem>
            )}
            {actions.monthTitles.map((title) => (
              <DropdownMenuItem key={title} onSelect={() => actions.onSendToMonth(project, title)}>
                {title}
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuItem onSelect={() => actions.onSendToDelivery(project)}>
          <CalendarCheck className="mr-2 h-4 w-4" /> Enviar todos para data de entrega
        </DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <CircleDot className="mr-2 h-4 w-4" /> Alterar status de todos
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="max-h-80 overflow-y-auto">
            {STATUSES.filter((s) => s !== "suspenso").map((s) => (
              <DropdownMenuItem key={s} onSelect={() => actions.onSetStatus(project, s)}>
                <span className={cn("mr-2 h-1.5 w-1.5 rounded-full", STATUS_DOT_CLASS[s])} />
                {STATUS_LABEL[s]}
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="text-destructive focus:text-destructive"
          onSelect={() => actions.onSuspend(project)}
        >
          <PauseCircle className="mr-2 h-4 w-4" /> Suspender projeto
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
