import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { planningEffectiveDate, type PlanningProject, type PlanningStatus } from "@/lib/dashboard";
import type { ProjectCardSummary } from "@/lib/project-global-actions";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { CalendarLargeCard } from "./CalendarLargeCard";
import { ProjectGlobalActionsMenu } from "./ProjectGlobalActionsMenu";
import type { ProjectGlobalActions } from "./useProjectGlobalActions";

export interface WeekLaneDay {
  iso: string;
  weekday: string;
  dayOfMonth: number;
  isToday: boolean;
  /** Quando presente, um separador de mês é exibido antes da raia (visão diária contínua). */
  monthLabel?: string;
}

export interface CalendarCardFocus {
  projectId: number;
  /** Muda a cada pedido, para rolar de novo até o mesmo card. */
  signal: number;
}

export interface WeekLanesViewProps {
  days: WeekLaneDay[];
  byDate: Map<string, PlanningProject[]>;
  summaries: Map<number, ProjectCardSummary>;
  actions: ProjectGlobalActions;
  onOpen: (project: PlanningProject) => void;
  onMove: (project: PlanningProject, dateISO: string) => void;
  /** Troca só o status geral do Calendário (não toca no Kanban). */
  onStatusChange: (project: PlanningProject, status: PlanningStatus) => void;
  /** "Enviar para data" do menu ⋮; `null` volta a seguir a data do Runrun.it. */
  onSendToDate?: (project: PlanningProject, dateISO: string | null) => void;
  /** Card que a busca pediu para mostrar: rola até ele e o destaca. */
  focus?: CalendarCardFocus | undefined;
  /** Conteúdo opcional antes/depois das raias (ex.: carregar mais dias). */
  before?: ReactNode;
  after?: ReactNode;
}

const cardId = (project: PlanningProject) => `p:${project.runrunit_project_id}`;

function DraggableCard({
  project,
  summary,
  actions,
  onOpen,
  onStatusChange,
  onSendToDate,
  highlighted,
}: {
  project: PlanningProject;
  summary: ProjectCardSummary | undefined;
  actions: ProjectGlobalActions;
  onOpen: (project: PlanningProject) => void;
  onStatusChange: (project: PlanningProject, status: PlanningStatus) => void;
  onSendToDate: WeekLanesViewProps["onSendToDate"];
  highlighted: boolean;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: cardId(project) });
  return (
    <li
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      data-project-id={project.runrunit_project_id}
      className={cn("shrink-0 cursor-grab list-none", isDragging && "opacity-40")}
    >
      <CalendarLargeCard
        project={project}
        summary={summary}
        onOpen={onOpen}
        onStatusChange={onStatusChange}
        highlighted={highlighted}
        menu={
          <ProjectGlobalActionsMenu
            project={project}
            actions={actions}
            {...(onSendToDate ? { onSendToDate } : {})}
          />
        }
      />
    </li>
  );
}

function DayLane({
  day,
  items,
  summaries,
  actions,
  onOpen,
  onStatusChange,
  onSendToDate,
  focusedProjectId,
}: {
  day: WeekLaneDay;
  items: PlanningProject[];
  summaries: Map<number, ProjectCardSummary>;
  actions: ProjectGlobalActions;
  onOpen: (project: PlanningProject) => void;
  onStatusChange: (project: PlanningProject, status: PlanningStatus) => void;
  onSendToDate: WeekLanesViewProps["onSendToDate"];
  focusedProjectId: number | undefined;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `d:${day.iso}` });
  return (
    <section
      ref={setNodeRef}
      data-day={day.iso}
      aria-label={`${day.weekday} ${day.dayOfMonth}`}
      className={cn(
        "flex scroll-mt-10 flex-col rounded-[10px] border border-border bg-card transition-colors md:flex-row",
        day.isToday && "border-primary/60",
        isOver && "ring-2 ring-primary/60",
      )}
    >
      <TooltipProvider delayDuration={250}>
        <Tooltip>
          <TooltipTrigger asChild>
            <header
              tabIndex={0}
              className="flex shrink-0 items-center gap-2 border-b border-border px-3 py-1.5 outline-none focus-visible:ring-2 focus-visible:ring-ring md:w-16 md:flex-col md:justify-center md:gap-0 md:border-b-0 md:border-r md:px-1"
            >
              <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                {day.weekday}
              </span>
              <span
                className={cn(
                  "text-lg font-semibold leading-tight tabular-nums",
                  day.isToday && "text-primary",
                )}
              >
                {day.dayOfMonth}
              </span>
            </header>
          </TooltipTrigger>
          <TooltipContent side="right">
            {items.length} {items.length === 1 ? "projeto" : "projetos"}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <div className="min-w-0 flex-1 overflow-x-auto">
        {items.length === 0 ? (
          <p className="flex h-14 items-center px-3 text-xs text-muted-foreground">
            Nenhum projeto. Arraste um card para este dia.
          </p>
        ) : (
          <ul className="flex w-max gap-2 p-2.5">
            {items.map((p) => (
              <DraggableCard
                key={p.runrunit_project_id}
                project={p}
                summary={summaries.get(p.runrunit_project_id)}
                actions={actions}
                onOpen={onOpen}
                onStatusChange={onStatusChange}
                onSendToDate={onSendToDate}
                highlighted={focusedProjectId === p.runrunit_project_id}
              />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/** Semana em raias horizontais: um dia por linha, cards no formato do Kanban lado a lado. */
export function WeekLanesView({
  days,
  byDate,
  summaries,
  actions,
  onOpen,
  onMove,
  onStatusChange,
  onSendToDate,
  focus,
  before,
  after,
}: WeekLanesViewProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const focusId = focus?.projectId;
  const focusSignal = focus?.signal;
  // Sincroniza a rolagem (DOM) com o card pedido pela busca.
  useEffect(() => {
    if (focusId === undefined) return;
    rootRef.current
      ?.querySelector<HTMLElement>(`[data-project-id="${focusId}"]`)
      ?.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" });
  }, [focusId, focusSignal]);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
  const [activeId, setActiveId] = useState<string | null>(null);
  const weekItems = useMemo(() => days.flatMap((d) => byDate.get(d.iso) ?? []), [days, byDate]);
  const active = activeId ? weekItems.find((p) => cardId(p) === activeId) : undefined;

  const handleDragEnd = (e: DragEndEvent) => {
    setActiveId(null);
    const overId = e.over ? String(e.over.id) : "";
    if (!overId.startsWith("d:")) return;
    const dateISO = overId.slice(2);
    const project = weekItems.find((p) => cardId(p) === String(e.active.id));
    if (!project) return;
    // Soltar no mesmo dia não grava nada.
    if ((planningEffectiveDate(project) ?? "").slice(0, 10) === dateISO) return;
    onMove(project, dateISO);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={(e: DragStartEvent) => setActiveId(String(e.active.id))}
      onDragCancel={() => setActiveId(null)}
      onDragEnd={handleDragEnd}
    >
      <div ref={rootRef} className="flex flex-col gap-2 p-4">
        {before}
        {days.map((day) => (
          <Fragment key={day.iso}>
            {day.monthLabel ? (
              <h2 className="sticky top-0 z-10 -mx-4 bg-background/95 px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
                {day.monthLabel}
              </h2>
            ) : null}
            <DayLane
              day={day}
              items={byDate.get(day.iso) ?? []}
              summaries={summaries}
              actions={actions}
              onOpen={onOpen}
              onStatusChange={onStatusChange}
              onSendToDate={onSendToDate}
              focusedProjectId={focusId}
            />
          </Fragment>
        ))}
        {after}
      </div>
      <DragOverlay>
        {active ? (
          <CalendarLargeCard
            project={active}
            summary={summaries.get(active.runrunit_project_id)}
            onOpen={() => {}}
            dragging
          />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
