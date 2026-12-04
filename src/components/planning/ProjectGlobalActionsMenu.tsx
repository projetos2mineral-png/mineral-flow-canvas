import { useState } from "react";
import { ptBR } from "date-fns/locale";
import {
  ArrowRightLeft,
  CalendarCheck,
  CalendarDays,
  CircleDot,
  MoreVertical,
  PauseCircle,
  Clock,
} from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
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
import {
  planningEffectiveDate,
  STATUSES,
  STATUS_DOT_CLASS,
  STATUS_LABEL,
  type PlanningProject,
} from "@/lib/dashboard";
import { WAITING_POSITION } from "@/lib/planning-allocation";
import { toLocalISODate } from "@/lib/planning-day-range";
import { cn } from "@/lib/utils";
import type { ProjectGlobalActions } from "./useProjectGlobalActions";

export interface ProjectGlobalActionsMenuProps {
  project: PlanningProject;
  actions: ProjectGlobalActions;
  /** Muda a data do projeto no Calendário; `null` volta a seguir a data do Runrun.it. */
  onSendToDate?: (project: PlanningProject, dateISO: string | null) => void;
  onSendToWaiting?: (project: PlanningProject) => void;
  className?: string;
}

function parseLocalDate(value: string | null): Date | undefined {
  if (!value) return undefined;
  const [y, m, d] = value.slice(0, 10).split("-").map(Number);
  return y && m && d ? new Date(y, m - 1, d) : undefined;
}

/** Menu ⋮ do card do Calendário: enviar para data e ações em lote (status vale para o Calendário e todos os quadros). */
export function ProjectGlobalActionsMenu({
  project,
  actions,
  onSendToDate,
  onSendToWaiting,
  className,
}: ProjectGlobalActionsMenuProps) {
  const [open, setOpen] = useState(false);
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  const currentDate = parseLocalDate(planningEffectiveDate(project));
  const sendToDate = (dateISO: string | null) => {
    setOpen(false);
    onSendToDate?.(project, dateISO);
  };
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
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
        {onSendToDate && (
          <>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <CalendarDays className="mr-2 h-4 w-4" /> Enviar para data…
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="p-0">
                {/* Setas e digitação ficam com o calendário, não com o menu. */}
                <div onKeyDown={stop}>
                  <Calendar
                    mode="single"
                    locale={ptBR}
                    selected={currentDate}
                    {...(currentDate ? { defaultMonth: currentDate } : {})}
                    onSelect={(date) => {
                      if (date) sendToDate(toLocalISODate(date));
                    }}
                    className="pointer-events-auto p-3"
                  />
                  {(project.planning_date || project.position === WAITING_POSITION) && (
                    <button
                      type="button"
                      onClick={() => sendToDate(null)}
                      className="w-full border-t border-border px-3 py-2 text-left text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:outline-hidden"
                    >
                      Usar data do Runrun.it
                    </button>
                  )}
                </div>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSeparator />
          </>
        )}
        {onSendToWaiting && (
          <DropdownMenuItem onSelect={() => onSendToWaiting(project)}>
            <Clock className="mr-2 h-4 w-4" /> Mover para Aguardando
          </DropdownMenuItem>
        )}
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
