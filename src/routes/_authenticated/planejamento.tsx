import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useRef, useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
  DragOverlay,
  useDroppable,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CalendarDays,
  FileText,
  Download,
  PanelRightClose,
  PanelRightOpen,
} from "lucide-react";
import { exportCalendarCardsToExcel } from "@/lib/export-projects";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  fetchPlanningProjects,
  upsertPlanning,
  planningEffectiveDate,
  PLANNING_STATUSES,
  DEFAULT_PLANNING_STATUS,
  normalizePlanningStatus,
  STATUSES,
  STATUS_LABEL,
  STATUS_CARD_CLASS,
  STATUS_DOT_CLASS,
  type CardStatus,
  type PlanningProject,
  type PlanningStatus,
} from "@/lib/dashboard";
import {
  WeekLanesView,
  type CalendarCardFocus,
  type WeekLaneDay,
} from "@/components/planning/WeekLanesView";
import { ProjectSearchJump } from "@/components/planning/ProjectSearchJump";
import { CalendarImportMenu } from "@/components/planning/CalendarImportMenu";
import { DayFlowView } from "@/components/planning/DayFlowView";
import { buildDayRange, expandRangeToInclude } from "@/lib/planning-day-range";
import { useProjectGlobalActions } from "@/components/planning/useProjectGlobalActions";
import { ProjectLinkedInfo } from "@/components/planning/ProjectLinkedInfo";
import { RequireLevel } from "@/components/RequireLevel";

export const Route = createFileRoute("/_authenticated/planejamento")({
  head: () => ({
    meta: [
      { title: "Calendário · Central de Planejamento" },
      { name: "description", content: "Calendário mensal de projetos." },
      { property: "og:title", content: "Calendário · Central de Planejamento" },
      { property: "og:description", content: "Planejamento e acompanhamento dos projetos no Calendário do Mineral Flow." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <RequireLevel allow={["lider", "administrador"]}>
      <PlanningPage />
    </RequireLevel>
  ),
});

type ViewMode = "dia" | "semana" | "mes" | "ano";

// Visão "Dia": janela inicial em torno de hoje e passo de cada "carregar mais".
const DAY_FLOW_BACK = 15;
const DAY_FLOW_FORWARD = 60;
const DAY_FLOW_STEP = 30;

// Local-date helpers (avoid TZ issues)
function toISODate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function parseISO(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}
function addDays(d: Date, n: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
function startOfWeek(d: Date) {
  const x = new Date(d);
  const day = x.getDay(); // 0=Sun
  x.setDate(x.getDate() - day);
  x.setHours(0, 0, 0, 0);
  return x;
}
function startOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}
function endOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0);
}
function sameDate(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

const MONTH_NAMES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];
const WEEKDAYS_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const CLIENT_COLOR_CLASSES = [
  "bg-sky-500",
  "bg-emerald-500",
  "bg-violet-500",
  "bg-amber-500",
  "bg-rose-500",
  "bg-cyan-500",
  "bg-indigo-500",
  "bg-orange-500",
  "bg-teal-500",
  "bg-fuchsia-500",
  "bg-lime-500",
  "bg-blue-500",
];
const UNKNOWN_CLIENT_COLOR_CLASS = "bg-slate-400";

function normalizeClientName(clientName: string | null | undefined) {
  const normalized = clientName?.trim().toLocaleLowerCase("pt-BR");
  return normalized || null;
}

function clientColorClass(clientName: string | null | undefined) {
  const normalized = normalizeClientName(clientName);
  if (!normalized) return UNKNOWN_CLIENT_COLOR_CLASS;

  let hash = 0;
  for (const character of normalized) {
    hash = (hash * 31 + character.codePointAt(0)!) >>> 0;
  }
  return CLIENT_COLOR_CLASSES[hash % CLIENT_COLOR_CLASSES.length];
}

function PlanningPage() {
  const qc = useQueryClient();
  const planningQ = useQuery({
    queryKey: ["planning", "projects"],
    queryFn: fetchPlanningProjects,
    staleTime: 30_000,
  });

  const all = planningQ.data ?? [];

  // Filters
  const [search, setSearch] = useState("");
  const [selectedClients, setSelectedClients] = useState<Set<string>>(new Set());
  const [selectedGroups, setSelectedGroups] = useState<Set<string>>(new Set());
  const [selectedSubgroups, setSelectedSubgroups] = useState<Set<string>>(new Set());
  const [statusFilter, setStatusFilter] = useState<string>("__all__");
  const [view, setView] = useState<ViewMode>("mes");
  const [cursor, setCursor] = useState<Date>(() => {
    const t = new Date();
    t.setHours(0, 0, 0, 0);
    return t;
  });

  const clients = useMemo(() => {
    const s = new Set<string>();
    for (const p of all) if (p.client_name) s.add(p.client_name);
    return Array.from(s).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [all]);

  const groups = useMemo(() => {
    const s = new Set<string>();
    for (const p of all) if (p.project_group_name) s.add(p.project_group_name);
    return Array.from(s).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [all]);

  const subgroups = useMemo(() => {
    const s = new Set<string>();
    for (const p of all) if ((p as any).project_sub_group_name) s.add((p as any).project_sub_group_name);
    return Array.from(s).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [all]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all.filter((p) => {
      if (q) {
        const haystack = [
          p.project_name ?? "",
          (p as any).project_sub_group_name ?? "",
          p.project_group_name ?? "",
          p.client_name ?? "",
          String(p.runrunit_project_id ?? ""),
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      if (selectedClients.size > 0) {
        const c = p.client_name ?? "";
        if (!c || !selectedClients.has(c)) return false;
      }
      if (selectedGroups.size > 0) {
        const g = p.project_group_name ?? "";
        if (!g || !selectedGroups.has(g)) return false;
      }
      if (selectedSubgroups.size > 0) {
        const sg = (p as any).project_sub_group_name ?? "";
        if (!sg || !selectedSubgroups.has(sg)) return false;
      }
      if (statusFilter !== "__all__" && normalizePlanningStatus(p.planning_status) !== statusFilter) return false;
      return true;
    });
  }, [all, search, selectedClients, selectedGroups, selectedSubgroups, statusFilter]);

  // Index planned items by date
  const byDate = useMemo(() => {
    const m = new Map<string, PlanningProject[]>();
    for (const p of filtered) {
      const eff = planningEffectiveDate(p);
      if (!eff) continue;
      const key = eff.length > 10 ? eff.slice(0, 10) : eff;
      const list = m.get(key) ?? [];
      list.push(p);
      m.set(key, list);
    }
    for (const [, list] of m) list.sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
    return m;
  }, [filtered]);

  const unscheduled = useMemo(
    () => filtered.filter((p) => !planningEffectiveDate(p)),
    [filtered]
  );

  // Visão "Dia": dias consecutivos em rolagem livre, ampliados sob demanda.
  const [flowRange, setFlowRange] = useState({ back: DAY_FLOW_BACK, forward: DAY_FLOW_FORWARD });
  const [todaySignal, setTodaySignal] = useState(0);
  const flowDays = useMemo(
    () => buildDayRange(new Date(), flowRange.back, flowRange.forward),
    [flowRange],
  );
  const todayISO = toISODate(new Date());

  // Cards exibidos no período atual, na mesma ordem do calendário (dia a dia, por posição).
  const handleExportExcel = () => {
    let start: Date;
    let end: Date;
    let label: string;
    if (view === "dia") {
      const first = flowDays[0];
      const last = flowDays[flowDays.length - 1];
      if (!first || !last) return;
      start = parseISO(first.iso);
      end = parseISO(last.iso);
      label = `dias ${first.iso} a ${last.iso}`;
    } else if (view === "semana") {
      start = startOfWeek(cursor);
      end = addDays(start, 6);
      label = `semana ${toISODate(start)}`;
    } else if (view === "mes") {
      start = startOfMonth(cursor);
      end = endOfMonth(cursor);
      label = `${MONTH_NAMES[cursor.getMonth()]} ${cursor.getFullYear()}`;
    } else {
      start = new Date(cursor.getFullYear(), 0, 1);
      end = new Date(cursor.getFullYear(), 11, 31);
      label = String(cursor.getFullYear());
    }
    const cards: PlanningProject[] = [];
    for (let d = new Date(start); d <= end; d = addDays(d, 1)) {
      cards.push(...(byDate.get(toISODate(d)) ?? []));
    }
    if (cards.length === 0) {
      toast.info("Nenhum card no período exibido");
      return;
    }
    try {
      exportCalendarCardsToExcel(label, cards);
      toast.success(`${cards.length} card(s) exportado(s)`);
    } catch (e) {
      toast.error("Falha ao exportar Excel: " + (e as Error).message);
    }
  };

  const [openProject, setOpenProject] = useState<PlanningProject | null>(null);
  const [dayListDate, setDayListDate] = useState<string | null>(null);

  // Ações que afetam o Kanban de todos os responsáveis + resumo dos cards por projeto.
  const { actions: globalActions, summaries, applyStatusAllBoards } = useProjectGlobalActions();

  const weekDays = useMemo<WeekLaneDay[]>(() => {
    const start = startOfWeek(cursor);
    const today = new Date();
    return Array.from({ length: 7 }, (_, i) => {
      const d = addDays(start, i);
      return {
        iso: toISODate(d),
        weekday: WEEKDAYS_SHORT[d.getDay()] ?? "",
        dayOfMonth: d.getDate(),
        isToday: sameDate(d, today),
      };
    });
  }, [cursor]);

  const moveTo = async (project: PlanningProject, dateISO: string | null): Promise<boolean> => {
    try {
      await upsertPlanning({
        planning_id: project.planning_id ?? undefined,
        runrunit_project_id: project.runrunit_project_id,
        planning_date: dateISO,
        position: 0,
      });
      qc.invalidateQueries({ queryKey: ["planning", "projects"] });
      return true;
    } catch (e) {
      toast.error("Falha ao mover: " + (e as Error).message);
      return false;
    }
  };

  // "Enviar para data" do menu ⋮: muda só a data do projeto no Calendário.
  const sendToDate = async (project: PlanningProject, dateISO: string | null) => {
    if (!(await moveTo(project, dateISO))) return;
    toast.success(
      dateISO
        ? `Enviado para ${parseISO(dateISO).toLocaleDateString("pt-BR")}`
        : "Voltou a usar a data do Runrun.it",
    );
  };

  // Busca: leva o Calendário até o dia em que o projeto está alocado e destaca o card.
  const [focus, setFocus] = useState<CalendarCardFocus | undefined>(undefined);
  const focusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchMatches = search.trim() ? filtered : [];
  const jumpToProject = (project: PlanningProject) => {
    const eff = planningEffectiveDate(project);
    if (!eff) {
      toast.info("Este projeto está sem data no Calendário.");
      return;
    }
    const iso = eff.slice(0, 10);
    setCursor(parseISO(iso));
    // A visão anual não mostra cards: abre o mês do projeto.
    if (view === "ano") setView("mes");
    setFlowRange((r) => expandRangeToInclude(r, new Date(), iso));
    setFocus((f) => ({ projectId: project.runrunit_project_id, signal: (f?.signal ?? 0) + 1 }));
    if (focusTimer.current) clearTimeout(focusTimer.current);
    focusTimer.current = setTimeout(() => setFocus(undefined), 4000);
  };

  // Status geral do Calendário, trocado direto no card: não toca no Kanban.
  const changeStatus = async (project: PlanningProject, status: PlanningStatus) => {
    const key = ["planning", "projects"];
    await qc.cancelQueries({ queryKey: key });
    const previous = qc.getQueryData<PlanningProject[]>(key);
    qc.setQueryData<PlanningProject[]>(key, (rows) =>
      rows?.map((p) =>
        p.runrunit_project_id === project.runrunit_project_id
          ? { ...p, planning_status: status }
          : p,
      ),
    );
    try {
      await upsertPlanning({
        planning_id: project.planning_id,
        runrunit_project_id: project.runrunit_project_id,
        planning_status: status,
      });
    } catch (e) {
      qc.setQueryData(key, previous);
      toast.error("Falha ao alterar status: " + (e as Error).message);
    }
    void qc.invalidateQueries({ queryKey: key });
  };

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)]">
      {/* Header */}
      <div className="px-6 py-4 border-b border-border bg-card/40 flex items-center gap-3 flex-wrap">
        <CalendarDays className="h-5 w-5 text-primary" />
        <h1 className="text-2xl font-semibold tracking-tight">Calendário</h1>
        <span className="text-sm text-muted-foreground">
          {filtered.length} projetos
        </span>
        <div className="ml-auto flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1">
          <ProjectSearchJump
            value={search}
            onChange={setSearch}
            results={searchMatches.slice(0, 8)}
            total={searchMatches.length}
            onPick={jumpToProject}
          />
          <CalendarImportMenu onImported={(project) => {
            setSearch("");
            setSelectedClients(new Set());
            setSelectedGroups(new Set());
            setSelectedSubgroups(new Set());
            setStatusFilter("__all__");
            setView("dia");
            jumpToProject(project);
          }} />
          </div>
          <CalendarMultiSelect label="Cliente" placeholder="Todos os clientes" options={clients} selected={selectedClients} onChange={setSelectedClients} />
          <CalendarMultiSelect label="Grupo" placeholder="Todos os grupos" options={groups} selected={selectedGroups} onChange={setSelectedGroups} />
          <CalendarMultiSelect label="Subgrupo" placeholder="Todos os subgrupos" options={subgroups} selected={selectedSubgroups} onChange={setSelectedSubgroups} />
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-9 w-44">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">Todos os status</SelectItem>
              {PLANNING_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" className="h-9" onClick={handleExportExcel}>
            <Download className="h-4 w-4 mr-1.5" />
            Exportar Excel
          </Button>
        </div>
      </div>

      {/* View switch + nav */}
      <div className="px-6 py-2 border-b border-border bg-card/30 flex items-center gap-3">
        <Tabs value={view} onValueChange={(v) => setView(v as ViewMode)}>
          <TabsList>
            <TabsTrigger value="dia">Dia</TabsTrigger>
            <TabsTrigger value="semana">Semana</TabsTrigger>
            <TabsTrigger value="mes">Mês</TabsTrigger>
            <TabsTrigger value="ano">Ano</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="flex items-center gap-1 ml-2">
          {view !== "dia" && <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            onClick={() => {
              if (view === "semana") setCursor(addDays(cursor, -7));
              else if (view === "mes") setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1));
              else setCursor(new Date(cursor.getFullYear() - 1, 0, 1));
            }}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>}
          <Button size="sm" variant="outline" className="h-8" onClick={() => {
            const t = new Date();
            t.setHours(0, 0, 0, 0);
            setCursor(t);
            if (view === "dia") setTodaySignal((n) => n + 1);
          }}>Hoje</Button>
          {view !== "dia" && <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            onClick={() => {
              if (view === "semana") setCursor(addDays(cursor, 7));
              else if (view === "mes") setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1));
              else setCursor(new Date(cursor.getFullYear() + 1, 0, 1));
            }}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>}
        </div>
        <div className="text-sm font-medium">
          {view === "dia"
            ? "Rolagem livre entre datas"
            : view === "ano"
            ? cursor.getFullYear()
            : view === "mes"
            ? `${MONTH_NAMES[cursor.getMonth()]} ${cursor.getFullYear()}`
            : (() => {
                const s = startOfWeek(cursor);
                const e = addDays(s, 6);
                return `${s.getDate()} ${MONTH_NAMES[s.getMonth()].slice(0, 3)} – ${e.getDate()} ${MONTH_NAMES[e.getMonth()].slice(0, 3)} ${e.getFullYear()}`;
              })()}
        </div>
        {unscheduled.length > 0 && (
          <span className="ml-auto text-xs text-muted-foreground">
            {unscheduled.length} sem data
          </span>
        )}
      </div>

      {planningQ.isLoading && (
        <div className="p-6 text-sm text-muted-foreground">Carregando…</div>
      )}
      {planningQ.error && (
        <div className="p-6 text-sm text-destructive">
          Erro: {(planningQ.error as Error).message}
        </div>
      )}

      {!planningQ.isLoading && (
        <div className="flex-1 min-h-0 flex">
          <div className="flex-1 min-h-0 overflow-auto">
            {view === "dia" && (
              <DayFlowView
                days={flowDays}
                byDate={byDate}
                summaries={summaries}
                actions={globalActions}
                onOpen={setOpenProject}
                onMove={moveTo}
                onStatusChange={changeStatus}
                onSendToDate={sendToDate}
                focus={focus}
                todayISO={todayISO}
                scrollToTodaySignal={todaySignal}
                onLoadEarlier={() => setFlowRange((r) => ({ ...r, back: r.back + DAY_FLOW_STEP }))}
                onLoadLater={() => setFlowRange((r) => ({ ...r, forward: r.forward + DAY_FLOW_STEP }))}
              />
            )}
            {view === "semana" && (
              <WeekLanesView
                days={weekDays}
                byDate={byDate}
                summaries={summaries}
                actions={globalActions}
                onOpen={setOpenProject}
                onMove={moveTo}
                onStatusChange={changeStatus}
                onSendToDate={sendToDate}
                focus={focus}
              />
            )}
            {view === "mes" && (
              <MonthView
                cursor={cursor}
                byDate={byDate}
                onOpen={setOpenProject}
                onMove={moveTo}
                onOpenDay={(iso) => setDayListDate(iso)}
              />
            )}
            {view === "ano" && (
              <YearView
                cursor={cursor}
                byDate={byDate}
                onOpenDay={(iso) => setDayListDate(iso)}
                onOpenMonth={(month) => {
                  setCursor(new Date(cursor.getFullYear(), month, 1));
                  setView("mes");
                }}
              />
            )}
          </div>
          {/* Unscheduled panel */}
          {(view === "dia" || view === "semana" || view === "mes") && (
            <UnscheduledPanel
              items={unscheduled}
              onOpen={setOpenProject}
              onMove={moveTo}
            />
          )}
        </div>
      )}

      <ProjectModal
        project={openProject}
        boardAssignees={
          openProject ? (summaries.get(openProject.runrunit_project_id)?.assignees ?? []) : []
        }
        onClose={() => setOpenProject(null)}
        onSaved={() => qc.invalidateQueries({ queryKey: ["planning", "projects"] })}
        onApplyKanbanStatus={applyStatusAllBoards}
      />
      <DayListDialog
        dateISO={dayListDate}
        items={dayListDate ? (byDate.get(dayListDate) ?? []) : []}
        onClose={() => setDayListDate(null)}
        onOpen={(p) => {
          setDayListDate(null);
          setOpenProject(p);
        }}
      />
    </div>
  );
}

// ---------- Drag wrapper ----------
function DragShell({
  children,
  onDropProject,
  items,
}: {
  children: React.ReactNode;
  onDropProject: (projectId: number, dateISO: string | null) => void;
  items: PlanningProject[];
}) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
  const [activeId, setActiveId] = useState<number | null>(null);
  const activeProject = useMemo(
    () => (activeId ? items.find((p) => p.runrunit_project_id === activeId) ?? null : null),
    [activeId, items]
  );

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={(e: DragStartEvent) => setActiveId(Number(String(e.active.id).replace("p:", "")))}
      onDragEnd={(e: DragEndEvent) => {
        setActiveId(null);
        const { active, over } = e;
        if (!over) return;
        const overId = String(over.id);
        if (!overId.startsWith("d:") && overId !== "d:none") return;
        const dateISO = overId === "d:none" ? null : overId.slice(2);
        const projectId = Number(String(active.id).replace("p:", ""));
        onDropProject(projectId, dateISO);
      }}
    >
      {children}
      <DragOverlay>
        {activeProject ? <CompactCard project={activeProject} onClick={() => {}} dragging /> : null}
      </DragOverlay>
    </DndContext>
  );
}

// ---------- Month view ----------
function MonthView({
  cursor,
  byDate,
  onOpen,
  onMove,
  onOpenDay,
}: {
  cursor: Date;
  byDate: Map<string, PlanningProject[]>;
  onOpen: (p: PlanningProject) => void;
  onMove: (p: PlanningProject, dateISO: string | null) => void;
  onOpenDay: (iso: string) => void;
}) {
  const first = startOfMonth(cursor);
  const gridStart = startOfWeek(first);
  const last = endOfMonth(cursor);
  const totalDays = Math.ceil((Math.floor((last.getTime() - gridStart.getTime()) / 86400000) + 1) / 7) * 7;
  const cells = Array.from({ length: totalDays }, (_, i) => addDays(gridStart, i));
  const today = new Date();

  const allItems = useMemo(() => {
    const arr: PlanningProject[] = [];
    for (const d of cells) {
      arr.push(...(byDate.get(toISODate(d)) ?? []));
    }
    return arr;
  }, [byDate, cursor]);

  const MAX_PER_DAY = 3;

  return (
    <DragShell
      items={allItems}
      onDropProject={(id, dateISO) => {
        const proj = allItems.find((p) => p.runrunit_project_id === id);
        if (proj) onMove(proj, dateISO);
      }}
    >
      <div className="p-4">
        <div className="grid grid-cols-7 gap-px bg-border rounded-md overflow-hidden">
          {WEEKDAYS_SHORT.map((w) => (
            <div key={w} className="bg-card text-[11px] uppercase tracking-wide text-muted-foreground px-2 py-1.5 text-center">
              {w}
            </div>
          ))}
          {cells.map((d) => {
            const iso = toISODate(d);
            const items = byDate.get(iso) ?? [];
            const inMonth = d.getMonth() === cursor.getMonth();
            const isToday = sameDate(d, today);
            const visible = items.slice(0, MAX_PER_DAY);
            const extra = items.length - visible.length;
            return (
              <DayCell
                key={iso}
                dateISO={iso}
                className={cn(
                  "bg-card min-h-[120px] p-1.5",
                  !inMonth && "bg-muted/40 text-muted-foreground"
                )}
              >
                <div className="flex items-center justify-between mb-1">
                  <span
                    className={cn(
                      "text-xs font-medium",
                      isToday && "bg-primary text-primary-foreground rounded-full px-1.5"
                    )}
                  >
                    {d.getDate()}
                  </span>
                  {items.length > 0 && (
                    <span className="text-[10px] text-muted-foreground">{items.length}</span>
                  )}
                </div>
                <SortableContext items={visible.map((p) => `p:${p.runrunit_project_id}`)} strategy={verticalListSortingStrategy}>
                  <div className="space-y-1">
                    {visible.map((p) => (
                      <DraggableCard key={p.runrunit_project_id} project={p} onClick={() => onOpen(p)} compact />
                    ))}
                  </div>
                </SortableContext>
                {extra > 0 && (
                  <button
                    onClick={() => onOpenDay(iso)}
                    className="mt-1 text-[10px] text-primary hover:underline"
                  >
                    +{extra} projetos
                  </button>
                )}
              </DayCell>
            );
          })}
        </div>
      </div>
    </DragShell>
  );
}

// ---------- Year view ----------
function YearView({
  cursor,
  byDate,
  onOpenDay,
  onOpenMonth,
}: {
  cursor: Date;
  byDate: Map<string, PlanningProject[]>;
  onOpenDay: (iso: string) => void;
  onOpenMonth: (month: number) => void;
}) {
  const year = cursor.getFullYear();

  return (
    <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
      {Array.from({ length: 12 }, (_, m) => {
        const first = new Date(year, m, 1);
        const last = new Date(year, m + 1, 0);
        const gridStart = startOfWeek(first);
        const total = Math.ceil((Math.floor((last.getTime() - gridStart.getTime()) / 86400000) + 1) / 7) * 7;
        const cells = Array.from({ length: total }, (_, i) => addDays(gridStart, i));
        let monthCount = 0;
        for (let d = 1; d <= last.getDate(); d++) {
          monthCount += (byDate.get(toISODate(new Date(year, m, d))) ?? []).length;
        }
        return (
          <div key={m} className="rounded-md border border-border bg-card p-2">
            <button
              onClick={() => onOpenMonth(m)}
              className="w-full flex items-center justify-between mb-1.5 px-1 hover:text-primary transition-colors"
            >
              <span className="text-sm font-semibold">{MONTH_NAMES[m]}</span>
              <Badge variant="secondary" className="h-5 text-[10px]">{monthCount}</Badge>
            </button>
            <div className="grid grid-cols-7 gap-px text-center text-[9px] text-muted-foreground mb-0.5">
              {WEEKDAYS_SHORT.map((w) => <div key={w}>{w[0]}</div>)}
            </div>
            <div className="grid grid-cols-7 gap-px">
              {cells.map((d) => {
                const iso = toISODate(d);
                const inMonth = d.getMonth() === m;
                const count = (byDate.get(iso) ?? []).length;
                const dayItems = byDate.get(iso) ?? [];
                const clientNames = Array.from(
                  new Set(dayItems.map((item) => normalizeClientName(item.client_name) ?? "__unknown__"))
                );
                const clientTitle = dayItems
                  .map((item) => item.client_name?.trim() || "Cliente não informado")
                  .filter((name, index, names) => names.indexOf(name) === index)
                  .join(", ");
                return (
                  <button
                    key={iso}
                    disabled={!inMonth || count === 0}
                    onClick={() => onOpenDay(iso)}
                    className={cn(
                      "aspect-square text-[10px] rounded flex items-center justify-center relative",
                      !inMonth && "text-muted-foreground/40",
                      inMonth && count > 0 && "bg-primary/15 text-primary font-semibold hover:bg-primary/25",
                      inMonth && count === 0 && "text-foreground/70"
                    )}
                    title={count > 0 ? `${count} projeto(s)${clientTitle ? `: ${clientTitle}` : ""}` : ""}
                  >
                    {d.getDate()}
                    {count > 0 && (
                      <span className="absolute bottom-0.5 left-0.5 flex max-w-[calc(100%-0.75rem)] gap-px">
                        {clientNames.slice(0, 3).map((clientName) => (
                          <span
                            key={clientName}
                            className={cn(
                              "h-1 w-1 rounded-full",
                              clientName === "__unknown__"
                                ? UNKNOWN_CLIENT_COLOR_CLASS
                                : clientColorClass(clientName)
                            )}
                          />
                        ))}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ---------- Day cell (droppable) ----------
function DayCell({
  dateISO,
  children,
  className,
}: {
  dateISO: string;
  children: React.ReactNode;
  className?: string;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `d:${dateISO}` });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "rounded-md border border-border bg-card transition-colors",
        isOver && "ring-2 ring-primary/60",
        className
      )}
    >
      {children}
    </div>
  );
}

// ---------- Card ----------
function CompactCard({
  project,
  onClick,
  compact,
  dragging,
}: {
  project: PlanningProject;
  onClick: () => void;
  compact?: boolean;
  dragging?: boolean;
}) {
  const status = normalizePlanningStatus(project.planning_status);
  const hasDetail = !!(project.detail && project.detail.trim());
  const clientName = project.client_name?.trim() || "Cliente não informado";
  const clientIsIdentified = !!normalizeClientName(project.client_name);
  return (
    <div
      onClick={onClick}
      className={cn(
        "relative overflow-hidden rounded-md border px-2 py-1 cursor-pointer hover:shadow-sm transition-shadow",
        STATUS_CARD_CLASS[status],
        dragging && "shadow-lg opacity-90",
        compact ? "text-[10.5px] leading-tight" : "text-xs"
      )}
      title={`${project.project_name} · ${clientName}`}
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute inset-y-0 left-0 w-1",
          clientIsIdentified ? clientColorClass(project.client_name) : UNKNOWN_CLIENT_COLOR_CLASS
        )}
      />
      <div className="min-w-0">
        <div className="flex items-center gap-1">
          <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", STATUS_DOT_CLASS[status])} />
          <span className="font-medium truncate flex-1">{project.project_name}</span>
          {hasDetail && <FileText className="h-3 w-3 shrink-0 text-muted-foreground" />}
        </div>
        <div className="truncate text-[0.85em] text-muted-foreground">{clientName}</div>
      </div>
    </div>
  );
}

function DraggableCard({
  project,
  onClick,
  compact,
}: {
  project: PlanningProject;
  onClick: () => void;
  compact?: boolean;
}) {
  const id = `p:${project.runrunit_project_id}`;
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };
  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      <CompactCard project={project} onClick={onClick} compact={compact} />
    </div>
  );
}

// ---------- Unscheduled panel ----------
function UnscheduledPanel({
  items,
  onOpen,
  onMove,
}: {
  items: PlanningProject[];
  onOpen: (p: PlanningProject) => void;
  onMove: (p: PlanningProject, dateISO: string | null) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: "d:none" });
  // Recolhido por padrão para dar largura ao calendário.
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <aside
        ref={setNodeRef}
        className={cn(
          "flex w-10 shrink-0 flex-col items-center border-l border-border bg-card/30 py-2 transition-colors",
          isOver && "bg-primary/10",
        )}
      >
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          onClick={() => setOpen(true)}
          aria-label="Expandir projetos sem data"
          aria-expanded={false}
          title="Expandir projetos sem data"
        >
          <PanelRightOpen className="h-4 w-4" />
        </Button>
        <span className="mt-2 text-xs font-semibold tabular-nums text-foreground">
          {items.length}
        </span>
        <span className="mt-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground [writing-mode:vertical-rl]">
          Sem data
        </span>
      </aside>
    );
  }

  return (
    <aside className="w-64 shrink-0 border-l border-border bg-card/30 flex flex-col">
      <div className="flex items-start justify-between gap-2 px-3 py-2 border-b border-border">
        <div>
          <div className="text-xs font-semibold uppercase text-muted-foreground">
            Sem data · {items.length}
          </div>
          <div className="text-[11px] text-muted-foreground">Arraste para um dia</div>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 shrink-0"
          onClick={() => setOpen(false)}
          aria-label="Recolher projetos sem data"
          aria-expanded
          title="Recolher projetos sem data"
        >
          <PanelRightClose className="h-4 w-4" />
        </Button>
      </div>
      <div
        ref={setNodeRef}
        className={cn(
          "flex-1 overflow-y-auto p-2 space-y-1.5 transition-colors",
          isOver && "bg-primary/10"
        )}
      >
        {items.length === 0 && (
          <div className="text-center text-[11px] text-muted-foreground py-6">
            Tudo planejado
          </div>
        )}
        {items.map((p) => (
          <DraggableCard key={p.runrunit_project_id} project={p} onClick={() => onOpen(p)} compact />
        ))}
      </div>
    </aside>
  );
}

// ---------- Project modal ----------
function ProjectModal({
  project,
  boardAssignees,
  onClose,
  onSaved,
  onApplyKanbanStatus,
}: {
  project: PlanningProject | null;
  boardAssignees: readonly string[];
  onClose: () => void;
  onSaved: () => void;
  onApplyKanbanStatus: (project: PlanningProject, status: CardStatus) => Promise<number>;
}) {
  // Replicação opcional do status para o Kanban de todos os responsáveis.
  const [replicate, setReplicate] = useState(false);
  const [kanbanStatus, setKanbanStatus] = useState<CardStatus>("em andamento");
  const [status, setStatus] = useState<PlanningStatus>(DEFAULT_PLANNING_STATUS);
  const [detail, setDetail] = useState<string>("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!project) return;
    setStatus(normalizePlanningStatus(project.planning_status));
    setDetail(project.detail ?? "");
    setReplicate(false);
    setKanbanStatus(normalizePlanningStatus(project.planning_status));
  }, [project]);

  if (!project) return null;

  const save = async () => {
    setSaving(true);
    try {
      await upsertPlanning({
        planning_id: project.planning_id ?? undefined,
        runrunit_project_id: project.runrunit_project_id,
        planning_status: status,
        detail: detail || null,
      });
      if (replicate) {
        const updated = await onApplyKanbanStatus(project, kanbanStatus);
        toast.success(
          updated > 0
            ? `Planejamento salvo · ${STATUS_LABEL[kanbanStatus]} aplicado em ${updated} quadro(s)`
            : "Planejamento salvo · nenhum card deste projeto no Kanban",
        );
      } else {
        toast.success("Planejamento salvo");
      }
      onSaved();
      onClose();
    } catch (e) {
      toast.error("Falha ao salvar: " + (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={!!project} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="leading-snug">{project.project_name}</DialogTitle>
          <DialogDescription>
            Dados do Runrun.it são somente leitura. O status e os detalhes são internos; a data é alterada pelo menu ⋮ do card.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <ReadRow label="Cliente" value={project.client_name ?? "—"} />
          <ReadRow label="Grupo" value={project.project_group_name ?? "—"} />
          <ReadRow
            label="Data desejada (Runrun.it)"
            value={
              project.desired_delivery_date
                ? new Date(
                    (project.desired_delivery_date as string).length <= 10
                      ? `${project.desired_delivery_date}T00:00:00Z`
                      : (project.desired_delivery_date as string)
                  ).toLocaleDateString("pt-BR", { timeZone: "UTC" })
                : "—"
            }
          />
          <ProjectLinkedInfo
            projectId={project.runrunit_project_id}
            boardAssignees={boardAssignees}
          />
          <div>
              <label className="text-xs font-medium text-muted-foreground">Status geral do projeto</label>
              <Select
                value={status}
                onValueChange={(v) => {
                  setStatus(v as PlanningStatus);
                  // Sugere o mesmo status caso o usuário decida replicar no Kanban.
                  setKanbanStatus(v as PlanningStatus);
                }}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PLANNING_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      <span className="inline-flex items-center gap-2">
                        <span className={cn("h-2 w-2 rounded-full", STATUS_DOT_CLASS[s])} />
                        {STATUS_LABEL[s]}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
          </div>
          <div className="rounded-md border border-border bg-muted/30 p-3 space-y-2">
            <div className="flex items-start gap-2">
              <Checkbox
                id="replicate-kanban-status"
                checked={replicate}
                onCheckedChange={(c) => setReplicate(c === true)}
                className="mt-0.5"
              />
              <label htmlFor="replicate-kanban-status" className="text-xs leading-snug cursor-pointer select-none">
                Replicar status para todos os responsáveis no Kanban
              </label>
            </div>
            {replicate && (
              <div>
                <label htmlFor="kanban-status" className="text-xs font-medium text-muted-foreground">
                  Status no Kanban (todos os quadros)
                </label>
                <Select value={kanbanStatus} onValueChange={(v) => setKanbanStatus(v as CardStatus)}>
                  <SelectTrigger id="kanban-status" className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>
                        <span className="inline-flex items-center gap-2">
                          <span className={cn("h-2 w-2 rounded-full", STATUS_DOT_CLASS[s])} />
                          {STATUS_LABEL[s]}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {kanbanStatus === "suspenso" && (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Os cards suspensos vão para a fila “SUSPENSO/AG. INFORMAÇÃO” em todos os quadros.
                  </p>
                )}
                {kanbanStatus === "concluído" && (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Os cards vão para a fila “Concluídos” nos quadros onde ela existir.
                  </p>
                )}
              </div>
            )}
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Detalhes</label>
            <Textarea
              value={detail}
              onChange={(e) => setDetail(e.target.value)}
              rows={4}
              placeholder="Detalhes internos do planejamento…"
              className="mt-1"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button onClick={save} disabled={saving}>Salvar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CalendarMultiSelect({
  label,
  placeholder,
  options,
  selected,
  onChange,
}: {
  label: string;
  placeholder: string;
  options: string[];
  selected: Set<string>;
  onChange: (s: Set<string>) => void;
}) {
  const toggle = (value: string, checked: boolean) => {
    const next = new Set(selected);
    if (checked) next.add(value);
    else next.delete(value);
    onChange(next);
  };

  const displayLabel =
    selected.size === 0
      ? placeholder
      : selected.size === 1
        ? Array.from(selected)[0]
        : `${selected.size} selecionados`;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="h-9 w-48 justify-between font-normal px-3">
          <span className="truncate">{displayLabel}</span>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[260px] p-0" align="start">
        <div className="p-3 border-b border-border bg-muted/30 flex justify-between items-center">
          <span className="text-xs font-medium">Filtrar por {label.toLowerCase()}</span>
          {selected.size > 0 && (
            <button onClick={() => onChange(new Set())} className="text-[10px] text-primary hover:underline">
              Limpar
            </button>
          )}
        </div>
        <div className="max-h-[300px] overflow-y-auto p-2">
          {options.length === 0 ? (
            <div className="text-xs text-muted-foreground p-4 text-center">Nenhum {label.toLowerCase()} disponível</div>
          ) : (
            options.map((opt) => (
              <div key={opt} className="flex items-center gap-2 py-1.5 hover:bg-accent/50 rounded px-2">
                <Checkbox
                  id={`calendar-${label}-${opt}`}
                  checked={selected.has(opt)}
                  onCheckedChange={(c) => toggle(opt, !!c)}
                />
                <label htmlFor={`calendar-${label}-${opt}`} className="text-xs cursor-pointer select-none flex-1 truncate">
                  {opt}
                </label>
              </div>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function ReadRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 border-b border-border/50 pb-1.5">
      <span className="text-muted-foreground text-xs">{label}</span>
      <span className="text-right text-foreground/90 truncate">{value}</span>
    </div>
  );
}

function DayListDialog({
  dateISO,
  items,
  onClose,
  onOpen,
}: {
  dateISO: string | null;
  items: PlanningProject[];
  onClose: () => void;
  onOpen: (p: PlanningProject) => void;
}) {
  if (!dateISO) return null;
  const d = parseISO(dateISO);
  return (
    <Dialog open={!!dateISO} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {d.getDate()} de {MONTH_NAMES[d.getMonth()]} de {d.getFullYear()}
          </DialogTitle>
          <DialogDescription>{items.length} projeto(s) planejado(s)</DialogDescription>
        </DialogHeader>
        <div className="max-h-96 overflow-y-auto space-y-1.5">
          {items.map((p) => (
            <CompactCard key={p.runrunit_project_id} project={p} onClick={() => onOpen(p)} />
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
