import { useMemo, useState } from "react";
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
import { planningEffectiveDate, type PlanningProject } from "@/lib/dashboard";
import { formatHoursCompact } from "@/lib/kanban-capacity";
import type { ProjectCardSummary } from "@/lib/project-global-actions";
import { cn } from "@/lib/utils";
import { CalendarLargeCard } from "./CalendarLargeCard";
import { ProjectGlobalActionsMenu } from "./ProjectGlobalActionsMenu";
import type { ProjectGlobalActions } from "./useProjectGlobalActions";

export interface WeekLaneDay {
  iso: string;
  weekday: string;
  dayOfMonth: number;
  isToday: boolean;
}

export interface WeekLanesViewProps {
  days: WeekLaneDay[];
  byDate: Map<string, PlanningProject[]>;
  summaries: Map<number, ProjectCardSummary>;
  actions: ProjectGlobalActions;
  onOpen: (project: PlanningProject) => void;
  onMove: (project: PlanningProject, dateISO: string) => void;
}

const cardId = (project: PlanningProject) => `p:${project.runrunit_project_id}`;

function DraggableCard({
  project,
  summary,
  actions,
  onOpen,
}: {
  project: PlanningProject;
  summary: ProjectCardSummary | undefined;
  actions: ProjectGlobalActions;
  onOpen: (project: PlanningProject) => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: cardId(project) });
  return (
    <li
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={cn("shrink-0 cursor-grab list-none", isDragging && "opacity-40")}
    >
      <CalendarLargeCard
        project={project}
        summary={summary}
        onOpen={onOpen}
        menu={<ProjectGlobalActionsMenu project={project} actions={actions} />}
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
}: {
  day: WeekLaneDay;
  items: PlanningProject[];
  summaries: Map<number, ProjectCardSummary>;
  actions: ProjectGlobalActions;
  onOpen: (project: PlanningProject) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `d:${day.iso}` });
  const hours = items.reduce(
    (sum, p) => sum + (summaries.get(p.runrunit_project_id)?.hours ?? 0),
    0,
  );
  return (
    <section
      ref={setNodeRef}
      aria-label={`${day.weekday} ${day.dayOfMonth}`}
      className={cn(
        "flex flex-col rounded-[10px] border border-border bg-card transition-colors md:flex-row",
        isOver && "ring-2 ring-primary/60",
      )}
    >
      <header className="flex shrink-0 items-center gap-3 border-b border-border px-3 py-2 md:w-32 md:flex-col md:items-start md:justify-center md:gap-1 md:border-b-0 md:border-r">
        <div className="flex items-baseline gap-2 md:flex-col md:gap-0">
          <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            {day.weekday}
          </span>
          <span className={cn("text-xl font-semibold tabular-nums", day.isToday && "text-primary")}>
            {day.dayOfMonth}
          </span>
        </div>
        <div className="ml-auto flex items-center gap-3 text-[11px] text-muted-foreground md:ml-0 md:flex-col md:items-start md:gap-0.5">
          <span>
            <span className="font-semibold text-foreground tabular-nums">{items.length}</span>{" "}
            {items.length === 1 ? "projeto" : "projetos"}
          </span>
          {items.length > 0 && (
            <span>
              <span className="font-semibold text-foreground tabular-nums">
                {formatHoursCompact(hours)}
              </span>{" "}
              estimadas
            </span>
          )}
        </div>
      </header>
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
}: WeekLanesViewProps) {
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
      <div className="flex flex-col gap-2 p-4">
        {days.map((day) => (
          <DayLane
            key={day.iso}
            day={day}
            items={byDate.get(day.iso) ?? []}
            summaries={summaries}
            actions={actions}
            onOpen={onOpen}
          />
        ))}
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
