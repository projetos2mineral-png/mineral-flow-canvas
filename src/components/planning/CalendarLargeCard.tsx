import type { ReactNode } from "react";
import { Building2, CalendarDays, Clock, FileText, Users } from "lucide-react";
import {
  STATUS_CARD_CLASS,
  STATUS_DOT_CLASS,
  STATUS_LABEL,
  normalizePlanningStatus,
  type PlanningProject,
  type PlanningStatus,
} from "@/lib/dashboard";
import { StatusSelect } from "@/components/dashboard/CardStatusSelect";
import { formatHoursCompact } from "@/lib/kanban-capacity";
import type { ProjectCardSummary } from "@/lib/project-global-actions";
import { cn } from "@/lib/utils";

export interface CalendarLargeCardProps {
  project: PlanningProject;
  summary?: ProjectCardSummary | undefined;
  onOpen: (project: PlanningProject) => void;
  dragging?: boolean;
  /** Menu de ações (⋮), posicionado no canto superior direito. */
  menu?: ReactNode;
  /** Troca só o status geral do Calendário; sem ele o status aparece como texto. */
  onStatusChange?: (project: PlanningProject, status: PlanningStatus) => void;
}

function formatBrDate(value: string): string {
  const iso = value.length <= 10 ? `${value}T00:00:00Z` : value;
  return new Date(iso).toLocaleDateString("pt-BR", { timeZone: "UTC" });
}

/** Card do Calendário no formato do Kanban: mesma altura, título em 3 linhas, metadados e status. */
export function CalendarLargeCard({
  project,
  summary,
  onOpen,
  dragging,
  menu,
  onStatusChange,
}: CalendarLargeCardProps) {
  const planningStatus = normalizePlanningStatus(project.planning_status);
  const hasDetail = !!project.detail?.trim();
  const assigneeCount = summary?.assignees.length ?? 0;
  return (
    <article
      className={cn(
        "relative flex h-[176px] w-[220px] shrink-0 flex-col justify-between overflow-hidden rounded-[8px] border p-2.5 shadow-sm",
        STATUS_CARD_CLASS[planningStatus],
        dragging && "shadow-lg",
      )}
    >
      {menu && <div className="absolute right-1.5 top-1.5">{menu}</div>}
      <div className="flex min-h-0 flex-1 flex-col gap-1.5">
        <button
          type="button"
          onClick={() => onOpen(project)}
          title={project.project_name}
          className={cn(
            "h-[3.9em] w-full shrink-0 text-left text-[13px] font-semibold leading-[1.3] tracking-[-0.015em] text-foreground line-clamp-3 break-words [overflow-wrap:anywhere] hover:text-primary transition-colors",
            menu && "pr-5",
          )}
        >
          {project.project_name}
        </button>
        <div className="space-y-1 text-[11px] leading-4 text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <Building2 className="h-3 w-3 shrink-0 opacity-60" />
            <span className="truncate">{project.client_name ?? "Sem cliente"}</span>
          </div>
          {project.desired_delivery_date && (
            <div className="flex items-center gap-1.5">
              <CalendarDays className="h-3 w-3 shrink-0 opacity-60" />
              <span className="font-mono tabular-nums tracking-tight">
                {formatBrDate(project.desired_delivery_date)}
              </span>
              {hasDetail && (
                <FileText aria-label="Tem detalhes" className="ml-auto h-3 w-3 shrink-0" />
              )}
            </div>
          )}
        </div>
        <div className="flex items-center gap-3 text-[11px] leading-4 text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3 w-3 shrink-0 opacity-60" />
            <span className="tabular-nums">
              {summary?.hours != null ? formatHoursCompact(summary.hours) : "—"}
            </span>
          </span>
          {assigneeCount > 0 && (
            <span className="inline-flex items-center gap-1" title={summary?.assignees.join(", ")}>
              <Users className="h-3 w-3 shrink-0 opacity-60" />
              <span className="tabular-nums">{assigneeCount}</span>
            </span>
          )}
        </div>
      </div>
      {onStatusChange ? (
        <StatusSelect
          value={planningStatus}
          onChange={(next) => onStatusChange(project, next)}
          ariaLabel={`Status geral: ${project.project_name}`}
          className="mt-auto shrink-0 pt-2"
          triggerClassName="bg-background/50"
        />
      ) : (
        <div className="mt-auto flex h-6 shrink-0 items-center gap-1.5 rounded-md border border-border/40 bg-background/50 px-2 text-[10px] leading-none text-muted-foreground">
          <span
            className={cn("h-1.5 w-1.5 shrink-0 rounded-full", STATUS_DOT_CLASS[planningStatus])}
          />
          <span className="min-w-0 truncate">{STATUS_LABEL[planningStatus]}</span>
        </div>
      )}
    </article>
  );
}
