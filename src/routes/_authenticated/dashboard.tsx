import { createFileRoute } from "@tanstack/react-router";
import { DemandDialog } from "@/components/demands/DemandDialog";
import {
  kanbanCollisionDetection,
  resolveCardDropTarget,
  planCardMove,
} from "@/lib/kanban-dnd";
import { useMemo, useState, useEffect, useRef, useLayoutEffect, useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  DragOverlay,
  useDroppable,
  type DragStartEvent,
  type DragEndEvent,
  type DragOverEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  arrayMove,
  verticalListSortingStrategy,
  horizontalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  GripVertical,
  Building2,
  FolderTree,
  Users,
  Clock,
  UserCircle2,
  MessageSquare,
  MoreHorizontal,
  Send,
  ShieldCheck,
  AlertTriangle,
  CalendarDays,
  Search,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ListChecks,
  Settings,
  ArrowUpRight,
} from "lucide-react";
import {
  fetchDashboardProjects,
  fetchPlanningProjects,
  fetchLanes,
  fetchCards,
  saveManualEstimate,
  parseManualHoursInput,
  hoursToClockInput,
  fetchDashboardUsers,
  createLane,
  updateLane,
  deleteLane,
  upsertCard,
  updateCard,
  bulkUpdateCardPositions,
  STATUS_LABEL,
  STATUS_DOT_CLASS,
  normalizeStatus,
  normalizeAssigneeName,
  sameAssigneeName,
  laneBelongsToAssignee,
  filterByAssignee,
  resolveCardLane,
  findLaneByTitle as findLaneByTitleLib,
  buildLanePeriodIndex,
  findLaneForCard,
  canonicalAssigneeKey,
  normalizeLaneTitle,
  parseMonthlyLaneTitle,
  findMonthlyLaneConflict,
  MonthlyLaneConflictError,
  MONTH_NAMES_PT,
  type DashboardProject,
  type Lane,
  type LaneMatchReason,
  type ProjectCardRow,
  type CardStatus,
  type DashboardUser,
  type PlanningProject,
} from "@/lib/dashboard";
import { fetchReviews, createReview, updateReview, type ReviewRow } from "@/lib/dashboard";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { DensityCycleButton, useKanbanDensity } from "@/components/dashboard/KanbanDensity";
import { OrientationToggle } from "@/components/dashboard/OrientationToggle";
import {
  useKanbanOrientation,
  type KanbanOrientation,
} from "@/components/dashboard/KanbanOrientation";

import { useCurrentDashboardUser } from "@/lib/auth";
import {
  ensureDefaultMonthlyLanes,
  dedupeMonthlyLanes,
  isMonthlyLaneTitle,
  monthlyTitleToDateISO,
  monthlyLaneTitle,
} from "@/lib/dashboard";

import { Eye, Download } from "lucide-react";
import { exportLaneCardsToExcel } from "@/lib/export-projects";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import {
  sumLaneEstimatedHours,
  formatHoursCompact,
  isOverCapacity,
  getCapacityExcess,
} from "@/lib/kanban-capacity";
import { fetchUserCapacity, upsertUserCapacity, type UserCapacity } from "@/lib/user-capacity";
import {
  fetchBoardAntecedence,
  fetchAllBoardAntecedences,
  upsertBoardAntecedence,
  calculatePositioningDate,
} from "@/lib/board-antecedence";
import { fetchHiddenAssignees } from "@/lib/board-visibility";
import { reallocateBoardCardsForAntecedence, targetLaneTitleFor } from "@/lib/projects";
import {
  ensureSuspendedLane,
  sendProjectToDeliveryAllBoards,
  setProjectStatusAllBoards,
  SUSPENDED_LANE_TITLE,
} from "@/lib/project-global-actions";
import { CardActionsContext, CardActionsMenu, type CardActions } from "@/components/dashboard/CardActionsMenu";
import { aggregateWorkedHours, fetchDailyWorkedHours, secondsToHours } from "@/lib/worked-hours";
import { monthTitleToRange } from "@/lib/worked-hours/period";

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

import { supabase } from "@/integrations/supabase/client";
import {
  createManualDemand,
  fetchManualDemands,
  isClientNameSupported,
  moveDemandAssigneeCard,
  type ManualDemandInput,
} from "@/lib/manual-demands";
import { buildDemandBoardCards, type DemandBoardCard } from "@/lib/dashboard-demands";
import {
  collectRunrunitTaskAssignees,
  fetchRunrunitProjectAssigneeId,
  fetchRunrunitTasksByProject,
  filterRunrunitTasksByAssignee,
  resolveRunrunitAssigneeId,
  runrunitTaskStatusLabel,
  runrunitTaskStatusTone,
  type RunrunitTaskStatusTone,
} from "@/lib/runrunit-tasks";
import { DemandCardView } from "@/components/dashboard/DemandCardView";
import { DemandCardDialog } from "@/components/dashboard/DemandCardDialog";
import { WeeklyPlanView } from "@/components/dashboard/WeeklyPlanView";
import { ProjectCardView } from "@/components/dashboard/ProjectCardView";
import { WeeklyWorkedHoursButton } from "@/components/dashboard/WeeklyWorkedHours";
import { CardStatusSelect } from "@/components/dashboard/CardStatusSelect";
import { OnlineUsersIndicator } from "@/components/dashboard/OnlineUsersIndicator";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Central de Planejamento" },
      {
        name: "description",
        content:
          "Central de Planejamento — Kanban interno de acompanhamento dos projetos abertos no Runrun.it.",
      },
    ],
  }),
  component: DashboardPage,
});

const UNASSIGNED = "Sem responsável";
const DIAGNOSTIC_ASSIGNEE = "Laura Fernandes";
const DIAGNOSTIC_CARD_ID = "5cd68712-432b-4fa5-be8f-acd06bbdf84d";
const DIAGNOSTIC_LANE_ID = "68b6406b-36b1-4f84-aa56-edb0d8abedac";

/**
 * Gera rótulos compactos para responsáveis.
 * - Usa primeiro nome quando não há ambiguidade.
 * - Quando há colisão de primeiro nome, adiciona inicial do segundo nome (Camila → Camila P.)
 *   e, se ainda colidir, usa segundo nome completo e assim por diante.
 * - Mantém nome completo em tooltip.
 */
function getCompactAssigneeDisplayNames(assignees: string[]): Map<string, string> {
  const result = new Map<string, string>();
  type Item = { original: string; tokens: string[] };
  const items: Item[] = assignees.map((a) => ({
    original: a,
    tokens: a.trim().split(/\s+/).filter(Boolean),
  }));

  // UNASSIGNED fica com rótulo completo — não entra no agrupamento por primeiro nome
  const toGroup: Item[] = [];
  for (const it of items) {
    if (it.original === UNASSIGNED) {
      result.set(it.original, it.original);
    } else {
      toGroup.push(it);
    }
  }

  const groups = new Map<string, Item[]>();
  for (const it of toGroup) {
    const key = (it.tokens[0] ?? "").toLowerCase();
    const arr = groups.get(key);
    if (arr) arr.push(it);
    else groups.set(key, [it]);
  }

  for (const [, group] of groups) {
    if (group.length === 1) {
      const it = group[0];
      result.set(it.original, it.tokens[0] ?? it.original);
      continue;
    }
    // Candidatos progressivos por nível de desambiguação
    const candidateLists = new Map<string, string[]>();
    for (const it of group) {
      const t = it.tokens;
      const cands: string[] = [];
      cands.push(t[0] ?? "");
      if (t.length >= 2) {
        cands.push(`${t[0]} ${t[1].charAt(0).toUpperCase()}.`);
        cands.push(`${t[0]} ${t[1]}`);
        if (t.length >= 3) {
          cands.push(`${t[0]} ${t[1]} ${t[2].charAt(0).toUpperCase()}.`);
          cands.push(`${t[0]} ${t[1]} ${t[2]}`);
        }
        cands.push(it.original);
      } else {
        cands.push(it.original);
      }
      candidateLists.set(it.original, cands);
    }
    for (const it of group) {
      const cands = candidateLists.get(it.original)!;
      let picked = it.original;
      for (let lvl = 0; lvl < cands.length; lvl++) {
        const cand = cands[lvl];
        let collisions = 0;
        for (const other of group) {
          const otherCands = candidateLists.get(other.original)!;
          const otherCand = otherCands[lvl] ?? otherCands[otherCands.length - 1];
          if (otherCand === cand) collisions++;
        }
        if (collisions === 1) {
          picked = cand;
          break;
        }
      }
      result.set(it.original, picked);
    }
  }

  return result;
}

export type DashboardCard = {
  key: string;
  runrunit_project_id: number;
  assignee_name: string;
  project: DashboardProject;
  card: ProjectCardRow | null;
  lane_id: string | null;
  status: CardStatus;
  position: number;
  internal_note: string | null;
  review_status: string | null;
  review_requested_by: string | null;
  review_requested_to: string | null;
  correction_note: string | null;
  updated_by: string | null;
  updated_at: string | null;
};

type AuditCategory =
  | "Correto"
  | "Lane inexistente"
  | "Responsável divergente"
  | "Sem lane_id com fila disponível"
  | "Sem lane_id sem fila disponível";

type CardAuditEntry = {
  category: AuditCategory;
  card_id: string;
  project_id: number;
  project_name: string | null;
  assignee_name: string;
  lane_id: string | null;
  found_lane: { id: string; assignee_name: string; title: string; position: number } | null;
  resolveCardLane: { id: string; assignee_name: string; title: string; position: number } | null;
  reason: string;
};

type RecoveryCategory =
  | "Coluna de destino comprovada por informação existente"
  | "Possível coluna de destino, mas dependente de confirmação"
  | "Sem informação suficiente para determinar a coluna";

type RecoveryAuditEntry = {
  category: RecoveryCategory;
  card_id: string;
  project_id: number;
  project_name: string | null;
  assignee_name: string;
  lane_id: null;
  desired_delivery_date: string | null;
  created_at_runrunit: string | null;
  last_synced_at: string | null;
  card_updated_at: string | null;
  planning_date: string | null;
  planning_status: string | null;
  planning_detail: string | null;
  planning_updated_at: string | null;
  antecedence_days: number;
  positioning_date: string | null;
  candidate_lane_title: string | null;
  candidate_lane: { id: string; title: string; position: number } | null;
  available_lanes: { id: string; title: string; position: number }[];
  reason: string;
};

const LAURA_VALIDATION_PAIRS = [
  ["0d75cafc-4fa8-4632-891d-89959119decf", "68b6406b-36b1-4f84-aa56-edb0d8abedac"],
  ["348d2cee-c4c3-4f1f-ba22-ce929a3b1bfe", "68b6406b-36b1-4f84-aa56-edb0d8abedac"],
  ["4261918c-e2cc-460f-9ebd-101fd003c923", "68b6406b-36b1-4f84-aa56-edb0d8abedac"],
  ["4aec2cbd-2e81-4131-b755-b44615f31e34", "68b6406b-36b1-4f84-aa56-edb0d8abedac"],
  ["552c7368-1023-41c7-86dc-57922b348777", "07d0b041-9003-4209-b13b-5eaa12b594a8"],
  ["5aba88b3-a55d-4deb-825d-0ccc675311cb", "07d0b041-9003-4209-b13b-5eaa12b594a8"],
  ["654ef944-58d0-439d-ba44-361ac0112bfc", "68b6406b-36b1-4f84-aa56-edb0d8abedac"],
  ["6bcb0fc3-fd5f-4a89-b503-1e0f79ced813", "21c22010-526e-4856-aefd-b9fb1cddcadf"],
  ["6f10ee30-f5fe-4ec4-9e70-74d1e953fb39", "68b6406b-36b1-4f84-aa56-edb0d8abedac"],
  ["7033111f-889b-47fa-8768-a393b0f824ca", "68b6406b-36b1-4f84-aa56-edb0d8abedac"],
  ["77cf0221-c500-4bca-b1b4-bc9dccbc5d64", "68b6406b-36b1-4f84-aa56-edb0d8abedac"],
  ["7a98e9d2-e408-4c52-a82e-18d94d7b7924", "68b6406b-36b1-4f84-aa56-edb0d8abedac"],
  ["811d2244-77bd-4f97-bf76-cdf33de469ad", "68b6406b-36b1-4f84-aa56-edb0d8abedac"],
  ["ae0979e3-96f2-4de9-812c-0f8ee6603563", "21c22010-526e-4856-aefd-b9fb1cddcadf"],
  ["aed78ef2-3620-4322-90ca-f8df556f091c", "07d0b041-9003-4209-b13b-5eaa12b594a8"],
  ["bca47928-8290-48e3-b110-0b64972d4467", "21c22010-526e-4856-aefd-b9fb1cddcadf"],
  ["d03b9025-6f44-4fac-88f8-fc0e4fe1c743", "07d0b041-9003-4209-b13b-5eaa12b594a8"],
  ["d19d4c58-b6f7-4a99-b909-f08333d8428c", "07d0b041-9003-4209-b13b-5eaa12b594a8"],
  ["d71115e6-c7fc-484b-b065-f3633161db5f", "68b6406b-36b1-4f84-aa56-edb0d8abedac"],
  ["d7f835f3-8032-48fc-be53-23b74da6cdc7", "68b6406b-36b1-4f84-aa56-edb0d8abedac"],
  ["e76aff8e-0ca4-4abc-a10a-28ea093180d8", "68b6406b-36b1-4f84-aa56-edb0d8abedac"],
] as const;

const RECOVERY_PAGE_SIZE = 1000;
const RECOVERY_IN_CHUNK_SIZE = 100;

type RecoveryLane = {
  id: string;
  assignee_name: string;
  title: string;
  position: number;
};

type LauraCardRow = {
  id: string;
  runrunit_project_id: number;
  assignee_name: string | null;
  lane_id: string | null;
};

type LauraLaneRow = {
  id: string;
  assignee_name: string;
  title: string;
  position: number;
};

async function fetchAllPagedRows<T>(
  table: string,
  select: string,
  orderColumn: string,
  apply?: (query: any) => any,
): Promise<T[]> {
  const rows: T[] = [];
  let from = 0;
  while (from < 100_000) {
    let query = (supabase as any)
      .from(table)
      .select(select)
      .order(orderColumn, { ascending: true })
      .range(from, from + RECOVERY_PAGE_SIZE - 1);
    if (apply) query = apply(query);
    const { data, error } = await query;
    if (error) throw error;
    const page = (data ?? []) as T[];
    if (page.length === 0) break;
    rows.push(...page);
    from += page.length;
  }
  return rows;
}

async function fetchProjectDesiredDates(projectIds: number[]): Promise<Map<number, string | null>> {
  const projectDates = new Map<number, string | null>();
  const unique = [...new Set(projectIds)];
  for (let from = 0; from < unique.length; from += RECOVERY_IN_CHUNK_SIZE) {
    const { data, error } = await (supabase as any)
      .from("runrunit_projects")
      .select("runrunit_project_id,desired_delivery_date")
      .in("runrunit_project_id", unique.slice(from, from + RECOVERY_IN_CHUNK_SIZE));
    if (error) throw error;
    for (const project of (data ?? []) as { runrunit_project_id: number; desired_delivery_date: string | null }[]) {
      projectDates.set(project.runrunit_project_id, project.desired_delivery_date);
    }
  }
  return projectDates;
}

async function fetchCardLaneIdsByIds(ids: string[]): Promise<Map<string, string | null>> {
  const result = new Map<string, string | null>();
  const unique = [...new Set(ids)];
  for (let from = 0; from < unique.length; from += RECOVERY_IN_CHUNK_SIZE) {
    const { data, error } = await (supabase as any)
      .from("dashboard_project_cards")
      .select("id,lane_id")
      .in("id", unique.slice(from, from + RECOVERY_IN_CHUNK_SIZE));
    if (error) throw error;
    for (const row of (data ?? []) as { id: string; lane_id: string | null }[]) {
      result.set(row.id, row.lane_id);
    }
  }
  return result;
}

type LauraValidationRow = {
  card_id: string;
  project_name: string | null;
  desired_delivery_date: string | null;
  current_lane_id: string | null;
  target_lane_id: string;
  card_assignee_name: string | null;
  target_lane_assignee_name: string | null;
  target_lane_title: string | null;
  criteria: {
    card_exists: boolean;
    current_lane_is_null: boolean;
    card_assignee_is_laura: boolean;
    target_lane_exists: boolean;
    target_lane_assignee_is_laura: boolean;
  };
  result: "Elegível" | "Inelegível";
  reason: string | null;
};

type LauraValidationReport = {
  generated_at: string;
  source: "dashboard_project_cards + dashboard_lanes via authenticated application client";
  responsible: "Laura Fernandes";
  pair_count: number;
  eligible_count: number;
  ineligible_count: number;
  rows: LauraValidationRow[];
};

type LauraCorrectionReport = {
  generated_at: string;
  update_fields_sent: ["lane_id"];
  updated_count: number;
  not_updated_count: number;
  stopped_on_error: boolean;
  error: string | null;
  rows: {
    card_id: string;
    final_lane_id: string | null;
    target_lane_id: string;
    target_lane_title: string | null;
    updated: boolean;
  }[];
};

type GlobalRecoveryOutcome =
  | "direcionado"
  | "sem_data"
  | "sem_responsavel"
  | "sem_fila_do_responsavel"
  | "titulo_de_fila_invalido"
  | "sem_coluna"
  | "coluna_ambigua"
  | "não_atualizado";

type GlobalRecoveryReport = {
  generated_at: string;
  update_fields_sent: ["lane_id"];
  initial_without_lane: number;
  protected_cards_skipped: number;
  manual_cards_skipped: number;
  effectively_directed: number;
  kept_without_date: number;
  kept_without_matching_lane: number;
  kept_ambiguous_lane: number;
  kept_without_assignee: number;
  kept_without_assignee_lanes: number;
  kept_invalid_lane_title: number;
  not_updated_or_divergent: number;
  stopped_on_error: boolean;
  error: string | null;
  by_assignee_month: { assignee_name: string; month: string; updated_count: number }[];
  rows: {
    card_id: string;
    project_id: number;
    assignee_name: string | null;
    desired_delivery_date: string | null;
    target_period: string | null;
    target_lane_id: string | null;
    target_lane_title: string | null;
    candidate_lane_ids: string[];
    candidate_lane_titles: string[];
    own_lane_count: number;
    match_reason: LaneMatchReason;
    final_lane_id: string | null;
    outcome: GlobalRecoveryOutcome;
  }[];
};

type GlobalDiagnosticOutcome =
  | "com_data_e_coluna"
  | "sem_data"
  | "sem_responsavel"
  | "sem_fila_do_responsavel"
  | "titulo_de_fila_invalido"
  | "sem_coluna"
  | "coluna_ambigua";

type GlobalDiagnosticRow = {
  card_id: string;
  project_id: number;
  assignee_name: string | null;
  assignee_key: string;
  desired_delivery_date: string | null;
  target_period: string | null;
  target_lane_id: string | null;
  target_lane_title: string | null;
  candidate_lane_ids: string[];
  candidate_lane_titles: string[];
  own_lane_count: number;
  valid_period_lane_count: number;
  match_reason: LaneMatchReason;
  outcome: GlobalDiagnosticOutcome;
};

type GlobalDiagnosticCounts = {
  total: number;
  with_date_and_matching_lane: number;
  without_date: number;
  without_matching_lane: number;
  ambiguous_lane: number;
  without_assignee: number;
  without_assignee_lanes: number;
  invalid_lane_title: number;
};

type GlobalDiagnosticReport = {
  generated_at: string;
  read_only: true;
  source: string;
  initial_without_lane: number;
  with_date_and_matching_lane: number;
  without_date: number;
  without_matching_lane: number;
  ambiguous_lane: number;
  without_assignee: number;
  without_assignee_lanes: number;
  invalid_lane_title: number;
  query_error: string | null;
  by_assignee: (GlobalDiagnosticCounts & { assignee_name: string })[];
  by_period: (GlobalDiagnosticCounts & { period: string })[];
  lane_snapshot: {
    id: string;
    assignee_name: string | null;
    title: string;
    position: number;
    assignee_key: string;
    period: string | null;
  }[];
  rows: GlobalDiagnosticRow[];
};

function diagnosticOutcomeForReason(reason: LaneMatchReason): GlobalDiagnosticOutcome {
  switch (reason) {
    case "match":
      return "com_data_e_coluna";
    case "sem_data":
      return "sem_data";
    case "sem_responsavel":
      return "sem_responsavel";
    case "sem_fila_do_responsavel":
      return "sem_fila_do_responsavel";
    case "titulo_de_fila_invalido":
      return "titulo_de_fila_invalido";
    case "sem_fila_do_mes":
      return "sem_coluna";
    case "ambiguo":
      return "coluna_ambigua";
  }
}

function recoveryOutcomeForReason(reason: LaneMatchReason): GlobalRecoveryOutcome {
  switch (reason) {
    case "match":
      return "não_atualizado";
    case "sem_data":
      return "sem_data";
    case "sem_responsavel":
      return "sem_responsavel";
    case "sem_fila_do_responsavel":
      return "sem_fila_do_responsavel";
    case "titulo_de_fila_invalido":
      return "titulo_de_fila_invalido";
    case "sem_fila_do_mes":
      return "sem_coluna";
    case "ambiguo":
      return "coluna_ambigua";
  }
}

function addDiagnosticCount(
  counts: Map<string, GlobalDiagnosticCounts>,
  key: string,
  reason: LaneMatchReason,
) {
  const current =
    counts.get(key) ??
    {
      total: 0,
      with_date_and_matching_lane: 0,
      without_date: 0,
      without_matching_lane: 0,
      ambiguous_lane: 0,
      without_assignee: 0,
      without_assignee_lanes: 0,
      invalid_lane_title: 0,
    };
  current.total += 1;
  if (reason === "match") current.with_date_and_matching_lane += 1;
  if (reason === "sem_data") current.without_date += 1;
  if (reason === "sem_fila_do_mes") current.without_matching_lane += 1;
  if (reason === "ambiguo") current.ambiguous_lane += 1;
  if (reason === "sem_responsavel") current.without_assignee += 1;
  if (reason === "sem_fila_do_responsavel") current.without_assignee_lanes += 1;
  if (reason === "titulo_de_fila_invalido") current.invalid_lane_title += 1;
  counts.set(key, current);
}

function KanbanAuditPanel({
  cards,
  lanes,
  projects,
  planningProjects,
  antecedences,
  cardsError,
  lanesError,
  projectsError,
  planningError,
  qc,
}: {
  cards: ProjectCardRow[];
  lanes: Lane[];
  projects: DashboardProject[];
  planningProjects: PlanningProject[];
  antecedences: Map<string, number>;
  cardsError: unknown;
  lanesError: unknown;
  projectsError: unknown;
  planningError: unknown;
  qc: ReturnType<typeof useQueryClient>;
}) {
  const [copied, setCopied] = useState(false);
  const [recoveryCopied, setRecoveryCopied] = useState(false);
  const [lauraValidation, setLauraValidation] = useState<LauraValidationReport | null>(null);
  const [lauraValidationLoading, setLauraValidationLoading] = useState(false);
  const [lauraValidationError, setLauraValidationError] = useState<string | null>(null);
  const [lauraValidationCopied, setLauraValidationCopied] = useState(false);
  const [lauraCorrection, setLauraCorrection] = useState<LauraCorrectionReport | null>(null);
  const [lauraCorrectionLoading, setLauraCorrectionLoading] = useState(false);
  const [globalRecovery, setGlobalRecovery] = useState<GlobalRecoveryReport | null>(null);
  const [globalRecoveryLoading, setGlobalRecoveryLoading] = useState(false);
  const [globalDiagnostic, setGlobalDiagnostic] = useState<GlobalDiagnosticReport | null>(null);
  const [globalDiagnosticLoading, setGlobalDiagnosticLoading] = useState(false);
  const [globalDiagnosticCopied, setGlobalDiagnosticCopied] = useState(false);
  const audit = useMemo(() => {
    const projectNameById = new Map<number, string>();
    for (const project of projects) {
      if (!projectNameById.has(project.runrunit_project_id)) {
        projectNameById.set(project.runrunit_project_id, project.project_name);
      }
    }
    const laneById = new Map(lanes.map((lane) => [lane.id, lane]));
    const entries: CardAuditEntry[] = [];
    for (const card of cards) {
      const foundLane = card.lane_id ? laneById.get(card.lane_id) ?? null : null;
      const resolvedLane = resolveCardLane(card, lanes, card.assignee_name);
      let category: AuditCategory;
      let reason: string;
      if (card.lane_id && !foundLane) {
        category = "Lane inexistente";
        reason = "lane_id persistido não foi encontrado em dashboard_lanes";
      } else if (foundLane && !sameAssigneeName(foundLane.assignee_name, card.assignee_name)) {
        category = "Responsável divergente";
        reason = "responsável da fila diverge do responsável do cartão";
      } else if (!card.lane_id) {
        const hasCompatibleLane = lanes.some((lane) => laneBelongsToAssignee(lane, card.assignee_name));
        category = hasCompatibleLane
          ? "Sem lane_id com fila disponível"
          : "Sem lane_id sem fila disponível";
        reason = hasCompatibleLane
          ? "não há associação persistida, embora exista fila compatível"
          : "não há associação persistida nem fila compatível";
      } else {
        category = "Correto";
        reason = "lane_id existe e pertence ao responsável do cartão";
      }
      entries.push({
        category,
        card_id: card.id,
        project_id: card.runrunit_project_id,
        project_name: projectNameById.get(card.runrunit_project_id) ?? null,
        assignee_name: card.assignee_name,
        lane_id: card.lane_id,
        found_lane: foundLane,
        resolveCardLane: resolvedLane,
        reason,
      });
    }
    const counts = entries.reduce<Record<AuditCategory, number>>(
      (result, entry) => {
        result[entry.category] += 1;
        return result;
      },
      {
        Correto: 0,
        "Lane inexistente": 0,
        "Responsável divergente": 0,
        "Sem lane_id com fila disponível": 0,
        "Sem lane_id sem fila disponível": 0,
      },
    );
    return { entries, counts };
  }, [cards, lanes, projects]);

  const diagnostic = {
    generated_at: new Date().toISOString(),
    total_cards: cards.length,
    total_lanes: lanes.length,
    categories: Object.fromEntries(
      Object.entries(audit.counts).map(([category, count]) => [
        category,
        { count, percentage: cards.length ? Number(((count / cards.length) * 100).toFixed(2)) : 0 },
      ]),
    ),
    query_errors: { cards: cardsError, lanes: lanesError, projects: projectsError },
    inconsistent_cards: audit.entries.filter((entry) => entry.category !== "Correto"),
    all_cards: audit.entries,
  };

  const recoveryAudit = useMemo(() => {
    const projectsById = new Map<number, DashboardProject>();
    for (const project of projects) {
      if (!projectsById.has(project.runrunit_project_id)) projectsById.set(project.runrunit_project_id, project);
    }
    const planningById = new Map<number, PlanningProject>();
    for (const project of planningProjects) {
      if (!planningById.has(project.runrunit_project_id)) planningById.set(project.runrunit_project_id, project);
    }
    const entries: RecoveryAuditEntry[] = [];
    for (const card of cards.filter((item) => !item.lane_id)) {
      const project = projectsById.get(card.runrunit_project_id) ?? null;
      const planning = planningById.get(card.runrunit_project_id) ?? null;
      const availableLanes = lanes
        .filter((lane) => laneBelongsToAssignee(lane, card.assignee_name))
        .map((lane) => ({ id: lane.id, title: lane.title, position: lane.position }));
      const normalizedAssignee = normalizeAssigneeName(card.assignee_name);
      const antecedenceDays = Array.from(antecedences.entries()).find(
        ([name]) => normalizeAssigneeName(name) === normalizedAssignee,
      )?.[1] ?? 0;
      const desired = project?.desired_delivery_date ?? planning?.desired_delivery_date ?? null;
      const positioningDate = desired ? calculatePositioningDate(desired, antecedenceDays) : null;
      const candidateLaneTitle = positioningDate ? monthlyLaneTitle(positioningDate) : null;
      const candidateLane = candidateLaneTitle
        ? availableLanes.find((lane) => lane.title.trim().toLowerCase() === candidateLaneTitle.toLowerCase()) ?? null
        : null;
      const planningDate = planning?.planning_date ?? null;
      const planningLaneTitle = planningDate ? monthlyLaneTitle(planningDate) : null;
      const planningLane = planningLaneTitle
        ? availableLanes.find((lane) => lane.title.trim().toLowerCase() === planningLaneTitle.toLowerCase()) ?? null
        : null;
      const category: RecoveryCategory = planningLane || candidateLane
          ? "Possível coluna de destino, mas dependente de confirmação"
          : "Sem informação suficiente para determinar a coluna";
      const reason = planningLane
        ? `planning_date=${planningDate} coincide com ${planningLane.title}, mas o planejamento semanal é independente da associação Kanban; requer confirmação`
        : candidateLane
          ? `desired_delivery_date=${desired} com antecedência de ${antecedenceDays} dias aponta para ${candidateLane.title}; requer confirmação`
          : "não existe data de planejamento confirmada nem candidato mensal resolvível";
      entries.push({
        category,
        card_id: card.id,
        project_id: card.runrunit_project_id,
        project_name: project?.project_name ?? null,
        assignee_name: card.assignee_name,
        lane_id: null,
        desired_delivery_date: desired,
        created_at_runrunit: project?.created_at_runrunit ?? null,
        last_synced_at: project?.last_synced_at ?? null,
        card_updated_at: card.updated_at ?? null,
        planning_date: planningDate,
        planning_status: planning?.planning_status ?? null,
        planning_detail: planning?.detail ?? null,
        planning_updated_at: planning?.planning_updated_at ?? null,
        antecedence_days: antecedenceDays,
        positioning_date: positioningDate,
        candidate_lane_title: candidateLaneTitle,
        candidate_lane: candidateLane,
        available_lanes: availableLanes,
        reason,
      });
    }
    const counts = entries.reduce<Record<RecoveryCategory, number>>(
      (result, entry) => {
        result[entry.category] += 1;
        return result;
      },
      {
        "Coluna de destino comprovada por informação existente": 0,
        "Possível coluna de destino, mas dependente de confirmação": 0,
        "Sem informação suficiente para determinar a coluna": 0,
      },
    );
    return { entries, counts };
  }, [cards, lanes, projects, planningProjects, antecedences]);

  const recoveryDiagnostic = {
    generated_at: new Date().toISOString(),
    total_cards_without_lane_id: recoveryAudit.entries.length,
    query_error: planningError,
    categories: recoveryAudit.counts,
    cards: recoveryAudit.entries,
  };

  const copyAudit = async () => {
    const text = JSON.stringify(diagnostic, null, 2);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        textarea.remove();
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch (error) {
      console.error("[KANBAN-AUDIT] copy failed", error);
    }
  };

  const copyRecoveryAudit = async () => {
    const text = JSON.stringify(recoveryDiagnostic, null, 2);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        textarea.remove();
      }
      setRecoveryCopied(true);
      window.setTimeout(() => setRecoveryCopied(false), 2500);
    } catch (error) {
      console.error("[KANBAN-AUDIT] recovery copy failed", error);
    }
  };

  const validateLauraCards = async () => {
    setLauraValidationLoading(true);
    setLauraValidationError(null);
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!sessionData.session) throw new Error("Nenhuma sessão autenticada ativa no Preview.");

      const cardIds = LAURA_VALIDATION_PAIRS.map(([cardId]) => cardId);
      const targetLaneIds = [...new Set<string>(LAURA_VALIDATION_PAIRS.map(([, laneId]) => laneId))];
      const [{ data: cardRows, error: cardsError }, { data: laneRows, error: lanesError }] = await Promise.all([
        (supabase as any)
          .from("dashboard_project_cards")
          .select("id,runrunit_project_id,assignee_name,lane_id")
          .in("id", cardIds),
        (supabase as any)
          .from("dashboard_lanes")
          .select("id,assignee_name,title,position")
          .in("id", targetLaneIds),
      ]);
      if (cardsError) throw cardsError;
      if (lanesError) throw lanesError;

      const cardsById = new Map<string, LauraCardRow>(
        ((cardRows ?? []) as LauraCardRow[]).map((row) => [row.id, row]),
      );
      const lanesById = new Map<string, LauraLaneRow>(
        ((laneRows ?? []) as LauraLaneRow[]).map((row) => [row.id, row]),
      );
      const projectsByKey = new Map(
        projects.map((project) => [
          `${project.runrunit_project_id}::${normalizeAssigneeName(project.assignee_name)}`,
          project,
        ]),
      );
      const rows: LauraValidationRow[] = LAURA_VALIDATION_PAIRS.map(([cardId, targetLaneId]) => {
        const card = cardsById.get(cardId);
        const targetLane = lanesById.get(targetLaneId);
        const project = card
          ? projectsByKey.get(`${card.runrunit_project_id}::${normalizeAssigneeName(card.assignee_name)}`)
          : undefined;
        const criteria = {
          card_exists: !!card,
          current_lane_is_null: !!card && card.lane_id === null,
          card_assignee_is_laura: !!card && sameAssigneeName(card.assignee_name, "Laura Fernandes"),
          target_lane_exists: !!targetLane,
          target_lane_assignee_is_laura:
            !!targetLane && sameAssigneeName(targetLane.assignee_name, "Laura Fernandes"),
        };
        const failed = Object.entries(criteria)
          .filter(([, passed]) => !passed)
          .map(([name]) => name);
        return {
          card_id: cardId,
          project_name: project?.project_name ?? null,
          desired_delivery_date: project?.desired_delivery_date ?? null,
          current_lane_id: card?.lane_id ?? null,
          target_lane_id: targetLaneId,
          card_assignee_name: card?.assignee_name ?? null,
          target_lane_assignee_name: targetLane?.assignee_name ?? null,
          target_lane_title: targetLane?.title ?? null,
          criteria,
          result: failed.length === 0 ? "Elegível" : "Inelegível",
          reason: failed.length ? `Critérios não atendidos: ${failed.join(", ")}` : null,
        };
      });
      setLauraValidation({
        generated_at: new Date().toISOString(),
        source: "dashboard_project_cards + dashboard_lanes via authenticated application client",
        responsible: "Laura Fernandes",
        pair_count: rows.length,
        eligible_count: rows.filter((row) => row.result === "Elegível").length,
        ineligible_count: rows.filter((row) => row.result === "Inelegível").length,
        rows,
      });
    } catch (error) {
      setLauraValidationError(error instanceof Error ? error.message : String(error));
      setLauraValidation(null);
    } finally {
      setLauraValidationLoading(false);
    }
  };

  const copyLauraValidation = async () => {
    if (!lauraValidation) return;
    const text = JSON.stringify(lauraValidation, null, 2);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        textarea.remove();
      }
      setLauraValidationCopied(true);
      window.setTimeout(() => setLauraValidationCopied(false), 2500);
    } catch (error) {
      console.error("[KANBAN-AUDIT] Laura validation copy failed", error);
    }
  };

  const correctLauraCards = async () => {
    if (!lauraValidation || lauraValidation.rows.length !== LAURA_VALIDATION_PAIRS.length) return;
    if (lauraValidation.rows.some((row) => row.result !== "Elegível")) {
      setLauraCorrection({
        generated_at: new Date().toISOString(),
        update_fields_sent: ["lane_id"],
        updated_count: 0,
        not_updated_count: LAURA_VALIDATION_PAIRS.length,
        stopped_on_error: true,
        error: "Correção interrompida: a validação autenticada contém cards inelegíveis.",
        rows: lauraValidation.rows.map((row) => ({
          card_id: row.card_id,
          final_lane_id: row.current_lane_id,
          target_lane_id: row.target_lane_id,
          target_lane_title: row.target_lane_title,
          updated: false,
        })),
      });
      return;
    }

    setLauraCorrectionLoading(true);
    setLauraCorrection(null);
    const targetTitleById = new Map(lauraValidation.rows.map((row) => [row.target_lane_id, row.target_lane_title]));
    const updatedIds = new Set<string>();
    let stoppedOnError = false;
    let errorMessage: string | null = null;
    try {
      const groups = new Map<string, string[]>();
      for (const [cardId, targetLaneId] of LAURA_VALIDATION_PAIRS) {
        const ids = groups.get(targetLaneId) ?? [];
        ids.push(cardId);
        groups.set(targetLaneId, ids);
      }

      for (const [targetLaneId, cardIds] of groups) {
        const { data, error } = await (supabase as any)
          .from("dashboard_project_cards")
          .update({ lane_id: targetLaneId })
          .in("id", cardIds)
          .is("lane_id", null)
          .select("id,lane_id");
        if (error) {
          stoppedOnError = true;
          errorMessage = error.message ?? String(error);
          break;
        }
        const returned = (data ?? []) as { id: string; lane_id: string | null }[];
        if (returned.length !== cardIds.length || returned.some((row) => row.lane_id !== targetLaneId)) {
          stoppedOnError = true;
          errorMessage = `Divergência no grupo ${targetLaneId}: esperados ${cardIds.length}, confirmados ${returned.length}.`;
          for (const row of returned) {
            if (row.lane_id === targetLaneId) updatedIds.add(row.id);
          }
          break;
        }
        for (const row of returned) updatedIds.add(row.id);
      }

      const { data: finalCards, error: finalError } = await (supabase as any)
        .from("dashboard_project_cards")
        .select("id,lane_id")
        .in("id", LAURA_VALIDATION_PAIRS.map(([cardId]) => cardId));
      if (finalError) {
        stoppedOnError = true;
        errorMessage = errorMessage ?? finalError.message ?? String(finalError);
      }
      const finalById = new Map<string, { id: string; lane_id: string | null }>(
        ((finalCards ?? []) as { id: string; lane_id: string | null }[]).map((row) => [row.id, row]),
      );
      setLauraCorrection({
        generated_at: new Date().toISOString(),
        update_fields_sent: ["lane_id"],
        updated_count: updatedIds.size,
        not_updated_count: LAURA_VALIDATION_PAIRS.length - updatedIds.size,
        stopped_on_error: stoppedOnError,
        error: errorMessage,
        rows: LAURA_VALIDATION_PAIRS.map(([cardId, targetLaneId]) => ({
          card_id: cardId,
          final_lane_id: finalById.get(cardId)?.lane_id ?? null,
          target_lane_id: targetLaneId,
          target_lane_title: targetTitleById.get(targetLaneId) ?? null,
          updated: updatedIds.has(cardId),
        })),
      });
    } catch (error) {
      setLauraCorrection({
        generated_at: new Date().toISOString(),
        update_fields_sent: ["lane_id"],
        updated_count: updatedIds.size,
        not_updated_count: LAURA_VALIDATION_PAIRS.length - updatedIds.size,
        stopped_on_error: true,
        error: error instanceof Error ? error.message : String(error),
        rows: LAURA_VALIDATION_PAIRS.map(([cardId, targetLaneId]) => ({
          card_id: cardId,
          final_lane_id: null,
          target_lane_id: targetLaneId,
          target_lane_title: targetTitleById.get(targetLaneId) ?? null,
          updated: updatedIds.has(cardId),
        })),
      });
    } finally {
      setLauraCorrectionLoading(false);
    }
  };

  const diagnoseUnassignedCards = async () => {
    setGlobalDiagnosticLoading(true);
    setGlobalDiagnostic(null);
    let initialWithoutLane = 0;
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!sessionData.session) throw new Error("Nenhuma sessão autenticada ativa no Preview.");

      const initialCards = await fetchAllPagedRows<{
        id: string;
        runrunit_project_id: number;
        assignee_name: string | null;
        lane_id: string | null;
      }>("dashboard_project_cards", "id,runrunit_project_id,assignee_name,lane_id", "id", (query) =>
        query.is("lane_id", null),
      );
      initialWithoutLane = initialCards.length;

      const laneRows = await fetchAllPagedRows<RecoveryLane>(
        "dashboard_lanes",
        "id,assignee_name,title,position",
        "id",
      );
      const laneIndex = buildLanePeriodIndex(laneRows);
      const projectDates = await fetchProjectDesiredDates(
        initialCards.map((card) => card.runrunit_project_id),
      );

      const rows: GlobalDiagnosticRow[] = initialCards.map((card) => {
        const desired = projectDates.get(card.runrunit_project_id) ?? null;
        const match = findLaneForCard(
          {
            assignee_name: card.assignee_name,
            desired_delivery_date: desired,
          },
          laneIndex,
        );
        return {
          card_id: card.id,
          project_id: card.runrunit_project_id,
          assignee_name: card.assignee_name,
          assignee_key: match.assigneeKey,
          desired_delivery_date: desired,
          target_period: match.periodKey,
          target_lane_id: match.lane?.id ?? null,
          target_lane_title: match.lane?.title ?? null,
          candidate_lane_ids: match.candidates.map((lane) => lane.id),
          candidate_lane_titles: match.candidates.map((lane) => lane.title),
          own_lane_count: match.ownLaneCount,
          valid_period_lane_count: match.validPeriodLaneCount,
          match_reason: match.reason,
          outcome: diagnosticOutcomeForReason(match.reason),
        };
      });

      const byAssignee = new Map<string, GlobalDiagnosticCounts>();
      const byPeriod = new Map<string, GlobalDiagnosticCounts>();
      for (const row of rows) {
        const assigneeLabel = row.assignee_name ?? "Sem responsável";
        addDiagnosticCount(byAssignee, assigneeLabel, row.match_reason);
        addDiagnosticCount(byPeriod, row.target_period ?? "sem_periodo", row.match_reason);
      }

      const laneSnapshot = laneIndex.entries.map((entry) => ({
        id: entry.lane.id,
        assignee_name: entry.lane.assignee_name,
        title: entry.lane.title,
        position: entry.lane.position,
        assignee_key: entry.assigneeKey,
        period: entry.periodKey,
      }));

      const countReason = (reason: LaneMatchReason) =>
        rows.filter((row) => row.match_reason === reason).length;

      setGlobalDiagnostic({
        generated_at: new Date().toISOString(),
        read_only: true,
        source:
          "dashboard_project_cards + runrunit_projects + dashboard_lanes via authenticated application client",
        initial_without_lane: initialWithoutLane,
        with_date_and_matching_lane: countReason("match"),
        without_date: countReason("sem_data"),
        without_matching_lane: countReason("sem_fila_do_mes"),
        ambiguous_lane: countReason("ambiguo"),
        without_assignee: countReason("sem_responsavel"),
        without_assignee_lanes: countReason("sem_fila_do_responsavel"),
        invalid_lane_title: countReason("titulo_de_fila_invalido"),
        query_error: null,
        by_assignee: [...byAssignee.entries()]
          .map(([assignee_name, counts]) => ({ assignee_name, ...counts }))
          .sort(
            (a, b) =>
              b.total - a.total ||
              a.assignee_name.localeCompare(b.assignee_name, "pt-BR"),
          ),
        by_period: [...byPeriod.entries()]
          .map(([period, counts]) => ({ period, ...counts }))
          .sort((a, b) => a.period.localeCompare(b.period, "pt-BR")),
        lane_snapshot: laneSnapshot,
        rows,
      });
    } catch (error) {
      setGlobalDiagnostic({
        generated_at: new Date().toISOString(),
        read_only: true,
        source:
          "dashboard_project_cards + runrunit_projects + dashboard_lanes via authenticated application client",
        initial_without_lane: initialWithoutLane,
        with_date_and_matching_lane: 0,
        without_date: 0,
        without_matching_lane: 0,
        ambiguous_lane: 0,
        without_assignee: 0,
        without_assignee_lanes: 0,
        invalid_lane_title: 0,
        query_error: error instanceof Error ? error.message : String(error),
        by_assignee: [],
        by_period: [],
        lane_snapshot: [],
        rows: [],
      });
    } finally {
      setGlobalDiagnosticLoading(false);
    }
  };

  const copyGlobalDiagnostic = async () => {
    if (!globalDiagnostic) return;
    const text = JSON.stringify(globalDiagnostic, null, 2);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        textarea.remove();
      }
      setGlobalDiagnosticCopied(true);
      window.setTimeout(() => setGlobalDiagnosticCopied(false), 2500);
    } catch (error) {
      console.error("[KANBAN-AUDIT] global diagnostic copy failed", error);
    }
  };

  const recoverAllUnassignedCards = async () => {
    setGlobalRecoveryLoading(true);
    setGlobalRecovery(null);
    let initialWithoutLane = 0;
    let protectedCardsSkipped = 0;
    let manualCardsSkipped = 0;
    let stoppedOnError = false;
    let errorMessage: string | null = null;
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!sessionData.session) throw new Error("Nenhuma sessão autenticada ativa no Preview.");

      const protectedCardIds = new Set<string>(LAURA_VALIDATION_PAIRS.map(([cardId]) => cardId));
      const allInitialCards = await fetchAllPagedRows<{
        id: string;
        runrunit_project_id: number;
        assignee_name: string | null;
        lane_id: string | null;
        manually_positioned: boolean | null;
        manually_positioned_at: string | null;
      }>(
        "dashboard_project_cards",
        "id,runrunit_project_id,assignee_name,lane_id,manually_positioned,manually_positioned_at",
        "id",
        (query) => query.is("lane_id", null),
      );
      initialWithoutLane = allInitialCards.length;
      protectedCardsSkipped = allInitialCards.filter((card) =>
        protectedCardIds.has(card.id),
      ).length;
      const initialCards = allInitialCards.filter(
        (card) =>
          !protectedCardIds.has(card.id) &&
          card.manually_positioned !== true &&
          !card.manually_positioned_at,
      );
      manualCardsSkipped = allInitialCards.filter(
        (card) =>
          !protectedCardIds.has(card.id) &&
          (card.manually_positioned === true || !!card.manually_positioned_at),
      ).length;

      const laneRows = await fetchAllPagedRows<RecoveryLane>(
        "dashboard_lanes",
        "id,assignee_name,title,position",
        "id",
      );
      const laneIndex = buildLanePeriodIndex(laneRows);
      const projectDates = await fetchProjectDesiredDates(
        initialCards.map((card) => card.runrunit_project_id),
      );

      const planned = initialCards.map((card) => {
        const desired = projectDates.get(card.runrunit_project_id) ?? null;
        const match = findLaneForCard(
          {
            assignee_name: card.assignee_name,
            desired_delivery_date: desired,
          },
          laneIndex,
        );
        return { card, desired, match };
      });

      const rows = planned.map((item) => ({
        card_id: item.card.id,
        project_id: item.card.runrunit_project_id,
        assignee_name: item.card.assignee_name,
        desired_delivery_date: item.desired,
        target_period: item.match.periodKey,
        target_lane_id: item.match.lane?.id ?? null,
        target_lane_title: item.match.lane?.title ?? null,
        candidate_lane_ids: item.match.candidates.map((lane) => lane.id),
        candidate_lane_titles: item.match.candidates.map((lane) => lane.title),
        own_lane_count: item.match.ownLaneCount,
        match_reason: item.match.reason,
        final_lane_id: null,
        outcome: recoveryOutcomeForReason(item.match.reason),
      } as GlobalRecoveryReport["rows"][number]));

      const groups = new Map<string, string[]>();
      for (const item of planned) {
        if (item.match.reason === "match" && item.match.lane) {
          const ids = groups.get(item.match.lane.id) ?? [];
          ids.push(item.card.id);
          groups.set(item.match.lane.id, ids);
        }
      }

      for (const [targetLaneId, cardIds] of groups) {
        for (let from = 0; from < cardIds.length; from += RECOVERY_IN_CHUNK_SIZE) {
          const chunk = cardIds.slice(from, from + RECOVERY_IN_CHUNK_SIZE);
          const { error } = await (supabase as any)
            .from("dashboard_project_cards")
            .update({ lane_id: targetLaneId })
            .in("id", chunk)
            .is("lane_id", null);
          if (error) {
            stoppedOnError = true;
            errorMessage = error.message ?? String(error);
            break;
          }
        }
        if (stoppedOnError) break;
      }

      const finalById = await fetchCardLaneIdsByIds(initialCards.map((card) => card.id));
      const updatedRows = rows.map((row) => {
        const finalLaneId = finalById.get(row.card_id) ?? null;
        const directed = !!row.target_lane_id && finalLaneId === row.target_lane_id;
        return {
          ...row,
          final_lane_id: finalLaneId,
          outcome: directed ? "direcionado" : row.outcome,
        } as GlobalRecoveryReport["rows"][number];
      });
      const byMonth = new Map<string, GlobalRecoveryReport["by_assignee_month"][number]>();
      for (const row of updatedRows) {
        if (row.outcome !== "direcionado" || !row.target_period) continue;
        const key = `${canonicalAssigneeKey(row.assignee_name)}::${row.target_period}`;
        const current = byMonth.get(key) ?? {
          assignee_name: row.assignee_name ?? "Sem responsável",
          month: row.target_period,
          updated_count: 0,
        };
        current.updated_count += 1;
        byMonth.set(key, current);
      }
      setGlobalRecovery({
        generated_at: new Date().toISOString(),
        update_fields_sent: ["lane_id"],
        initial_without_lane: initialWithoutLane,
        protected_cards_skipped: protectedCardsSkipped,
        manual_cards_skipped: manualCardsSkipped,
        effectively_directed: updatedRows.filter((row) => row.outcome === "direcionado").length,
        kept_without_date: updatedRows.filter((row) => row.outcome === "sem_data").length,
        kept_without_matching_lane: updatedRows.filter((row) => row.outcome === "sem_coluna").length,
        kept_ambiguous_lane: updatedRows.filter((row) => row.outcome === "coluna_ambigua").length,
        kept_without_assignee: updatedRows.filter((row) => row.outcome === "sem_responsavel").length,
        kept_without_assignee_lanes: updatedRows.filter(
          (row) => row.outcome === "sem_fila_do_responsavel",
        ).length,
        kept_invalid_lane_title: updatedRows.filter(
          (row) => row.outcome === "titulo_de_fila_invalido",
        ).length,
        not_updated_or_divergent: updatedRows.filter((row) => row.outcome === "não_atualizado").length,
        stopped_on_error: stoppedOnError,
        error: errorMessage,
        by_assignee_month: [...byMonth.values()],
        rows: updatedRows,
      });
      await Promise.allSettled([
        qc.invalidateQueries({ queryKey: ["dashboard", "cards"] }),
        qc.invalidateQueries({ queryKey: ["dashboard", "projects"] }),
      ]);
    } catch (error) {
      setGlobalRecovery({
        generated_at: new Date().toISOString(),
        update_fields_sent: ["lane_id"],
        initial_without_lane: initialWithoutLane,
        protected_cards_skipped: protectedCardsSkipped,
        manual_cards_skipped: manualCardsSkipped,
        effectively_directed: 0,
        kept_without_date: 0,
        kept_without_matching_lane: 0,
        kept_ambiguous_lane: 0,
        kept_without_assignee: 0,
        kept_without_assignee_lanes: 0,
        kept_invalid_lane_title: 0,
        not_updated_or_divergent: 0,
        stopped_on_error: true,
        error: error instanceof Error ? error.message : String(error),
        by_assignee_month: [],
        rows: [],
      });
    } finally {
      setGlobalRecoveryLoading(false);
    }
  };

  return (
    <details className="fixed bottom-3 left-3 z-[70] max-h-[82vh] w-[min(96vw,760px)] overflow-auto rounded-md border border-blue-500/60 bg-background/95 p-3 text-[11px] shadow-xl backdrop-blur-sm">
      <summary className="cursor-pointer font-semibold text-blue-700">
        [AUDITORIA TEMPORÁRIA] Associação de cartões às filas
      </summary>
      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          onClick={copyAudit}
          className="rounded bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1"
        >
          Copiar auditoria completa
        </button>
        {copied && <span className="font-semibold text-green-700" role="status">Auditoria copiada!</span>}
      </div>
      <details className="mt-3 rounded border border-blue-500/30 p-2">
        <summary className="cursor-pointer font-semibold text-blue-700">
          Recuperação de associação dos cartões sem lane_id ({recoveryAudit.entries.length})
        </summary>
        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            onClick={copyRecoveryAudit}
            className="rounded bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1"
          >
            Copiar recuperação completa
          </button>
          {recoveryCopied && <span className="font-semibold text-green-700" role="status">Recuperação copiada!</span>}
        </div>
        <div className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-3">
          <span>Comprovados: {recoveryAudit.counts["Coluna de destino comprovada por informação existente"]}</span>
          <span>Possíveis: {recoveryAudit.counts["Possível coluna de destino, mas dependente de confirmação"]}</span>
          <span>Insuficientes: {recoveryAudit.counts["Sem informação suficiente para determinar a coluna"]}</span>
        </div>
        <pre className="mt-2 max-h-[55vh] overflow-auto whitespace-pre-wrap break-words font-mono">
          {JSON.stringify(recoveryDiagnostic, null, 2)}
        </pre>
      </details>
      <details className="mt-3 rounded border border-amber-500/30 p-2">
        <summary className="cursor-pointer font-semibold text-amber-700">
          Validação dos 21 cards da Laura
        </summary>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={validateLauraCards}
            disabled={lauraValidationLoading}
            className="rounded bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-amber-700 disabled:cursor-wait disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-1"
          >
            {lauraValidationLoading ? "Validando…" : "Validar 21 cards da Laura"}
          </button>
          {lauraValidation && (
            <button
              type="button"
              onClick={copyLauraValidation}
              className="rounded bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-900 shadow-sm transition hover:bg-amber-200 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-1"
            >
              Copiar validação JSON
            </button>
          )}
          {lauraValidation && lauraValidation.rows.every((row) => row.result === "Elegível") && (
            <button
              type="button"
              onClick={correctLauraCards}
              disabled={lauraCorrectionLoading}
              className="rounded bg-red-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-wait disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-1"
            >
              {lauraCorrectionLoading ? "Corrigindo…" : "Corrigir 21 cards da Laura"}
            </button>
          )}
          {lauraValidationCopied && <span className="font-semibold text-green-700" role="status">Validação copiada!</span>}
        </div>
        {lauraValidationError && <p className="mt-2 text-red-700">Falha na validação: {lauraValidationError}</p>}
        {lauraValidation && (
          <>
            <div className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-3">
              <span>Pares: {lauraValidation.pair_count}</span>
              <span>Elegíveis: {lauraValidation.eligible_count}</span>
              <span>Inelegíveis: {lauraValidation.ineligible_count}</span>
            </div>
            <div className="mt-2 max-h-[45vh] overflow-auto rounded border border-amber-500/20">
              <table className="w-full border-collapse text-left font-mono text-[10px]">
                <thead className="sticky top-0 bg-muted">
                  <tr>
                    <th className="p-1">card_id</th>
                    <th className="p-1">lane atual</th>
                    <th className="p-1">target lane</th>
                    <th className="p-1">responsável</th>
                    <th className="p-1">coluna</th>
                    <th className="p-1">resultado</th>
                    <th className="p-1">motivo</th>
                  </tr>
                </thead>
                <tbody>
                  {lauraValidation.rows.map((row) => (
                    <tr key={row.card_id} className="border-t border-border align-top">
                      <td className="p-1">{row.card_id}</td>
                      <td className="p-1">{row.current_lane_id ?? "NULL"}</td>
                      <td className="p-1">{row.target_lane_id}</td>
                      <td className="p-1">{row.card_assignee_name ?? "—"}</td>
                      <td className="p-1">{row.target_lane_title ?? "—"}</td>
                      <td className={row.result === "Elegível" ? "p-1 text-green-700" : "p-1 text-red-700"}>
                        {row.result}
                      </td>
                      <td className="p-1">{row.reason ?? "Todos os critérios atendidos"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {lauraCorrection && (
          <div className="mt-3 rounded border border-red-500/30 p-2">
            <div className="font-semibold text-red-700">
              Correção: {lauraCorrection.updated_count} atualizados, {lauraCorrection.not_updated_count} não atualizados
            </div>
            <div className="mt-1">Campos enviados: {lauraCorrection.update_fields_sent.join(", ")}</div>
            {lauraCorrection.error && <div className="mt-1 text-red-700">Processamento interrompido: {lauraCorrection.error}</div>}
            <pre className="mt-2 max-h-[45vh] overflow-auto whitespace-pre-wrap break-words font-mono">
              {JSON.stringify(lauraCorrection, null, 2)}
            </pre>
          </div>
        )}
        <div className="mt-3 border-t border-amber-500/20 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={diagnoseUnassignedCards}
              disabled={globalDiagnosticLoading}
              className="rounded bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-800 disabled:cursor-wait disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1"
            >
              {globalDiagnosticLoading ? "Diagnosticando…" : "Diagnosticar cards sem lane_id (somente leitura)"}
            </button>
            <span className="text-muted-foreground">não executa UPDATE</span>
          </div>
          {globalDiagnostic && (
            <div className="mt-2 rounded border border-blue-500/30 p-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-blue-700">Diagnóstico somente leitura</span>
                <button
                  type="button"
                  onClick={copyGlobalDiagnostic}
                  className="rounded bg-blue-100 px-3 py-1.5 text-xs font-semibold text-blue-900 shadow-sm transition hover:bg-blue-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1"
                >
                  Copiar diagnóstico JSON
                </button>
                {globalDiagnosticCopied && (
                  <span className="font-semibold text-green-700" role="status">Diagnóstico copiado!</span>
                )}
              </div>
              <div className="mt-1 grid grid-cols-1 gap-1 sm:grid-cols-3">
                <span>Sem lane_id: {globalDiagnostic.initial_without_lane}</span>
                <span>Com data e coluna: {globalDiagnostic.with_date_and_matching_lane}</span>
                <span>Sem data: {globalDiagnostic.without_date}</span>
                <span>Sem coluna correspondente: {globalDiagnostic.without_matching_lane}</span>
                <span>Coluna ambígua (mais de uma): {globalDiagnostic.ambiguous_lane}</span>
                <span>Sem responsável: {globalDiagnostic.without_assignee}</span>
                <span>Sem fila do responsável: {globalDiagnostic.without_assignee_lanes}</span>
                <span>Título de fila inválido: {globalDiagnostic.invalid_lane_title}</span>
                <span>Fila no snapshot: {globalDiagnostic.lane_snapshot.length}</span>
                <span>Somente leitura: {globalDiagnostic.read_only ? "sim" : "não"}</span>
              </div>
              {globalDiagnostic.query_error && (
                <div className="mt-1 text-red-700">Falha na leitura: {globalDiagnostic.query_error}</div>
              )}
              <div className="mt-2 max-h-[35vh] overflow-auto rounded border border-blue-500/20">
                <table className="w-full border-collapse text-left font-mono text-[10px]">
                  <thead className="sticky top-0 bg-muted">
                    <tr>
                      <th className="p-1">responsável</th>
                      <th className="p-1">total</th>
                      <th className="p-1">com data/coluna</th>
                      <th className="p-1">sem data</th>
                      <th className="p-1">sem coluna</th>
                      <th className="p-1">ambígua</th>
                      <th className="p-1">sem resp.</th>
                      <th className="p-1">sem filas</th>
                      <th className="p-1">título inv.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {globalDiagnostic.by_assignee.map((row) => (
                      <tr key={row.assignee_name} className="border-t border-border">
                        <td className="p-1">{row.assignee_name}</td>
                        <td className="p-1">{row.total}</td>
                        <td className="p-1">{row.with_date_and_matching_lane}</td>
                        <td className="p-1">{row.without_date}</td>
                        <td className="p-1">{row.without_matching_lane}</td>
                        <td className="p-1">{row.ambiguous_lane}</td>
                        <td className="p-1">{row.without_assignee}</td>
                        <td className="p-1">{row.without_assignee_lanes}</td>
                        <td className="p-1">{row.invalid_lane_title}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-2 max-h-[35vh] overflow-auto rounded border border-blue-500/20">
                <table className="w-full border-collapse text-left font-mono text-[10px]">
                  <thead className="sticky top-0 bg-muted">
                    <tr>
                      <th className="p-1">período</th>
                      <th className="p-1">total</th>
                      <th className="p-1">com data/coluna</th>
                      <th className="p-1">sem data</th>
                      <th className="p-1">sem coluna</th>
                      <th className="p-1">ambígua</th>
                      <th className="p-1">sem resp.</th>
                      <th className="p-1">sem filas</th>
                      <th className="p-1">título inv.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {globalDiagnostic.by_period.map((row) => (
                      <tr key={row.period} className="border-t border-border">
                        <td className="p-1">{row.period}</td>
                        <td className="p-1">{row.total}</td>
                        <td className="p-1">{row.with_date_and_matching_lane}</td>
                        <td className="p-1">{row.without_date}</td>
                        <td className="p-1">{row.without_matching_lane}</td>
                        <td className="p-1">{row.ambiguous_lane}</td>
                        <td className="p-1">{row.without_assignee}</td>
                        <td className="p-1">{row.without_assignee_lanes}</td>
                        <td className="p-1">{row.invalid_lane_title}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <pre className="mt-2 max-h-[45vh] overflow-auto whitespace-pre-wrap break-words font-mono">
                {JSON.stringify(globalDiagnostic, null, 2)}
              </pre>
            </div>
          )}
        </div>
        <div className="mt-3 border-t border-amber-500/20 pt-3">
          <button
            type="button"
            onClick={recoverAllUnassignedCards}
            disabled={globalRecoveryLoading}
            className="rounded bg-purple-700 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-purple-800 disabled:cursor-wait disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-offset-1"
          >
            {globalRecoveryLoading ? "Recuperando todos…" : "Recuperar todos os cards sem lane_id"}
          </button>
          <span className="ml-2 text-muted-foreground">não cria filas; atualiza somente lane_id</span>
        </div>
        {globalRecovery && (
          <div className="mt-3 rounded border border-purple-500/30 p-2">
            <div className="font-semibold text-purple-700">Resultado da recuperação global</div>
            <div className="mt-1 grid grid-cols-1 gap-1 sm:grid-cols-3">
              <span>Inicialmente sem fila: {globalRecovery.initial_without_lane}</span>
              <span>Protegidos (Laura): {globalRecovery.protected_cards_skipped}</span>
              <span>Manuais preservados: {globalRecovery.manual_cards_skipped}</span>
              <span>Direcionados: {globalRecovery.effectively_directed}</span>
              <span>Sem data: {globalRecovery.kept_without_date}</span>
              <span>Sem coluna correspondente: {globalRecovery.kept_without_matching_lane}</span>
              <span>Coluna ambígua: {globalRecovery.kept_ambiguous_lane}</span>
              <span>Sem responsável: {globalRecovery.kept_without_assignee}</span>
              <span>Sem fila do responsável: {globalRecovery.kept_without_assignee_lanes}</span>
              <span>Título de fila inválido: {globalRecovery.kept_invalid_lane_title}</span>
              <span>Não atualizados/divergentes: {globalRecovery.not_updated_or_divergent}</span>
              <span>Campos enviados: {globalRecovery.update_fields_sent.join(", ")}</span>
            </div>
            {globalRecovery.error && <div className="mt-1 text-red-700">Processamento interrompido: {globalRecovery.error}</div>}
            <pre className="mt-2 max-h-[55vh] overflow-auto whitespace-pre-wrap break-words font-mono">
              {JSON.stringify(globalRecovery, null, 2)}
            </pre>
          </div>
        )}
      </details>
      <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3">
        <span>Total cartões: {cards.length}</span>
        <span>Total filas: {lanes.length}</span>
        <span>Corretos: {audit.counts.Correto}</span>
        <span>Lane inexistente: {audit.counts["Lane inexistente"]}</span>
        <span>Responsável divergente: {audit.counts["Responsável divergente"]}</span>
        <span>Sem lane, fila disponível: {audit.counts["Sem lane_id com fila disponível"]}</span>
        <span>Sem lane, sem fila: {audit.counts["Sem lane_id sem fila disponível"]}</span>
      </div>
      <pre className="mt-2 max-h-[60vh] overflow-auto whitespace-pre-wrap break-words font-mono">
        {JSON.stringify({ ...diagnostic, all_cards: undefined }, null, 2)}
      </pre>
    </details>
  );
}

function DashboardPage() {
  const qc = useQueryClient();
  const { level, me } = useCurrentDashboardUser();
  const readOnly = (level ?? "").toLowerCase() === "comum";
  const isAdmin = (level ?? "").toLowerCase() === "administrador";
  const [cardsComplementaryError, setCardsComplementaryError] = useState<unknown>(null);

  const projectsQ = useQuery({
    queryKey: ["dashboard", "projects"],
    queryFn: fetchDashboardProjects,
    staleTime: 30_000,
  });
  const planningQ = useQuery({
    queryKey: ["dashboard", "planning-projects"],
    queryFn: fetchPlanningProjects,
    staleTime: 30_000,
  });
  const antecedencesQ = useQuery({
    queryKey: ["dashboard", "board-antecedences"],
    queryFn: fetchAllBoardAntecedences,
    staleTime: 30_000,
  });
  const lanesQ = useQuery({
    queryKey: ["dashboard", "lanes"],
    queryFn: fetchLanes,
    staleTime: 30_000,
  });
  const cardsQ = useQuery({
    queryKey: ["dashboard", "cards"],
    queryFn: () => {
      setCardsComplementaryError(null);
      return fetchCards({ onComplementaryError: setCardsComplementaryError });
    },
    staleTime: 30_000,
  });
  const usersQ = useQuery({
    queryKey: ["dashboard", "users"],
    queryFn: fetchDashboardUsers,
    staleTime: 60_000,
  });
  const reviewsQ = useQuery({
    queryKey: ["dashboard", "reviews"],
    queryFn: fetchReviews,
    staleTime: 30_000,
  });
  // Demandas Avulsas: cards derivados em tempo real (nada é gravado como card).
  const demandsQ = useQuery({
    queryKey: ["manual-demands"],
    queryFn: fetchManualDemands,
    staleTime: 30_000,
  });

  // Identidade autenticada usada na autoria dos comentários.
  const commentOwnerUserId = me?.auth_user_id ?? "";
  const [currentUserName, setCurrentUserName] = useState<string>("");
  useEffect(() => {
    const email = me?.email;
    if (!email) {
      setCurrentUserName("");
      return;
    }
    const match = (usersQ.data ?? []).find((u) => u.email === email);
    setCurrentUserName(match?.name ?? email.split("@")[0]);
  }, [usersQ.data, me?.email]);

  const projects = projectsQ.data ?? [];
  const lanes = lanesQ.data ?? [];
  const cards = cardsQ.data ?? [];
  const users = usersQ.data ?? [];
  const reviews = reviewsQ.data ?? [];

  // Cards de Demandas Avulsas visíveis, já resolvidos por responsável e mês.
  const demandCards = useMemo(
    () => buildDemandBoardCards(demandsQ.data ?? [], users),
    [demandsQ.data, users],
  );

  const hiddenAssigneesQ = useQuery({
    queryKey: ["dashboard", "hidden-assignees"],
    queryFn: fetchHiddenAssignees,
    staleTime: 30_000,
  });

  const assignees = useMemo(() => {
    const names = new Map<string, string>();
    const add = (name: string) => {
      const key = name === UNASSIGNED ? UNASSIGNED : normalizeAssigneeName(name);
      if (!names.has(key)) names.set(key, name);
    };
    for (const p of projects) add(p.assignee_name ?? UNASSIGNED);
    for (const d of demandCards) add(d.assigneeName);
    const hidden = hiddenAssigneesQ.data ?? new Set<string>();
    return Array.from(names.values())
      .filter((n) => n === UNASSIGNED || !hidden.has(normalizeAssigneeName(n)))
      .sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [projects, demandCards, hiddenAssigneesQ.data]);

  const [activeAssignee, setActiveAssignee] = useState<string>("");
  const [search, setSearch] = useState<string>("");
  const [isDemandDialogOpen, setIsDemandDialogOpen] = useState(false);
  const [savingManualDemand, setSavingManualDemand] = useState(false);

  // Posição vertical da barra de controles flutuante (reposicionável)
  const [controlsBottom, setControlsBottom] = useState(12);
  const controlsRef = useRef<HTMLDivElement>(null);
  const controlsDragRef = useRef<{ startY: number; startBottom: number } | null>(null);

  // Densidade global do Kanban (controlada na barra flutuante inferior)
  const { density, setDensity, vars: densityVars } = useKanbanDensity();

  // Orientação das filas (vertical = padrão; horizontal = raias em linhas)
  const { orientation, setOrientation } = useKanbanOrientation();

  // Nomes compactos + contadores por responsável (para a barra inferior)
  const assigneeCounts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const a of assignees) {
      const ids = new Set(
        projects
           .filter((p) => sameAssigneeName(p.assignee_name ?? UNASSIGNED, a))
          .map((p) => p.runrunit_project_id),
      );
      m[a] = ids.size;
    }
    return m;
  }, [assignees, projects]);

  const compactNames = useMemo(() => getCompactAssigneeDisplayNames(assignees), [assignees]);

  // ---- Controle de rolagem horizontal do seletor de responsáveis (barra inferior) ----
  const assigneeScrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateAssigneeEdges = useCallback(() => {
    const el = assigneeScrollRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setCanScrollLeft(el.scrollLeft > 2);
    setCanScrollRight(el.scrollLeft < max - 2);
  }, []);

  useEffect(() => {
    const el = assigneeScrollRef.current;
    if (!el) return;
    const update = () => updateAssigneeEdges();
    // Agendamento em próximo frame para garantir layout concluído
    const raf = requestAnimationFrame(update);
    const t = window.setTimeout(update, 80);
    const onScroll = () => updateAssigneeEdges();
    el.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", update);
    const ro = new ResizeObserver(update);
    ro.observe(el);
    const child = el.firstElementChild as HTMLElement | null;
    if (child) ro.observe(child);
    // Observa TabsList interno se existir (mudança de conteúdo altera scrollWidth)
    const tabsList = el.querySelector("[role='tablist']") as HTMLElement | null;
    if (tabsList) ro.observe(tabsList);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
      ro.disconnect();
      el.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", update);
    };
  }, [updateAssigneeEdges, assignees.length, compactNames]);

  // Rolagem horizontal com roda / touchpad sem prejudicar scroll vertical do Kanban
  useEffect(() => {
    const el = assigneeScrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const max = el.scrollWidth - el.clientWidth;
      if (max <= 0) return;
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (delta === 0) return;
      // Converte roda vertical em rolagem horizontal quando sobre o seletor
      e.preventDefault();
      el.scrollLeft += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // Mantém o responsável ativo sempre visível / centralizado
  useEffect(() => {
    const el = assigneeScrollRef.current;
    if (!el || !activeAssignee) return;
    const esc =
      typeof CSS !== "undefined" && (CSS as unknown as { escape?: (s: string) => string }).escape
        ? (CSS as unknown as { escape: (s: string) => string }).escape!(activeAssignee)
        : activeAssignee.replace(/[^a-zA-Z0-9]/g, "\\$&");
    const target = el.querySelector<HTMLElement>(`[data-assignee-chip="${esc}"]`);
    if (!target) return;
    const left = target.offsetLeft - el.clientWidth / 2 + target.offsetWidth / 2;
    el.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
    // Atualiza estado das setas após centralizar
    window.setTimeout(() => updateAssigneeEdges(), 300);
  }, [activeAssignee, assignees.length, updateAssigneeEdges]);

  const nudgeAssignee = useCallback(
    (dir: -1 | 1) => {
      const el = assigneeScrollRef.current;
      if (!el) return;
      const amount = Math.max(180, el.clientWidth * 0.65);
      el.scrollBy({ left: dir * amount, behavior: "smooth" });
      // Garante atualização das setas mesmo se scroll suave não disparar imediatamente
      window.setTimeout(() => updateAssigneeEdges(), 350);
    },
    [updateAssigneeEdges],
  );

  const handleControlsPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      const target = e.currentTarget as HTMLElement;
      try {
        (target as HTMLElement).setPointerCapture?.(e.pointerId);
      } catch {
        /* ignore */
      }
      controlsDragRef.current = { startY: e.clientY, startBottom: controlsBottom };
      const onMove = (ev: PointerEvent) => {
        const drag = controlsDragRef.current;
        if (!drag) return;
        const deltaY = ev.clientY - drag.startY;
        const barH = controlsRef.current?.offsetHeight ?? 56;
        const minBottom = 12;
        const maxBottom = Math.max(minBottom, window.innerHeight - barH - 12);
        const next = Math.min(maxBottom, Math.max(minBottom, drag.startBottom - deltaY));
        setControlsBottom(next);
      };
      const onUp = (ev: PointerEvent) => {
        controlsDragRef.current = null;
        try {
          (target as HTMLElement).releasePointerCapture?.(ev.pointerId);
        } catch {
          /* ignore */
        }
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      document.body.style.cursor = "grabbing";
      document.body.style.userSelect = "none";
    },
    [controlsBottom],
  );

  // Restaura o último responsável aberto do localStorage (persistência
  // entre trocas de aba/página). Só cai no primeiro alfabético como
  // último recurso.
  useEffect(() => {
    if (assignees.length === 0) return;
    if (activeAssignee && assignees.includes(activeAssignee)) return;
    let saved: string | null = null;
    try {
      saved =
        typeof window !== "undefined"
          ? window.localStorage.getItem("last_dashboard_assignee")
          : null;
    } catch {
      /* ignore */
    }
    if (saved && assignees.includes(saved)) {
      setActiveAssignee(saved);
    } else {
      setActiveAssignee(assignees[0]);
    }
  }, [assignees, activeAssignee]);

  useEffect(() => {
    if (!activeAssignee) return;
    try {
      window.localStorage.setItem("last_dashboard_assignee", activeAssignee);
    } catch {
      /* ignore */
    }
  }, [activeAssignee]);

  const loading = projectsQ.isLoading || lanesQ.isLoading || cardsQ.isLoading;
  const error = projectsQ.error || lanesQ.error || cardsQ.error;

  // Ao aparecer um responsável pela primeira vez no Dashboard, criar as filas
  // dos próximos seis meses automaticamente. Não roda para usuários
  // somente-leitura para evitar escrever no banco sem permissão.
  useEffect(() => {
    if (readOnly) return;
    if (assignees.length === 0) return;
    // Só decide após as filas carregarem, senão um quadro existente pareceria vazio.
    if (!lanesQ.isSuccess) return;
    (async () => {
      let anyCreated = false;
      // Primeiro, consolida duplicatas eventualmente existentes.
      try {
        const cleaned = await dedupeMonthlyLanes(lanes);
        if (cleaned) anyCreated = true;
      } catch {
        /* ignore */
      }
      for (const a of assignees) {
        if (a === UNASSIGNED) continue;
        try {
          const c = await ensureDefaultMonthlyLanes(a, lanes);
          if (c) anyCreated = true;
        } catch {
          /* silencioso — segue para os próximos */
        }
      }
      if (anyCreated) {
        await Promise.all([
          qc.invalidateQueries({ queryKey: ["dashboard", "lanes"] }),
          qc.invalidateQueries({ queryKey: ["dashboard", "cards"] }),
        ]);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignees.join("|"), readOnly]);

  // Reviewer choices: prefer dashboard_users.name (active), else assignees
  const reviewerOptions = useMemo(() => {
    const fromUsers = users.filter((u) => u.is_active !== false).map((u) => u.name);
    const fromAssignees = assignees.filter((a) => a !== UNASSIGNED);
    const set = new Set<string>([...fromUsers, ...fromAssignees]);
    return Array.from(set).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [users, assignees]);

  const demandClientOptions = useMemo(
    () =>
      Array.from(
        new Set(
          projects
            .map((project) => project.client_name)
            .filter((client): client is string => Boolean(client)),
        ),
      ).sort((a, b) => a.localeCompare(b, "pt-BR")),
    [projects],
  );

  const handleCreateManualDemand = async (input: ManualDemandInput) => {
    setSavingManualDemand(true);
    try {
      await createManualDemand(input);
      await qc.invalidateQueries({ queryKey: ["manual-demands"] });
      setIsDemandDialogOpen(false);
      toast.success("Demanda criada.");
    } catch (error) {
      toast.error(
        `Não foi possível salvar: ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      setSavingManualDemand(false);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)]">
      {false && <KanbanAuditPanel
        cards={cards}
        lanes={lanes}
        projects={projects}
        planningProjects={planningQ.data ?? []}
        antecedences={antecedencesQ.data ?? new Map()}
        cardsError={cardsQ.error}
        lanesError={lanesQ.error}
        projectsError={projectsQ.error}
        planningError={planningQ.error ?? antecedencesQ.error}
        qc={qc}
      />}
      {readOnly && (
        <div className="px-6 py-3 border-b border-border bg-card/40">
          <div className="inline-flex items-center gap-2 text-xs rounded-md border border-border bg-muted px-2 py-1 text-muted-foreground">
            <Eye className="h-3.5 w-3.5" />
            Modo somente leitura — você não tem permissão para editar filas ou cards.
          </div>
        </div>
      )}

      {error && (
        <div className="p-6 text-sm text-destructive">
          Erro ao carregar dashboard: {(error as Error).message}
        </div>
      )}

      {loading && <div className="p-6 text-sm text-muted-foreground">Carregando…</div>}

      {!loading && assignees.length === 0 && (
        <div className="p-10 text-center text-sm text-muted-foreground">
          Nenhum projeto marcado para exibição.{" "}
          <span className="underline">Selecione projetos</span> na página “Selecionar Projetos” para
          começar.
        </div>
      )}

      {!loading && assignees.length > 0 && (
        <Tabs
          value={activeAssignee}
          onValueChange={setActiveAssignee}
          className="flex-1 flex flex-col min-h-0 relative pb-[84px]"
          style={densityVars as React.CSSProperties}
        >
          <div className="fixed right-4 top-[calc(3.5rem+10px)] z-30">
            <OnlineUsersIndicator />
          </div>
          {assignees.map((a) => (
            <TabsContent
              key={a}
              value={a}
              className="flex-1 min-h-0 mt-0 data-[state=inactive]:hidden"
            >
              <AssigneeBoard
                assignee={a}
                projects={projects.filter((p) => sameAssigneeName(p.assignee_name ?? UNASSIGNED, a))}
                allProjects={projects}
                lanes={filterByAssignee(lanes, a)}
                cards={filterByAssignee(cards, a)}
                reviews={reviews.filter(
                  (r) => r.reviewer_name === a && r.review_status === "aguardando revisão",
                )}
                demandCards={demandCards.filter((d) => d.assigneeName === a)}
                allLanes={lanes}
                reviewerOptions={reviewerOptions}
                diagnosticCard={cards.find((c) => c.id === DIAGNOSTIC_CARD_ID) ?? null}
                diagnosticCardsQuery={{ data: cardsQ.data ?? null, error: cardsQ.error ?? null }}
                diagnosticCardsComplementaryError={cardsComplementaryError}
                diagnosticLaneQuery={{ data: lanesQ.data ?? null, error: lanesQ.error ?? null }}
                currentUserName={currentUserName}
                commentOwnerUserId={commentOwnerUserId}
                qc={qc}
                readOnly={readOnly}
                isAdmin={isAdmin}
                isActive={a === activeAssignee}
                search={search}
                densityVars={densityVars}
                orientation={orientation}
              />
            </TabsContent>
          ))}
          {/* Painel flutuante inferior — [ Busca ] | [ < responsáveis > ] | [ modo ] */}
          <div
            ref={controlsRef}
            className="pointer-events-none fixed left-1/2 z-50 flex w-full -translate-x-1/2 justify-center px-3 sm:px-4"
            style={{ bottom: controlsBottom }}
          >
            <div className="pointer-events-auto flex w-full max-w-[min(96vw,1180px)] items-center gap-1.5 sm:gap-2 rounded-full border border-border/40 bg-card/95 px-2 sm:px-2.5 py-1.5 shadow-lg backdrop-blur-md">
              {/* Handle discreto para reposicionamento vertical */}
              <div
                role="button"
                aria-label="Arraste para reposicionar a barra"
                title="Arraste para reposicionar"
                onPointerDown={handleControlsPointerDown}
                className="shrink-0 flex items-center justify-center h-7 w-6 rounded-full hover:bg-accent/60 cursor-grab active:cursor-grabbing touch-none select-none text-muted-foreground/40 hover:text-muted-foreground/70"
              >
                <GripVertical className="h-3.5 w-3.5" />
              </div>
              <div className="h-5 w-px shrink-0 bg-border/30 hidden sm:block" aria-hidden="true" />
              {/* Busca — compacta, placeholder completo em tooltip */}
              <div className="relative shrink-0">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60 pointer-events-none" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar por título, processo, OS, cliente ou responsável"
                  title="Buscar por título, processo, OS, cliente ou responsável"
                  className="h-7 w-[128px] sm:w-[168px] lg:w-[195px] pl-7 pr-7 text-[13px] bg-background border-border/60 focus-visible:ring-1 rounded-full placeholder:text-muted-foreground/70 placeholder:truncate"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="absolute right-1 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground/60 hover:bg-muted hover:text-foreground"
                    aria-label="Limpar busca"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>

              <div className="h-5 w-px shrink-0 bg-border/30 hidden sm:block" aria-hidden="true" />

              {/* Seletor de responsáveis — área ampliada, setas funcionais e sincronizadas */}
              <div className="flex min-w-0 flex-1 items-center gap-1">
                <button
                  type="button"
                  aria-label="Responsáveis anteriores"
                  onClick={() => nudgeAssignee(-1)}
                  disabled={!canScrollLeft}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border/40 bg-background text-muted-foreground shadow-sm transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-25 disabled:cursor-not-allowed disabled:shadow-none"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>

                <div className="relative min-w-0 flex-1">
                  {canScrollLeft && (
                    <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-5 bg-gradient-to-r from-card via-card/80 to-transparent" />
                  )}
                  {canScrollRight && (
                    <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-5 bg-gradient-to-l from-card via-card/80 to-transparent" />
                  )}
                  <div
                    ref={assigneeScrollRef}
                    className="overflow-x-auto overflow-y-hidden [scrollbar-width:thin] [-ms-overflow-style:auto] [&::-webkit-scrollbar]:h-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border/60 [&::-webkit-scrollbar-track]:bg-transparent py-0.5"
                  >
                    <TabsList className="flex h-auto w-max items-center gap-1 bg-transparent p-0">
                      {assignees.map((a) => {
                        const count = assigneeCounts[a] ?? 0;
                        const short = compactNames.get(a) ?? a;
                        return (
                          <TabsTrigger
                            key={a}
                            value={a}
                            title={a}
                            data-assignee-chip={a}
                            className="group flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-border/60 bg-background px-2.5 text-[11px] font-medium leading-none text-muted-foreground transition-colors hover:bg-accent hover:text-foreground data-[state=active]:border-primary/20 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm"
                          >
                            <span className="max-w-[110px] truncate">{short}</span>
                            <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-muted px-1 text-[10px] leading-none text-muted-foreground group-data-[state=active]:bg-primary-foreground/20 group-data-[state=active]:text-primary-foreground">
                              {count}
                            </span>
                          </TabsTrigger>
                        );
                      })}
                    </TabsList>
                  </div>
                </div>

                <button
                  type="button"
                  aria-label="Próximos responsáveis"
                  onClick={() => nudgeAssignee(1)}
                  disabled={!canScrollRight}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border/40 bg-background text-muted-foreground shadow-sm transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-25 disabled:cursor-not-allowed disabled:shadow-none"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <div className="h-5 w-px shrink-0 bg-border/30 hidden sm:block" aria-hidden="true" />

              <div className="shrink-0">
                <WeeklyWorkedHoursButton assignee={activeAssignee} />
              </div>

              {!readOnly && (
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-7 w-7 shrink-0 rounded-full"
                  aria-label="Criar demanda avulsa"
                  title="Criar demanda avulsa"
                  onClick={() => setIsDemandDialogOpen(true)}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              )}

              {/* Modo visual — botão único cíclico, minimalista */}
              <div className="shrink-0">
                <DensityCycleButton value={density} onChange={setDensity} />
              </div>

              {/* Orientação das filas — disposição visual apenas */}
              <div className="shrink-0">
                <OrientationToggle value={orientation} onChange={setOrientation} />
              </div>
            </div>
          </div>
        </Tabs>
      )}

      <DemandDialog
        open={isDemandDialogOpen}
        onOpenChange={setIsDemandDialogOpen}
        demand={null}
        users={users}
        clients={demandClientOptions}
        clientEnabled={isClientNameSupported()}
        saving={savingManualDemand}
        onSubmit={handleCreateManualDemand}
      />
    </div>
  );
}

function AssigneeBoard({
  assignee,
  projects,
  allProjects,
  lanes,
  cards,
  reviews,
  demandCards = [],
  allLanes,
  reviewerOptions,
  diagnosticCard,
  diagnosticCardsQuery,
  diagnosticCardsComplementaryError,
  diagnosticLaneQuery,
  currentUserName,
  commentOwnerUserId = "",
  qc,
  readOnly = false,
  isAdmin = false,
  isActive = true,
  search = "",
  densityVars,
  orientation = "vertical",
}: {
  assignee: string;
  projects: DashboardProject[];
  allProjects?: DashboardProject[];
  lanes: Lane[];
  cards: ProjectCardRow[];
  reviews: ReviewRow[];
  demandCards?: DemandBoardCard[];
  allLanes: Lane[];
  reviewerOptions: string[];
  diagnosticCard: ProjectCardRow | null;
  diagnosticCardsQuery: { data: ProjectCardRow[] | null; error: unknown };
  diagnosticCardsComplementaryError: unknown;
  diagnosticLaneQuery: { data: Lane[] | null; error: unknown };
  currentUserName: string;
  commentOwnerUserId?: string;
  qc: ReturnType<typeof useQueryClient>;
  readOnly?: boolean;
  isAdmin?: boolean;
  isActive?: boolean;
  search?: string;
  densityVars?: React.CSSProperties;
  orientation?: KanbanOrientation;
}) {
  const horizontal = orientation === "horizontal";
  const projectMap = useMemo(() => {
    const m = new Map<number, DashboardProject>();
    for (const p of projects) {
      if (!m.has(p.runrunit_project_id)) m.set(p.runrunit_project_id, p);
    }
    return m;
  }, [projects]);

  const cardByProject = useMemo(() => {
    const m = new Map<number, ProjectCardRow>();
    for (const c of cards) {
      const existing = m.get(c.runrunit_project_id);
      if (
        !existing ||
        (existing.total_estimated_hours == null && c.total_estimated_hours != null)
      ) {
        m.set(c.runrunit_project_id, c);
      }
    }
    return m;
  }, [cards]);

  // Project name lookup for review demands (which may reference projects not in this assignee's set)
  const projectNameById = useMemo(() => {
    const m = new Map<number, string>();
    // Usa a lista completa: revisões podem referenciar projetos de outros responsáveis.
    for (const p of allProjects ?? projects) {
      if (!m.has(p.runrunit_project_id)) m.set(p.runrunit_project_id, p.project_name);
    }
    return m;
  }, [allProjects, projects]);

  const UNASSIGNED_LANE = "__unassigned__";
  const normalizedSearch = (search ?? "").trim().toLowerCase();

  const lanesSorted = useMemo(() => [...lanes].sort((a, b) => a.position - b.position), [lanes]);

  // Local lane order (for optimistic horizontal drag)
  const [localLanes, setLocalLanes] = useState<Lane[]>(lanesSorted);
  useEffect(() => setLocalLanes(lanesSorted), [lanesSorted]);

  // Reviews grouped by lane (reviewer's lane). If lane_id is null or not in this assignee's lanes, send to unassigned.
  const reviewsByLane = useMemo(() => {
    const m = new Map<string, ReviewRow[]>();
    m.set(UNASSIGNED_LANE, []);
    for (const l of localLanes) m.set(l.id, []);
    for (const r of reviews) {
      if (normalizedSearch) {
        const projectName = projectNameById.get(r.runrunit_project_id) ?? "";
        const haystack = [
          projectName,
          r.original_assignee_name,
          r.reviewer_name,
          r.requested_by_name,
          String(r.runrunit_project_id),
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(normalizedSearch)) continue;
      }
      const key = r.lane_id && m.has(r.lane_id) ? r.lane_id : UNASSIGNED_LANE;
      m.get(key)!.push(r);
    }
    for (const arr of m.values()) arr.sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
    return m;
  }, [reviews, localLanes, normalizedSearch, projectNameById]);

  // ---- Antecedência do quadro (por responsável) ----
  const [boardAntecedence, setBoardAntecedence] = useState<number>(0);
  const [isBoardSettingsOpen, setIsBoardSettingsOpen] = useState(false);
  const [boardAntecedenceDraft, setBoardAntecedenceDraft] = useState("0");
  const [boardAntecedenceSaving, setBoardAntecedenceSaving] = useState(false);

  // ---- Planejamento semanal (aberto pelo ↗ no cabeçalho da fila mensal) ----
  const [weeklyLane, setWeeklyLane] = useState<Lane | null>(null);

  const [isNewLaneDialogOpen, setIsNewLaneDialogOpen] = useState(false);

  useEffect(() => {
    if (!assignee || assignee === UNASSIGNED) return;
    fetchBoardAntecedence(assignee)
      .then((v) => {
        const safe = Number.isFinite(v) && (v as number) >= 0 ? Math.floor(v as number) : 0;
        setBoardAntecedence(safe);
        setBoardAntecedenceDraft(String(safe));
      })
      .catch(() => {
        setBoardAntecedence(0);
        setBoardAntecedenceDraft("0");
      });
  }, [assignee]);

  const handleSaveBoardAntecedence = async () => {
    const days = parseInt(boardAntecedenceDraft, 10);
    if (isNaN(days) || days < 0) {
      toast.error("Informe um número inteiro positivo (0 ou maior).");
      return;
    }
    setBoardAntecedenceSaving(true);
    try {
      await upsertBoardAntecedence(assignee, days);
      setBoardAntecedence(days);
      setIsBoardSettingsOpen(false);
      toast.success(`Antecedência do quadro "${assignee}" atualizada para ${days} dias.`);
      try {
        const moved = await reallocateBoardCardsForAntecedence(assignee);
        if (moved > 0) {
          toast.info(`${moved} card(s) reposicionado(s) conforme nova antecedência.`);
        }
      } catch (e) {
        console.warn("Reallocate after antecedence change failed:", e);
      }
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["dashboard", "cards"] }),
        qc.invalidateQueries({ queryKey: ["dashboard", "lanes"] }),
      ]);
    } catch (e) {
      toast.error("Falha ao salvar antecedência: " + (e as Error).message);
    } finally {
      setBoardAntecedenceSaving(false);
    }
  };

  // Demandas Avulsas agrupadas pela fila mensal derivada de `desired_date`.
  // Sem fila correspondente, o card cai em "Sem fila" (nunca some).
  const demandsByLane = useMemo(() => {
    const m = new Map<string, DemandBoardCard[]>();
    m.set(UNASSIGNED_LANE, []);
    for (const l of localLanes) m.set(l.id, []);
    const laneIdByTitle = new Map(localLanes.map((l) => [l.title.trim().toLowerCase(), l.id]));
    for (const d of demandCards) {
      if (normalizedSearch) {
        const haystack = [
          d.demand.name,
          d.demand.client_name ?? "",
          d.assigneeName,
          ...d.people.map((p) => p.name),
          d.demand.desired_date,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(normalizedSearch)) continue;
      }
      // Posição escolhida pelo responsável neste quadro tem prioridade sobre a data.
      if (d.manuallyPositioned) {
        const manual = d.manualLaneId && m.has(d.manualLaneId) ? d.manualLaneId : UNASSIGNED_LANE;
        m.get(manual)!.push(d);
        continue;
      }
      // Aplica antecedência do quadro também para demandas — seguro contra null/inválido
      let laneId: string | undefined;
      const desired = d.demand.desired_date as string | null | undefined;
      const ante =
        Number.isFinite(boardAntecedence) && (boardAntecedence as number) >= 0
          ? Math.floor(boardAntecedence as number)
          : 0;
      if (!desired) {
        laneId = laneIdByTitle.get(d.laneTitle.trim().toLowerCase());
      } else {
        const posDate = calculatePositioningDate(desired, ante);
        let posLaneTitle: string | null = null;
        if (posDate) {
          try {
            const t = monthlyLaneTitle(posDate);
            if (t) posLaneTitle = t;
          } catch {}
        }
        const titleToUse = posLaneTitle ?? d.laneTitle;
        laneId = laneIdByTitle.get(titleToUse.trim().toLowerCase());
      }
      m.get(laneId && m.has(laneId) ? laneId : UNASSIGNED_LANE)!.push(d);
    }
    for (const [, arr] of m) {
      arr.sort((a, b) =>
        a.demand.desired_date === b.demand.desired_date
          ? a.demand.name.localeCompare(b.demand.name, "pt-BR")
          : a.demand.desired_date < b.demand.desired_date
            ? -1
            : 1,
      );
    }
    return m;
  }, [demandCards, localLanes, normalizedSearch, boardAntecedence]);

  const hydrated: DashboardCard[] = useMemo(() => {
    const out: DashboardCard[] = [];
    for (const p of projectMap.values()) {
      const matchingCards = cards
        .filter((card) => card.runrunit_project_id === p.runrunit_project_id)
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
      const rows = matchingCards.length ? matchingCards : [null];

      for (const c of rows) {
        out.push({
          key: c?.id ?? `${p.runrunit_project_id}:new`,
          runrunit_project_id: p.runrunit_project_id,
          assignee_name: assignee,
          project: p,
          card: c,
          lane_id: c?.lane_id ?? null,
          status: normalizeStatus(c?.status),
          position: c?.position ?? 0,
          internal_note: c?.internal_note ?? null,
          review_status: c?.review_status ?? null,
          review_requested_by: c?.review_requested_by ?? null,
          review_requested_to: c?.review_requested_to ?? null,
          correction_note: c?.correction_note ?? null,
          updated_by: c?.updated_by ?? null,
          updated_at: c?.updated_at ?? null,
        });
      }
    }
    return out;
  }, [projectMap, cards, assignee]);

  const [items, setItems] = useState<DashboardCard[]>(hydrated);
  useEffect(() => setItems(hydrated), [hydrated]);

  const grouped = useMemo(() => {
    const m = new Map<string, DashboardCard[]>();
    m.set(UNASSIGNED_LANE, []);
    for (const l of localLanes) m.set(l.id, []);
    for (const it of items) {
      if (normalizedSearch) {
        const p = it.project;
        const haystack = [
          p.project_name,
          p.client_name ?? "",
          p.project_group_name ?? "",
          p.assignee_name ?? "",
          p.team_name ?? "",
          String(p.runrunit_project_id),
          it.status,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(normalizedSearch)) continue;
      }
      const lane = resolveCardLane(
        { lane_id: it.lane_id, assignee_name: it.card?.assignee_name ?? it.assignee_name },
        localLanes,
        assignee,
      );
      const key = lane ? lane.id : UNASSIGNED_LANE;
      m.get(key)!.push(it);
    }
    // Ordenação automática por "Data de entrega desejada" (desired_delivery_date)
    // para TODAS as filas, da mais próxima para a mais distante.
    // Cards com posição manual (manually_positioned) mantêm exatamente a
    // posição onde foram soltos e prevalecem sobre a ordenação automática.
    for (const [laneId, arr] of m) {
      const manual = arr.filter((c) => c.card?.manually_positioned === true);
      const auto = arr.filter((c) => c.card?.manually_positioned !== true);
      manual.sort((a, b) => a.position - b.position);
      auto.sort((a, b) => {
        const da = a.project.desired_delivery_date ?? "9999-12-31";
        const db = b.project.desired_delivery_date ?? "9999-12-31";
        if (da !== db) return da < db ? -1 : 1;
        const nameOrder = a.project.project_name.localeCompare(b.project.project_name, "pt-BR");
        return nameOrder || a.position - b.position;
      });
      m.set(laneId, [...manual, ...auto]);
    }
    return m;
  }, [items, localLanes, normalizedSearch]);

  const diagnosticLane = localLanes.find((lane) => lane.id === DIAGNOSTIC_LANE_ID) ?? null;
  const diagnosticCardInItems = items.find((item) => item.card?.id === DIAGNOSTIC_CARD_ID) ?? null;
  const diagnosticSameAssignee = diagnosticCard
    ? sameAssigneeName(diagnosticCard.assignee_name, diagnosticLane?.assignee_name)
    : false;
  const diagnosticLaneBelongs = laneBelongsToAssignee(diagnosticLane, assignee);
  const diagnosticResolvedLane = diagnosticCardInItems
    ? resolveCardLane(
        {
          lane_id: diagnosticCardInItems.lane_id,
          assignee_name: diagnosticCardInItems.card?.assignee_name ?? diagnosticCardInItems.assignee_name,
        },
        localLanes,
        assignee,
      )
    : null;
  const diagnosticHydratedItem = hydrated.find((item) => item.runrunit_project_id === 3733527) ?? null;
  const diagnosticItem = items.find((item) => item.runrunit_project_id === 3733527) ?? null;
  const diagnosticCardByProject = cardByProject.get(3733527) ?? null;
  const diagnosticResolveReason = !diagnosticCardsQuery.data
    ? "cardsQ.data ainda não carregado"
    : !diagnosticCard
      ? "card não retornado por fetchCards/cardsQ.data"
      : !diagnosticCardByProject
        ? "chave 3733527 ausente em cardByProject"
        : !diagnosticHydratedItem
          ? "projeto ausente em hydrated"
          : !diagnosticHydratedItem.card
            ? "hydrated.card é null"
            : !diagnosticItem
              ? "projeto ausente em items"
              : !diagnosticItem.card
                ? "items.card é null"
                : !diagnosticItem.lane_id
                  ? "lane_id ausente no item"
                  : !diagnosticResolvedLane
                    ? "resolveCardLane retornou null"
                    : "fila resolvida";
  const showDiagnostic = false;
  const diagnosticPayload = {
    fetchCards: {
      data: diagnosticCardsQuery.data,
      error: diagnosticCardsQuery.error,
      complementaryError: diagnosticCardsComplementaryError,
      dataLoaded: diagnosticCardsQuery.data !== null,
      cardReturned: !!diagnosticCard,
      lane_id: diagnosticCard?.lane_id ?? null,
    },
    fetchLanes: {
      data: diagnosticLaneQuery.data,
      error: diagnosticLaneQuery.error,
    },
    targetLane: {
      id: DIAGNOSTIC_LANE_ID,
      received: !!diagnosticLaneQuery.data?.some((lane) => lane.id === DIAGNOSTIC_LANE_ID),
      assignee_name: diagnosticLane?.assignee_name ?? null,
    },
    localLanes: localLanes.map((lane) => ({
      id: lane.id,
      assignee_name: lane.assignee_name,
      title: lane.title,
      position: lane.position,
    })),
    selectedAssignee: assignee,
    card: diagnosticCard,
    cardByProject: {
      hasProject: !!diagnosticCardByProject,
      card: diagnosticCardByProject,
    },
    hydrated: {
      hasProject: !!diagnosticHydratedItem,
      card: diagnosticHydratedItem?.card ?? null,
    },
    items: {
      hasProject: !!diagnosticItem,
      card: diagnosticItem?.card ?? null,
      lane_id: diagnosticItem?.lane_id ?? null,
    },
    cardInItems: diagnosticCardInItems,
    sameAssigneeName: diagnosticSameAssignee,
    laneBelongsToAssignee: diagnosticLaneBelongs,
    mapHasTargetLane: grouped.has(DIAGNOSTIC_LANE_ID),
    resolveCardLane: diagnosticResolvedLane,
    resolveCardLaneReason: diagnosticResolveReason,
  };

  useEffect(() => {
    if (!showDiagnostic) return;
    console.groupCollapsed("[KANBAN-DIAGNOSTIC] Laura Fernandes / projeto 3733527");
    console.log(diagnosticPayload);
    console.groupEnd();
  }, [
    showDiagnostic,
    diagnosticLaneQuery,
    diagnosticLane,
    localLanes,
    assignee,
    diagnosticCard,
    diagnosticCardsQuery,
    diagnosticCardsComplementaryError,
    diagnosticCardByProject,
    diagnosticHydratedItem,
    diagnosticItem,
    diagnosticCardInItems,
    diagnosticSameAssignee,
    diagnosticLaneBelongs,
    grouped,
    diagnosticResolvedLane,
    diagnosticResolveReason,
    diagnosticPayload,
  ]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
  const [activeId, setActiveId] = useState<string | null>(null);
  const [diagnosticCopied, setDiagnosticCopied] = useState(false);
  const activeCard = activeId ? (items.find((i) => i.key === activeId) ?? null) : null;
  const copyDiagnostic = async () => {
    const text = JSON.stringify(diagnosticPayload, null, 2);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        textarea.remove();
      }
      setDiagnosticCopied(true);
      window.setTimeout(() => setDiagnosticCopied(false), 2500);
    } catch (error) {
      console.error("[KANBAN-DIAGNOSTIC] copy failed", error);
    }
  };

  // ---- Persistência + barra horizontal flutuante do Kanban (sincronizada) ----
  const mainScrollRef = useRef<HTMLDivElement>(null);
  const kanbanProxyRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [kanbanContentWidth, setKanbanContentWidth] = useState(0);
  const kanbanSyncingRef = useRef(false);
  const scrollStorageKey = `dashboard:scroll:${assignee}`;

  // Mede largura real das colunas para a barra proxy flutuante
  useEffect(() => {
    if (!innerRef.current) return;
    const el = innerRef.current;
    const update = () => setKanbanContentWidth(el.scrollWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    // Observa também filhos — mudança de lanes/cards altera largura
    window.addEventListener("resize", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [lanes.length, cards.length, reviews.length, demandCards?.length]);

  // Restaura scroll salvo quando a aba fica ativa (sincroniza também a proxy)
  useLayoutEffect(() => {
    if (!isActive) return;
    try {
      const raw = localStorage.getItem(scrollStorageKey);
      if (raw) {
        const saved = JSON.parse(raw) as { x?: number; y?: number; winY?: number };
        if (mainScrollRef.current) {
          if (typeof saved.x === "number") mainScrollRef.current.scrollLeft = saved.x;
          if (typeof saved.y === "number") mainScrollRef.current.scrollTop = saved.y;
        }
        if (kanbanProxyRef.current && typeof saved.x === "number") {
          kanbanProxyRef.current.scrollLeft = saved.x;
        }
        if (typeof saved.winY === "number") {
          window.scrollTo({ top: saved.winY });
        }
      }
    } catch {
      /* ignore */
    }
  }, [isActive, scrollStorageKey, kanbanContentWidth]);

  // Salva posição vertical da página também
  useEffect(() => {
    if (!isActive) return;
    let t: ReturnType<typeof setTimeout> | null = null;
    const save = () => {
      if (t) clearTimeout(t);
      t = setTimeout(doSave, 250);
    };
    const doSave = () => {
      const el = mainScrollRef.current;
      try {
        localStorage.setItem(
          scrollStorageKey,
          JSON.stringify({
            x: el?.scrollLeft ?? 0,
            y: el?.scrollTop ?? 0,
            winY: window.scrollY,
          }),
        );
      } catch {
        /* ignore */
      }
    };
    window.addEventListener("scroll", save, { passive: true });
    return () => {
      window.removeEventListener("scroll", save);
      if (t) clearTimeout(t);
    };
  }, [isActive, scrollStorageKey]);

  // Grava a rolagem com atraso: escrever no localStorage a cada quadro
  // (inclusive durante a rolagem automática do arraste) travava a tela.
  const scrollSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduleScrollSave = () => {
    if (scrollSaveTimerRef.current) clearTimeout(scrollSaveTimerRef.current);
    scrollSaveTimerRef.current = setTimeout(() => {
      const el = mainScrollRef.current;
      if (!el) return;
      try {
        localStorage.setItem(
          scrollStorageKey,
          JSON.stringify({ x: el.scrollLeft, y: el.scrollTop, winY: window.scrollY }),
        );
      } catch {
        /* ignore */
      }
    }, 250);
  };

  const onMainScroll = () => {
    if (kanbanSyncingRef.current) return;
    kanbanSyncingRef.current = true;
    const el = mainScrollRef.current;
    const proxy = kanbanProxyRef.current;
    if (el && proxy) {
      const elMax = Math.max(1, el.scrollWidth - el.clientWidth);
      const proxyMax = Math.max(1, proxy.scrollWidth - proxy.clientWidth);
      // Sincroniza proporcionalmente — evita descompasso quando larguras visíveis diferem
      proxy.scrollLeft = (el.scrollLeft / elMax) * proxyMax;
    }
    if (el) scheduleScrollSave();
    requestAnimationFrame(() => {
      kanbanSyncingRef.current = false;
    });
  };

  const onKanbanProxyScroll = () => {
    if (kanbanSyncingRef.current) return;
    kanbanSyncingRef.current = true;
    const el = mainScrollRef.current;
    const proxy = kanbanProxyRef.current;
    if (el && proxy) {
      const elMax = Math.max(1, el.scrollWidth - el.clientWidth);
      const proxyMax = Math.max(1, proxy.scrollWidth - proxy.clientWidth);
      el.scrollLeft = (proxy.scrollLeft / proxyMax) * elMax;
      scheduleScrollSave();
    }
    requestAnimationFrame(() => {
      kanbanSyncingRef.current = false;
    });
  };
  // ---- fim persistência / proxy ----

  // Modal states
  const [openCard, setOpenCard] = useState<DashboardCard | null>(null);
  const [openDemand, setOpenDemand] = useState<DemandBoardCard | null>(null);
  const [reviewCard, setReviewCard] = useState<DashboardCard | null>(null);
  const [correctionReview, setCorrectionReview] = useState<ReviewRow | null>(null);

  const laneOfCard = (key: string): string | null => {
    const it = items.find((i) => i.key === key);
    if (!it) return null;
    return it.lane_id && grouped.has(it.lane_id) ? it.lane_id : UNASSIGNED_LANE;
  };
  const dropContext = {
    unassignedId: UNASSIGNED_LANE,
    laneExists: (id: string) => id !== UNASSIGNED_LANE && grouped.has(id),
    laneOfCard,
  };

  const onDragStart = (e: DragStartEvent) => setActiveId(String(e.active.id));

  // A pré-visualização não altera a fila: toda a decisão acontece no onDragEnd.
  const onDragOver = (_e: DragOverEvent) => {};

  const onDragEnd = async (e: DragEndEvent) => {
    const { active, over } = e;
    setActiveId(null);
    if (!over) return;
    const activeKey = String(active.id);
    const overKey = String(over.id);

    // Horizontal lane reorder
    if (activeKey.startsWith("laneItem:")) {
      if (!overKey.startsWith("laneItem:")) return;
      const fromId = activeKey.slice("laneItem:".length);
      const toId = overKey.slice("laneItem:".length);
      const fromIdx = localLanes.findIndex((l) => l.id === fromId);
      const toIdx = localLanes.findIndex((l) => l.id === toId);
      if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;
      const next = arrayMove(localLanes, fromIdx, toIdx);
      setLocalLanes(next);
      try {
        for (let i = 0; i < next.length; i++) {
          if (next[i].position !== i) {
            await updateLane(next[i].id, { position: i });
          }
        }
        await qc.invalidateQueries({ queryKey: ["dashboard", "lanes"] });
      } catch (err) {
        toast.error("Falha ao reordenar filas: " + (err as Error).message);
        await qc.invalidateQueries({ queryKey: ["dashboard", "lanes"] });
      }
      return;
    }

    // Revisão recebida: move apenas lane_id/position da revisão.
    const laneOfReview = (key: string): string | null => {
      for (const [laneId, list] of reviewsByLane) {
        if (list.some((r) => `rev:${r.id}` === key)) return laneId;
      }
      return null;
    };
    // Demanda avulsa: move só o card deste responsável (independente dos demais).
    if (activeKey.startsWith("dem:")) {
      const rowId = activeKey.slice(4);
      let toLane: string | null = null;
      if (overKey.startsWith("lane:")) toLane = overKey.slice(5);
      else if (overKey.startsWith("laneItem:")) toLane = overKey.slice(9);
      else if (overKey.startsWith("rev:")) toLane = laneOfReview(overKey);
      else if (overKey.startsWith("dem:")) {
        for (const [lid, list] of demandsByLane) {
          if (list.some((x) => `dem:${x.assigneeRowId}` === overKey)) toLane = lid;
        }
      } else toLane = laneOfCard(overKey);
      if (!toLane || overKey === activeKey) return;
      const fromLane = [...demandsByLane].find(([, list]) =>
        list.some((x) => x.assigneeRowId === rowId),
      )?.[0];
      if (fromLane === toLane) return;
      const laneValue = toLane === UNASSIGNED_LANE ? null : toLane;
      const prev = qc.getQueryData(["manual-demands"]);
      await qc.cancelQueries({ queryKey: ["manual-demands"] });
      qc.setQueryData<Awaited<ReturnType<typeof fetchManualDemands>>>(["manual-demands"], (old) =>
        old?.map((dm) => ({
          ...dm,
          assignees: dm.assignees.map((a) =>
            a.id === rowId ? { ...a, lane_id: laneValue, manually_positioned: true } : a,
          ),
        })),
      );
      try {
        await moveDemandAssigneeCard(rowId, laneValue);
        toast.success("Demanda movida.");
      } catch (err) {
        if (prev) qc.setQueryData(["manual-demands"], prev);
        toast.error("A demanda não foi movida: " + (err as Error).message);
      }
      qc.invalidateQueries({ queryKey: ["manual-demands"] });
      return;
    }
    if (activeKey.startsWith("rev:")) {
      const reviewId = activeKey.slice(4);
      let toLane: string | null = null;
      if (overKey.startsWith("lane:")) toLane = overKey.slice(5);
      else if (overKey.startsWith("laneItem:")) toLane = overKey.slice(9);
      else if (overKey.startsWith("rev:")) toLane = laneOfReview(overKey);
      else toLane = laneOfCard(overKey);
      if (overKey === activeKey) return;
      if (!toLane) {
        console.warn("[kanban] revisão: destino não identificado", { overKey });
        toast.warning("Não foi possível identificar a fila de destino. Solte a revisão dentro de uma fila.");
        return;
      }
      const laneValue = toLane === UNASSIGNED_LANE ? null : toLane;
      const fromLane = laneOfReview(activeKey);
      console.info("[kanban] revisão: movendo", { reviewId, fromLane, toLane, overKey });
      // Nova ordem das revisões na fila destino (reordenação dentro da mesma fila incluída).
      const destList = (reviewsByLane.get(toLane) ?? []).filter((r) => r.id !== reviewId);
      const moving = reviews.find((r) => r.id === reviewId);
      if (!moving) return;
      let idx = destList.length;
      if (overKey.startsWith("rev:")) {
        const overIdx = destList.findIndex((r) => `rev:${r.id}` === overKey);
        if (overIdx >= 0) {
          const oldIdx = (reviewsByLane.get(toLane) ?? []).findIndex((r) => r.id === reviewId);
          const overOrig = (reviewsByLane.get(toLane) ?? []).findIndex((r) => `rev:${r.id}` === overKey);
          // Mesma fila descendo: insere depois do alvo.
          idx = fromLane === toLane && oldIdx >= 0 && oldIdx < overOrig ? overIdx + 1 : overIdx;
        }
      } else if (fromLane === toLane) {
        return; // solto no corpo da mesma fila: sem mudança
      }
      const order = [...destList.slice(0, idx), moving, ...destList.slice(idx)];
      const changes = order
        .map((r, position) => ({ r, position }))
        .filter(({ r, position }) => r.id === reviewId || r.position !== position || r.lane_id !== laneValue);
      if (changes.length === 1 && fromLane === toLane && moving.position === changes[0].position) return;
      const posById = new Map(changes.map(({ r, position }) => [r.id, position]));
      const prev = qc.getQueryData<ReviewRow[]>(["dashboard", "reviews"]);
      await qc.cancelQueries({ queryKey: ["dashboard", "reviews"] });
      qc.setQueryData<ReviewRow[]>(["dashboard", "reviews"], (old) =>
        old?.map((r) =>
          posById.has(r.id) ? { ...r, lane_id: laneValue, position: posById.get(r.id)! } : r,
        ),
      );
      try {
        // Reaproveita updateReview (com confirmação de gravação); o card arrastado primeiro.
        await updateReview(reviewId, { lane_id: laneValue, position: posById.get(reviewId)! });
        await Promise.all(
          changes
            .filter(({ r }) => r.id !== reviewId)
            .map(({ r, position }) => updateReview(r.id, { lane_id: laneValue, position })),
        );
        toast.success("Revisão movida.");
      } catch (err) {
        console.error("[kanban] revisão: falha ao gravar", err);
        if (prev) qc.setQueryData(["dashboard", "reviews"], prev);
        toast.error("A revisão não foi movida: " + (err as Error).message);
      }
      qc.invalidateQueries({ queryKey: ["dashboard", "reviews"] });
      return;
    }

    const activeCard = items.find((i) => i.key === activeKey);
    if (!activeCard) return;
    // Soltar um card de projeto sobre uma revisão equivale a soltar na fila dela.
    if (overKey.startsWith("rev:")) {
      const l = laneOfReview(overKey);
      if (!l) return;
      return onDragEnd({ ...e, over: { ...over, id: `lane:${l}` } } as DragEndEvent);
    }

    // Destino explícito: "Sem fila" só quando o usuário soltou de fato nela.
    const target = resolveCardDropTarget(overKey, activeKey, dropContext);
    if (target.kind === "invalid") {
      if (target.reason !== "self") {
        console.warn("[kanban] destino de soltura não identificado", { overKey, reason: target.reason });
        toast.warning("Não foi possível identificar a fila de destino. Solte o card dentro de uma fila.");
      }
      return;
    }

    const fromLane = laneOfCard(activeKey) ?? UNASSIGNED_LANE;
    const toLane = target.kind === "lane" ? target.laneId : UNASSIGNED_LANE;
    const plan = planCardMove({
      dest: (grouped.get(toLane) ?? []).map((c) => ({ ...c, hasRow: c.card != null })),
      active: { ...activeCard, hasRow: activeCard.card != null },
      fromLaneId: fromLane,
      target,
      unassignedId: UNASSIGNED_LANE,
    });
    if (!plan) return;

    // `plan.changes[0]` é sempre o card arrastado: só ele vira posicionamento
    // manual. Vizinhos apenas reindexados preservam o valor atual.
    const updates = plan.changes.map(({ item, position }, idx) => ({
      id: item.card?.id ?? null,
      is_duplicate: item.card?.is_duplicate === true,
      runrunit_project_id: item.runrunit_project_id,
      assignee_name: assignee,
      lane_id: plan.laneValue,
      position,
      updated_by: currentUserName,
      ...(idx === 0 ? { manually_positioned: true } : {}),
    }));
    const updatesByCardKey = new Map<string, (typeof updates)[number]>();
    plan.changes.forEach(({ item }, index) => {
      updatesByCardKey.set(item.key, updates[index]);
    });
    const updatesByCardId = new Map<string, (typeof updates)[number]>();
    for (const update of updates) {
      if (update.id) updatesByCardId.set(update.id, update);
    }

    // Snapshot para reverter caso a gravação do card arrastado falhe.
    const prevItems = items;
    const prevCards = qc.getQueryData<ProjectCardRow[]>(["dashboard", "cards"]);

    // Atualização otimista (estado local + cache), sem refetch intermediário.
    await qc.cancelQueries({ queryKey: ["dashboard", "cards"] });
    setItems((prev) =>
      prev.map((it) => {
        const u = updatesByCardKey.get(it.key);
        if (!u) return it;
        const manual = u.manually_positioned === true || it.card?.manually_positioned === true;
        const card = (
          it.card
            ? { ...it.card, lane_id: u.lane_id, position: u.position, manually_positioned: manual }
            : { lane_id: u.lane_id, position: u.position, manually_positioned: manual }
        ) as ProjectCardRow;
        return { ...it, lane_id: u.lane_id, position: u.position, card };
      }),
    );
    qc.setQueryData<ProjectCardRow[]>(["dashboard", "cards"], (old) =>
      old?.map((c) => {
        const u =
          updatesByCardId.get(c.id) ??
          (!c.is_duplicate
            ? updates.find(
                (candidate) =>
                  !candidate.id &&
                  sameAssigneeName(c.assignee_name, assignee) &&
                  c.runrunit_project_id === candidate.runrunit_project_id,
              )
            : undefined);
        return u
          ? {
              ...c,
              lane_id: u.lane_id,
              position: u.position,
              manually_positioned: u.manually_positioned === true || c.manually_positioned === true,
            }
          : c;
      }),
    );

    const [first, ...rest] = updates;
    const firstResult = await bulkUpdateCardPositions([first]);
    if (firstResult.failed > 0) {
      const msg = firstResult.errors[0]?.message ?? "erro desconhecido";
      console.error("[kanban] falha ao gravar movimentação", { update: first, errors: firstResult.errors });
      toast.error("O card não foi movido: " + msg);
      setItems(prevItems);
      if (prevCards) qc.setQueryData(["dashboard", "cards"], prevCards);
      qc.invalidateQueries({ queryKey: ["dashboard", "cards"] });
      return;
    }

    if (rest.length) {
      const r = await bulkUpdateCardPositions(rest);
      if (r.failed > 0) {
        console.error("[kanban] falha ao reordenar cards da fila", r.errors);
        toast.warning(`${r.failed} card(s) da fila não tiveram a ordem atualizada.`);
      }
    }

    // Recarrega do servidor e confere se a leitura reflete o que foi gravado.
    await qc.invalidateQueries({ queryKey: ["dashboard", "cards"] });
    const fresh = qc.getQueryData<ProjectCardRow[]>(["dashboard", "cards"]);
    const readBack = fresh?.find((c) =>
      first.id
        ? c.id === first.id
        : !c.is_duplicate &&
          sameAssigneeName(c.assignee_name, assignee) &&
          c.runrunit_project_id === first.runrunit_project_id,
    );
    if (readBack && (readBack.lane_id ?? null) !== first.lane_id) {
      console.error("[kanban] gravação confirmada, mas a leitura retornou outra fila", {
        expected: first.lane_id,
        got: readBack.lane_id,
        confirmed: firstResult.confirmed.get(first.runrunit_project_id),
        viewRowId: readBack.id,
      });
      toast.error(
        "A nova fila foi gravada, mas a leitura do painel ainda mostra a fila anterior. Avise o suporte técnico.",
      );
    }
  };

  // ---- Ações rápidas do card (botão direito / ⋮) ----
  const duplicateProjectCard = (it: DashboardCard) => {
    const now = new Date().toISOString();
    const tempId = `temp-duplicate-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const automaticHours =
      it.card?.auto_estimated_hours ?? it.card?.total_estimated_hours ?? null;
    const manualHours = it.card?.manual_estimated_hours ?? null;
    const duplicateRow: ProjectCardRow = {
      id: tempId,
      runrunit_project_id: it.runrunit_project_id,
      assignee_name: assignee,
      lane_id: it.lane_id,
      status: it.status,
      position: it.position + 1,
      internal_note: it.internal_note,
      internal_note_updated_by:
        it.card?.internal_note_updated_by ?? it.updated_by ?? null,
      internal_note_updated_at:
        it.card?.internal_note_updated_at ?? it.updated_at ?? null,
      review_status: "não enviado",
      review_requested_by: null,
      review_requested_to: null,
      correction_note: null,
      manually_positioned: it.card?.manually_positioned === true,
      manually_positioned_at:
        it.card?.manually_positioned === true ? now : null,
      total_tasks: it.card?.total_tasks ?? null,
      total_estimated_hours: manualHours ?? automaticHours,
      calculation_details: it.card?.calculation_details ?? null,
      updated_by: currentUserName,
      updated_at: now,
      is_tec: it.card?.is_tec === true,
      is_geo: it.card?.is_geo === true,
      is_rev: it.card?.is_rev === true,
      is_campo: it.card?.is_campo === true,
      is_duplicate: true,
      auto_estimated_hours: automaticHours,
      manual_estimated_hours: manualHours,
      created_by: currentUserName || assignee,
      created_at: now,
    };
    const optimisticCard: DashboardCard = {
      ...it,
      key: tempId,
      card: duplicateRow,
      position: duplicateRow.position,
      review_status: "não enviado",
      review_requested_by: null,
      review_requested_to: null,
      correction_note: null,
      updated_by: currentUserName,
      updated_at: now,
    };

    // Mostra a cópia imediatamente; a gravação acontece em segundo plano.
    setItems((previous) => [...previous, optimisticCard]);
    qc.setQueryData<ProjectCardRow[]>(["dashboard", "cards"], (previous) =>
      previous ? [...previous, duplicateRow] : [duplicateRow],
    );

    const payload = {
      runrunit_project_id: it.runrunit_project_id,
      assignee_name: assignee,
      lane_id: it.lane_id,
      position: duplicateRow.position,
      status: it.status,
      internal_note: it.internal_note,
      internal_note_updated_by: duplicateRow.internal_note_updated_by,
      internal_note_updated_at: duplicateRow.internal_note_updated_at,
      review_status: "não enviado",
      review_requested_by: null,
      review_requested_to: null,
      correction_note: null,
      manually_positioned: duplicateRow.manually_positioned,
      manually_positioned_at: duplicateRow.manually_positioned_at,
      total_tasks: duplicateRow.total_tasks,
      total_estimated_hours: automaticHours,
      calculation_details: duplicateRow.calculation_details,
      manual_estimated_hours: manualHours,
      is_tec: duplicateRow.is_tec,
      is_geo: duplicateRow.is_geo,
      is_rev: duplicateRow.is_rev,
      is_campo: duplicateRow.is_campo,
      created_by: duplicateRow.created_by,
      created_at: now,
      updated_by: currentUserName,
      updated_at: now,
    };

    void (async () => {
      try {
        const { data, error } = await (supabase as any)
          .from("dashboard_project_card_duplicates")
          .insert(payload)
          .select("*")
          .single();
        if (error) throw error;

        const savedRow = {
          ...duplicateRow,
          ...(data as Partial<ProjectCardRow>),
          id: data.id,
          is_duplicate: true,
          auto_estimated_hours: automaticHours,
          manual_estimated_hours: manualHours,
          total_estimated_hours: manualHours ?? automaticHours,
        } as ProjectCardRow;

        setItems((previous) =>
          previous.map((item) =>
            item.key === tempId
              ? { ...optimisticCard, key: savedRow.id, card: savedRow }
              : item,
          ),
        );
        qc.setQueryData<ProjectCardRow[]>(["dashboard", "cards"], (previous) =>
          previous
            ? previous.map((row) => (row.id === tempId ? savedRow : row))
            : [savedRow],
        );
        toast.success("Card duplicado neste quadro.");
        void qc.invalidateQueries({ queryKey: ["dashboard", "cards"] });
      } catch (error) {
        setItems((previous) => previous.filter((item) => item.key !== tempId));
        qc.setQueryData<ProjectCardRow[]>(["dashboard", "cards"], (previous) =>
          previous?.filter((row) => row.id !== tempId),
        );
        toast.error(
          "Não foi possível duplicar o card: " +
            (error instanceof Error ? error.message : String(error)),
        );
      }
    })();
  };

  const handleDeleteDuplicateCard = async (it: DashboardCard) => {
    if (!it.card?.id || it.card.is_duplicate !== true) return;

    const duplicateId = it.card.id;
    setOpenCard(null);
    setItems((previous) => previous.filter((item) => item.key !== it.key));
    qc.setQueryData<ProjectCardRow[]>(["dashboard", "cards"], (previous) =>
      previous?.filter((row) => row.id !== duplicateId),
    );

    try {
      const { data, error } = await (supabase as any)
        .from("dashboard_project_card_duplicates")
        .delete()
        .eq("id", duplicateId)
        .select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("A cópia não foi encontrada ou não pôde ser excluída.");
      toast.success("Cópia excluída.");
      void qc.invalidateQueries({ queryKey: ["dashboard", "cards"] });
    } catch (error) {
      setItems((previous) =>
        previous.some((item) => item.key === it.key) ? previous : [...previous, it],
      );
      qc.setQueryData<ProjectCardRow[]>(["dashboard", "cards"], (previous) =>
        previous?.some((row) => row.id === duplicateId)
          ? previous
          : [...(previous ?? []), it.card!],
      );
      setOpenCard(it);
      toast.error("Não foi possível excluir a cópia: " + (error as Error).message);
    }
  };

  const moveCardToLane = async (it: DashboardCard, laneId: string | null) => {
    const destKey = laneId ?? UNASSIGNED_LANE;
    const position = (grouped.get(destKey) ?? []).filter((c) => c.key !== it.key).length;
    const prevItems = items;
    const prevCards = qc.getQueryData<ProjectCardRow[]>(["dashboard", "cards"]);

    // Atualização otimista simultânea (estado local + cache). O cancelamento
    // evita que um refetch em andamento traga a fila antiga e faça o card
    // "voltar" para a origem antes de se restabelecer no destino.
    await qc.cancelQueries({ queryKey: ["dashboard", "cards"] });
    setItems((prev) =>
      prev.map((i) =>
        i.key === it.key
          ? {
              ...i,
              lane_id: laneId,
              position,
              card: (i.card
                ? { ...i.card, lane_id: laneId, position, manually_positioned: true }
                : { lane_id: laneId, position, manually_positioned: true }) as ProjectCardRow,
            }
          : i,
      ),
    );
    qc.setQueryData<ProjectCardRow[]>(["dashboard", "cards"], (old) =>
      old?.map((c) => {
        const isTarget = it.card?.id
          ? c.id === it.card.id
          : !c.is_duplicate &&
            sameAssigneeName(c.assignee_name, assignee) &&
            c.runrunit_project_id === it.runrunit_project_id;
        return isTarget
          ? { ...c, lane_id: laneId, position, manually_positioned: true }
          : c;
      }),
    );

    const r = await bulkUpdateCardPositions([
      {
        id: it.card?.id ?? null,
        is_duplicate: it.card?.is_duplicate === true,
        runrunit_project_id: it.runrunit_project_id,
        assignee_name: assignee,
        lane_id: laneId,
        position,
        updated_by: currentUserName,
        manually_positioned: true,
      },
    ]);
    if (r.failed > 0) {
      setItems(prevItems);
      if (prevCards) qc.setQueryData(["dashboard", "cards"], prevCards);
      toast.error("O card não foi movido: " + (r.errors[0]?.message ?? "erro desconhecido"));
    } else {
      const title = laneId ? lanesSorted.find((l) => l.id === laneId)?.title : "Sem fila";
      toast.success(`Card enviado para "${title ?? "fila"}"`);
    }
    // Sincronização em segundo plano, sem bloquear a interação.
    void qc.invalidateQueries({ queryKey: ["dashboard", "cards"] });
  };

  const moveCardToDeliveryLane = async (it: DashboardCard) => {
    const desired = it.project.desired_delivery_date as string | null;
    if (!desired) {
      toast.warning("Este projeto não tem data de entrega.");
      return;
    }
    let antecedence = 0;
    try {
      antecedence = await fetchBoardAntecedence(assignee);
    } catch {
      antecedence = 0;
    }
    const title = targetLaneTitleFor(desired, antecedence);
    const lane = title
      ? lanesSorted.find((l) => l.title.trim().toLowerCase() === title.toLowerCase())
      : undefined;
    if (!lane) {
      toast.warning(`Não existe a fila "${title ?? "do mês"}" neste quadro.`);
      return;
    }
    if (it.lane_id === lane.id) {
      toast.info(`O card já está em "${lane.title}".`);
      return;
    }
    await moveCardToLane(it, lane.id);
  };

  const suspendProject = async (it: DashboardCard) => {
    if (
      !window.confirm(
        `Suspender "${it.project.project_name}" em todos os quadros? Os cards irão para a fila "${SUSPENDED_LANE_TITLE}".`,
      )
    )
      return;
    try {
      // Regra única (Kanban e Calendário): suspenso vai para o topo da fila
      // de suspensos de cada quadro; "Sem fila" só se ela não puder ser obtida.
      const suspendedLane = await ensureSuspendedLane([...allLanes], assignee).catch(() => null);
      const suspendedLaneId = suspendedLane?.id ?? null;
      await setProjectStatusAllBoards(it.runrunit_project_id, "suspenso", currentUserName);
      if (!it.card?.id) {
        await upsertCard({
          runrunit_project_id: it.runrunit_project_id,
          assignee_name: assignee,
          status: "suspenso",
          lane_id: suspendedLaneId,
          updated_by: currentUserName,
        });
      }
      setItems((prev) =>
        prev.map((i) =>
          i.runrunit_project_id === it.runrunit_project_id
            ? {
                ...i,
                status: "suspenso" as CardStatus,
                lane_id: suspendedLaneId,
                position: -1,
                card: i.card
                  ? { ...i.card, status: "suspenso" as CardStatus, lane_id: suspendedLaneId, position: -1, manually_positioned: true }
                  : i.card,
              }
            : i,
        ),
      );
      toast.success("Projeto suspenso em todos os quadros");
    } catch (e) {
      toast.error("Falha ao suspender projeto: " + (e as Error).message);
    }
    await qc.invalidateQueries({ queryKey: ["dashboard", "lanes"] });
    await qc.invalidateQueries({ queryKey: ["dashboard", "cards"] });
    await qc.invalidateQueries({ queryKey: ["dashboard", "projects"] });
  };

  /**
   * Envia TODOS os cards do projeto (todos os quadros) para a fila mensal da
   * data de entrega, respeitando a antecedência de cada quadro. Cards
   * suspensos voltam para "a iniciar"; concluídos não são alterados.
   */
  const moveProjectToDeliveryAllBoards = async (it: DashboardCard) => {
    const desired = it.project.desired_delivery_date as string | null;
    if (!desired) {
      toast.warning("Este projeto não tem data de entrega.");
      return;
    }
    try {
      const r = await sendProjectToDeliveryAllBoards(it.runrunit_project_id, desired, currentUserName);
      if (r.total === 0) {
        toast.warning("Nenhum card encontrado para este projeto.");
        return;
      }
      if (r.moved > 0) toast.success(`${r.moved} card(s) enviados para a fila da data de entrega`);
      if (r.missing.length) toast.warning(`Fila inexistente em: ${r.missing.join(", ")}`);
      if (r.failed.length) toast.error(`Falha ao mover em: ${r.failed.join(", ")}`);
      if (r.moved === 0 && !r.missing.length && !r.failed.length) toast.info("Nenhum card precisou ser movido.");
    } catch (e) {
      toast.error("Falha ao enviar para a data de entrega: " + (e as Error).message);
    }
    await qc.invalidateQueries({ queryKey: ["dashboard", "cards"] });
    await qc.invalidateQueries({ queryKey: ["dashboard", "projects"] });
  };

  const cardActions: CardActions = {
    lanes: lanesSorted.map((l) => ({ id: l.id, title: l.title })),
    onMoveProjectToDeliveryAllBoards: moveProjectToDeliveryAllBoards,
    onSuspendProject: suspendProject,
    onMoveToLane: moveCardToLane,
    onMoveToDeliveryLane: moveCardToDeliveryLane,
    onDuplicateProjectCard: duplicateProjectCard,
  };

  const handleAddLane = () => {
    setIsNewLaneDialogOpen(true);
  };

  const handleCreateLane = async (title: string) => {
    const lane = await createLane(assignee, title, lanesSorted.length);
    await qc.invalidateQueries({ queryKey: ["dashboard", "lanes"] });
    toast.success(`Fila "${lane.title}" criada`);
    return lane;
  };

  const handleOpenExistingLane = (laneId: string) => {
    setIsNewLaneDialogOpen(false);
    requestAnimationFrame(() => {
      document
        .querySelector(`[data-lane-id="${laneId}"]`)
        ?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    });
  };

  const handleStatusChange = async (it: DashboardCard, status: CardStatus) => {
    // Quando o status vira "concluído", tenta mover para a fila "Concluídos"
    // do quadro do responsável (se existir). Caso contrário mantém a fila atual.
    let targetLaneId: string | null | undefined = undefined;
    if (status === "concluído") {
      const lane = findLaneByTitleLib(allLanes, assignee, ["Concluídos", "Concluidos"]);
      if (lane) targetLaneId = lane.id;
    }
    setItems((prev) =>
      prev.map((i) =>
        i.key === it.key
          ? { ...i, status, lane_id: targetLaneId !== undefined ? targetLaneId : i.lane_id }
          : i,
      ),
    );
    try {
      const patch = {
        status,
        updated_by: currentUserName,
        ...(targetLaneId !== undefined ? { lane_id: targetLaneId } : {}),
      };
      if (it.card?.id) {
        await updateCard(it.card.id, patch, it.card.is_duplicate === true);
      } else {
        await upsertCard({
          runrunit_project_id: it.runrunit_project_id,
          assignee_name: assignee,
          ...patch,
        });
      }
      await qc.invalidateQueries({ queryKey: ["dashboard", "cards"] });
    } catch (e) {
      toast.error("Falha ao atualizar status: " + (e as Error).message);
    }
  };

  const handleAddComment = async (it: DashboardCard, body: string) => {
    let sourceCard = it.card;
    if (!sourceCard?.id) {
      sourceCard = await upsertCard({
        runrunit_project_id: it.runrunit_project_id,
        assignee_name: it.assignee_name,
        lane_id: it.lane_id,
        status: it.status,
        updated_by: currentUserName,
      });
      const persistedItem = { ...it, key: sourceCard.id, card: sourceCard };
      setItems((previous) =>
        previous.map((item) => (item.key === it.key ? persistedItem : item)),
      );
      setOpenCard((previous) =>
        previous?.key === it.key ? persistedItem : previous,
      );
      qc.setQueryData<ProjectCardRow[]>(["dashboard", "cards"], (previous) =>
        previous
          ? [...previous.filter((row) => row.id !== sourceCard!.id), sourceCard!]
          : [sourceCard!],
      );
    }

    const isDuplicate = sourceCard.is_duplicate === true;
    const { data, error } = await (supabase as any)
      .from("dashboard_card_comments")
      .insert({
        card_id: sourceCard.id,
        is_duplicate: isDuplicate,
        author: currentUserName || it.assignee_name || "Usuário",
        body,
      })
      .select("id,card_id,is_duplicate,author_user_id,body,author,created_at,edited_at,edited_by,deleted_at,deleted_by")
      .single();

    if (error) throw error;
    return data as DashboardCardComment;
  };

  const handleEditComment = async (
    it: DashboardCard,
    commentId: string,
    body: string,
  ): Promise<DashboardCardComment> => {
    if (!it.card?.id) throw new Error("O card não foi salvo.");

    const { data, error } = await (supabase as any)
      .from("dashboard_card_comments")
      .update({
        body,
        edited_at: new Date().toISOString(),
        edited_by: currentUserName || it.assignee_name || "Usuário",
      })
      .eq("id", commentId)
      .eq("card_id", it.card.id)
      .eq("is_duplicate", it.card.is_duplicate === true)
      .is("deleted_at", null)
      .select("id,card_id,is_duplicate,author_user_id,body,author,created_at,edited_at,edited_by,deleted_at,deleted_by")
      .single();

    if (error) throw error;
    return data as DashboardCardComment;
  };

  const handleDeleteComment = async (
    it: DashboardCard,
    commentId: string,
  ): Promise<DashboardCardComment> => {
    if (!it.card?.id) throw new Error("O card não foi salvo.");

    const { data, error } = await (supabase as any)
      .from("dashboard_card_comments")
      .update({
        deleted_at: new Date().toISOString(),
        deleted_by: currentUserName || it.assignee_name || "Usuário",
      })
      .eq("id", commentId)
      .eq("card_id", it.card.id)
      .eq("is_duplicate", it.card.is_duplicate === true)
      .is("deleted_at", null)
      .select("id,card_id,is_duplicate,author_user_id,body,author,created_at,edited_at,edited_by,deleted_at,deleted_by")
      .single();

    if (error) throw error;
    return data as DashboardCardComment;
  };

  const handleSaveClassifications = async (
    it: DashboardCard,
    classifications: { is_tec: boolean; is_geo: boolean; is_rev: boolean; is_campo: boolean },
  ) => {
    const prevItems = items;
    const prevOpenCard = openCard;
    const prevCards = qc.getQueryData<ProjectCardRow[]>(["dashboard", "cards"]);

    // Otimista: reflete a escolha na hora, sem esperar rede nem recarregamento.
    const optimisticCard = {
      ...(it.card ?? { runrunit_project_id: it.runrunit_project_id, assignee_name: it.assignee_name }),
      ...classifications,
      updated_by: currentUserName,
    } as ProjectCardRow;
    const optimisticItem = { ...it, card: optimisticCard };
    setItems((previous) =>
      previous.map((item) => (item.key === it.key ? optimisticItem : item)),
    );
    setOpenCard((previous) => (previous?.key === it.key ? optimisticItem : previous));
    qc.setQueryData<ProjectCardRow[]>(["dashboard", "cards"], (old) =>
      old?.map((c) => {
        const isTarget = it.card?.is_duplicate
          ? c.id === it.card.id
          : !c.is_duplicate &&
            sameAssigneeName(c.assignee_name, it.assignee_name) &&
            c.runrunit_project_id === it.runrunit_project_id;
        return isTarget ? { ...c, ...classifications, updated_by: currentUserName } : c;
      }),
    );

    try {
      let savedCard: ProjectCardRow;
      if (it.card?.id) {
        await updateCard(
          it.card.id,
          {
            ...classifications,
            updated_by: currentUserName,
            updated_at: new Date().toISOString(),
          },
          it.card.is_duplicate === true,
        );
        savedCard = { ...it.card, ...classifications, updated_by: currentUserName };
      } else {
        savedCard = await upsertCard({
          runrunit_project_id: it.runrunit_project_id,
          assignee_name: it.assignee_name,
          ...classifications,
          updated_by: currentUserName,
        });
      }
      const updatedCard = { ...it, card: savedCard };
      setItems((previous) =>
        previous.map((item) => (item.key === it.key ? updatedCard : item)),
      );
      setOpenCard((previous) => (previous?.key === it.key ? updatedCard : previous));
      // Libera o botão e confirma assim que este card foi gravado; o refetch
      // roda em segundo plano sem prender a interface.
      toast.success("Classificações salvas");
      void qc.invalidateQueries({ queryKey: ["dashboard", "cards"] });
    } catch (e) {
      setItems(prevItems);
      setOpenCard(prevOpenCard);
      if (prevCards) qc.setQueryData(["dashboard", "cards"], prevCards);
      toast.error("Falha ao salvar classificações: " + (e as Error).message);
      throw e;
    }
  };

  const handleSaveManualEstimate = async (it: DashboardCard, hours: number | null) => {
    try {
      let baseCard = it.card;
      if (!baseCard?.id) {
        baseCard = await upsertCard({
          runrunit_project_id: it.runrunit_project_id,
          assignee_name: it.assignee_name,
          updated_by: currentUserName,
        });
      }
      const saved = await saveManualEstimate(
        baseCard.id,
        hours,
        currentUserName,
        baseCard.is_duplicate === true,
      );
      const auto = baseCard.auto_estimated_hours ?? (it.card?.manual_estimated_hours == null ? it.card?.total_estimated_hours : null) ?? null;
      const savedCard: ProjectCardRow = {
        ...baseCard,
        auto_estimated_hours: auto,
        manual_estimated_hours: saved,
        total_estimated_hours: saved ?? auto,
      };
      const updatedCard = { ...it, card: savedCard };
      setItems((previous) => previous.map((item) => (item.key === it.key ? updatedCard : item)));
      setOpenCard((previous) => (previous?.key === it.key ? updatedCard : previous));
      await qc.invalidateQueries({ queryKey: ["dashboard", "cards"] });
      toast.success(saved == null ? "Estimativa automática restaurada" : "Estimativa manual salva");
    } catch (e) {
      toast.error("Falha ao salvar estimativa: " + (e as Error).message);
      throw e;
    }
  };

  // Find lane by title (case-insensitive) for an assignee
  const findLaneByTitle = (assigneeName: string, titles: string[]): Lane | null =>
    findLaneByTitleLib(allLanes, assigneeName, titles);

  const handleSendForReview = async (it: DashboardCard, reviewer: string) => {
    try {
      // Ensure original card exists so we have source_card_id
      const sourceCard = await upsertCard({
        runrunit_project_id: it.runrunit_project_id,
        assignee_name: assignee,
        status: "em revisão",
        review_status: "aguardando revisão",
        review_requested_to: reviewer,
        review_requested_by: currentUserName || assignee,
        correction_note: null,
        updated_by: currentUserName,
      });
      // Place review demand in reviewer's "Para revisar" lane if it exists
      const targetLane = findLaneByTitle(reviewer, ["Para revisar", "Para Revisar"]);
      await createReview({
        runrunit_project_id: it.runrunit_project_id,
        source_card_id: sourceCard.id,
        original_assignee_name: assignee,
        reviewer_name: reviewer,
        requested_by_name: currentUserName || assignee,
        lane_id: targetLane?.id ?? null,
        position: 0,
      });
      toast.success(`Enviado para revisão de ${reviewer}`);
      qc.invalidateQueries({ queryKey: ["dashboard", "cards"] });
      qc.invalidateQueries({ queryKey: ["dashboard", "reviews"] });
    } catch (e) {
      toast.error("Falha ao enviar para revisão: " + (e as Error).message);
    }
  };

  const handleApproveReview = async (r: ReviewRow) => {
    try {
      const concluidoLane = findLaneByTitle(r.original_assignee_name, ["Concluídos", "Concluidos"]);
      await updateReview(r.id, {
        review_status: "aprovado",
        finished_at: new Date().toISOString(),
      });
      await upsertCard({
        runrunit_project_id: r.runrunit_project_id,
        assignee_name: r.original_assignee_name,
        status: "concluído",
        review_status: "aprovado",
        review_requested_to: null,
        correction_note: null,
        lane_id: concluidoLane?.id ?? undefined,
        updated_by: currentUserName,
      });
      toast.success("Card aprovado");
      qc.invalidateQueries({ queryKey: ["dashboard", "cards"] });
      qc.invalidateQueries({ queryKey: ["dashboard", "reviews"] });
    } catch (e) {
      toast.error("Falha ao aprovar: " + (e as Error).message);
    }
  };

  const handleRequestCorrectionReview = async (r: ReviewRow, note: string) => {
    try {
      const corrigirLane = findLaneByTitle(r.original_assignee_name, ["A corrigir", "A Corrigir"]);
      await updateReview(r.id, {
        review_status: "correção solicitada",
        correction_note: note,
        finished_at: new Date().toISOString(),
      });
      await upsertCard({
        runrunit_project_id: r.runrunit_project_id,
        assignee_name: r.original_assignee_name,
        status: "em correção",
        review_status: "correção solicitada",
        review_requested_to: null,
        correction_note: note,
        lane_id: corrigirLane?.id ?? undefined,
        updated_by: currentUserName,
      });
      toast.success("Correção solicitada");
      qc.invalidateQueries({ queryKey: ["dashboard", "cards"] });
      qc.invalidateQueries({ queryKey: ["dashboard", "reviews"] });
    } catch (e) {
      toast.error("Falha ao solicitar correção: " + (e as Error).message);
    }
  };

  // Usa vars repassadas pelo DashboardPage (fonte única de verdade para densidade)
  const effectiveDensityVars = densityVars ?? undefined;

  return (
    <>
      <div
        className={readOnly ? "contents [&_*]:!cursor-default" : "contents"}
        style={effectiveDensityVars}
      >
        {/* Barra horizontal compacta — topo do Kanban, fixed fora do container vertical, proxy da rolagem horizontal real */}
        {isActive && !horizontal && kanbanContentWidth > 0 && (
          <div
            ref={kanbanProxyRef}
            onScroll={onKanbanProxyScroll}
            className="fixed top-[3.5rem] left-1/2 z-40 w-[calc(100%-2rem)] max-w-[1600px] -translate-x-1/2 overflow-x-auto overflow-y-hidden rounded-full border border-border/40 bg-background/95 shadow-sm backdrop-blur-sm [scrollbar-width:thin] [&::-webkit-scrollbar]:h-[6px] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border/60 [&::-webkit-scrollbar-track]:bg-transparent"
            aria-label="Rolagem horizontal do Kanban"
          >
            <div style={{ width: kanbanContentWidth, height: 1 }} aria-hidden="true" />
          </div>
        )}
        {showDiagnostic && (
          <details
            open
            className="fixed right-3 top-16 z-[60] max-h-[80vh] w-[min(96vw,680px)] overflow-auto rounded-md border border-orange-500/60 bg-background/95 p-3 text-[11px] shadow-xl backdrop-blur-sm"
          >
            <summary className="cursor-pointer font-semibold text-orange-700">
              [DIAGNÓSTICO TEMPORÁRIO] Laura Fernandes / 3733527
            </summary>
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={copyDiagnostic}
                className="rounded bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-500 focus:ring-offset-1"
              >
                Copiar diagnóstico
              </button>
              {diagnosticCopied && (
                <span className="font-semibold text-green-700" role="status">
                  Diagnóstico copiado!
                </span>
              )}
            </div>
            <pre className="mt-2 whitespace-pre-wrap break-words font-mono">
              {JSON.stringify(diagnosticPayload, null, 2)}
            </pre>
          </details>
        )}
        <CardActionsContext.Provider value={readOnly ? null : cardActions}>
        <DndContext
          sensors={sensors}
          collisionDetection={kanbanCollisionDetection}
          onDragStart={readOnly ? undefined : onDragStart}
          onDragOver={readOnly ? undefined : onDragOver}
          onDragEnd={readOnly ? undefined : onDragEnd}
          autoScroll={{
            threshold: { x: 0.18, y: 0.15 },
            acceleration: 4,
            interval: 16,
          }}
        >
          <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
            <div aria-hidden="true" className="h-3 shrink-0" />
            <div
              ref={mainScrollRef}
              onScroll={onMainScroll}
              className={`flex-1 min-h-0 ${
                horizontal
                  ? "overflow-x-hidden overflow-y-auto [scrollbar-width:thin]"
                  : "overflow-x-auto overflow-y-hidden [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
              } ${readOnly ? "[&_button]:pointer-events-none" : ""}`}
            >
              <div
                ref={innerRef}
                className={horizontal ? "flex flex-col w-full min-w-0" : "flex h-full min-w-max"}
                style={{ gap: "var(--kb-gap)", padding: "var(--kb-pad)" }}
              >
                <LaneColumn
                  key="__unassigned__"
                  laneId="__unassigned__"
                  title="Sem fila"
                  cards={grouped.get("__unassigned__") ?? []}
                  reviews={reviewsByLane.get("__unassigned__") ?? []}
                  demands={demandsByLane.get("__unassigned__") ?? []}
                  projectNameById={projectNameById}
                  onApproveReview={handleApproveReview}
                  onRequestCorrectionReview={(r) => setCorrectionReview(r)}
                  onStatusChange={handleStatusChange}
                  onOpenCard={setOpenCard}
                  onOpenDemand={setOpenDemand}
                  isUnassigned
                  assigneeName={assignee}
                  isAdmin={isAdmin}
                  onOpenBoardSettings={() => {
                    setBoardAntecedenceDraft(String(boardAntecedence));
                    setIsBoardSettingsOpen(true);
                  }}
                  orientation={orientation}
                />

                <SortableContext
                  id="lanes-horizontal"
                  items={localLanes.map((l) => `laneItem:${l.id}`)}
                  strategy={horizontalListSortingStrategy}
                >
                  {localLanes.map((lane) => (
                    <SortableLaneColumn
                      key={lane.id}
                      lane={lane}
                      cards={grouped.get(lane.id) ?? []}
                      reviews={reviewsByLane.get(lane.id) ?? []}
                      demands={demandsByLane.get(lane.id) ?? []}
                      projectNameById={projectNameById}
                      onApproveReview={handleApproveReview}
                      onRequestCorrectionReview={(r) => setCorrectionReview(r)}
                      onStatusChange={handleStatusChange}
                      onOpenCard={setOpenCard}
                      onOpenDemand={setOpenDemand}
                      isAdmin={isAdmin}
                      onRename={async (newTitle) => {
                        try {
                          await updateLane(lane.id, { title: newTitle });
                          await qc.invalidateQueries({ queryKey: ["dashboard", "lanes"] });
                        } catch (e) {
                          toast.error("Falha ao renomear: " + (e as Error).message);
                        }
                      }}
                      onDelete={async () => {
                        if (!window.confirm(`Excluir a fila "${lane.title}"?`)) return;
                        try {
                          await deleteLane(lane.id);
                          await qc.invalidateQueries({ queryKey: ["dashboard", "lanes"] });
                          await qc.invalidateQueries({ queryKey: ["dashboard", "cards"] });
                          toast.success("Fila excluída");
                        } catch (e) {
                          toast.error("Falha ao excluir: " + (e as Error).message);
                        }
                      }}
                      onOpenWeekly={() => setWeeklyLane(lane)}
                      orientation={orientation}
                    />
                  ))}
                </SortableContext>
                {!readOnly && (
                  <button
                    onClick={handleAddLane}
                    style={horizontal ? undefined : { width: "var(--kb-col)" }}
                    className={cn(
                      "rounded-lg border-2 border-dashed border-border text-muted-foreground hover:text-foreground hover:border-primary/50 transition-colors flex items-center justify-center gap-2 text-sm h-12",
                      horizontal ? "w-full" : "shrink-0",
                    )}
                  >
                    <Plus className="h-4 w-4" /> Adicionar fila
                  </button>
                )}
              </div>
            </div>
          </div>

          <DragOverlay>
            {activeCard ? (
              <ProjectCardView
                card={activeCard}
                onStatusChange={() => {}}
                onOpenCard={() => {}}
                dragging
                isAdmin={isAdmin}
              />
            ) : null}
          </DragOverlay>
        </DndContext>
        </CardActionsContext.Provider>
      </div>

      {/* Card details modal */}
      <CardDetailsDialog
        card={openCard}
        onClose={() => setOpenCard(null)}
        onAddComment={handleAddComment}
        onEditComment={handleEditComment}
        onDeleteComment={handleDeleteComment}
        currentUserName={currentUserName}
        commentOwnerUserId={commentOwnerUserId}
        onSaveClassifications={handleSaveClassifications}
        onSaveManualEstimate={handleSaveManualEstimate}
        onDeleteDuplicate={handleDeleteDuplicateCard}
        readOnly={readOnly}
        onStatusChange={handleStatusChange}
        onSendForReview={(c) => {
          setOpenCard(null);
          setReviewCard(c);
        }}
      />

      <SendForReviewDialog
        card={reviewCard}
        onClose={() => setReviewCard(null)}
        reviewerOptions={reviewerOptions.filter((r) => r !== assignee)}
        onConfirm={(c, reviewer) => {
          handleSendForReview(c, reviewer);
          setReviewCard(null);
        }}
      />

      <RequestCorrectionDialog
        review={correctionReview}
        onClose={() => setCorrectionReview(null)}
        onConfirm={(r, note) => {
          handleRequestCorrectionReview(r, note);
          setCorrectionReview(null);
        }}
      />

      <NewLaneDialog
        open={isNewLaneDialogOpen}
        onOpenChange={setIsNewLaneDialogOpen}
        assignee={assignee}
        lanes={lanes}
        onCreate={handleCreateLane}
        onOpenExisting={handleOpenExistingLane}
      />

      <Dialog open={isBoardSettingsOpen} onOpenChange={setIsBoardSettingsOpen}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Settings className="h-5 w-5" />
              Configurações do quadro
            </DialogTitle>
            <DialogDescription>
              Defina a antecedência para o quadro de{" "}
              <span className="font-medium text-foreground">{assignee}</span>.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="flex items-center gap-3">
              <label className="text-sm font-medium whitespace-nowrap">
                Antecedência para posicionamento:
              </label>
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  min={0}
                  step={1}
                  value={boardAntecedenceDraft}
                  onChange={(e) => setBoardAntecedenceDraft(e.target.value.replace(/[^0-9]/g, ""))}
                  className="w-20 h-9 text-center"
                  placeholder="0"
                />
                <span className="text-sm text-muted-foreground">dias</span>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground bg-muted/30 rounded-md px-3 py-2">
              Os cards deste quadro serão posicionados{" "}
              <span className="font-medium text-foreground">
                {boardAntecedenceDraft || "0"} dias
              </span>{" "}
              antes da data de entrega desejada.
            </p>
            <p className="text-[11px] text-muted-foreground">
              Exemplo: entrega 03/07/2026 com 30 dias → posicionamento 03/06/2026 (fila JUNHO/2026).
              A data exibida no card continua 03/07/2026.
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => setIsBoardSettingsOpen(false)}
              disabled={boardAntecedenceSaving}
            >
              Cancelar
            </Button>
            <Button onClick={handleSaveBoardAntecedence} disabled={boardAntecedenceSaving}>
              {boardAntecedenceSaving ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {weeklyLane && (
        <WeeklyPlanView
          open
          onClose={() => setWeeklyLane(null)}
          assigneeName={assignee}
          monthTitle={weeklyLane.title}
          cards={grouped.get(weeklyLane.id) ?? []}
          demands={demandsByLane.get(weeklyLane.id) ?? []}
          onOpenCard={setOpenCard}
          onOpenDemand={setOpenDemand}
          onStatusChange={handleStatusChange}
          readOnly={readOnly}
          isAdmin={isAdmin}
        />
      )}

      {/* Renderizado por último para ficar acima do planejamento semanal. */}
      <DemandCardDialog card={openDemand} onClose={() => setOpenDemand(null)} />
    </>
  );
}

function NewLaneDialog({
  open,
  onOpenChange,
  assignee,
  lanes,
  onCreate,
  onOpenExisting,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  assignee: string;
  lanes: Lane[];
  onCreate: (title: string) => Promise<Lane>;
  onOpenExisting: (laneId: string) => void;
}) {
  const [mode, setMode] = useState<"monthly" | "custom">("monthly");
  const [month, setMonth] = useState("1");
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [customTitle, setCustomTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [serverConflict, setServerConflict] = useState<Lane | null>(null);

  useEffect(() => {
    if (!open) return;
    const next = new Date();
    next.setDate(1);
    next.setMonth(next.getMonth() + 1);
    setMode("monthly");
    setMonth(String(next.getMonth() + 1));
    setYear(String(next.getFullYear()));
    setCustomTitle("");
    setSaving(false);
    setError(null);
    setServerConflict(null);
  }, [open]);

  const yearOptions = useMemo(() => {
    const current = new Date().getFullYear();
    return Array.from({ length: 12 }, (_, index) => current - 2 + index);
  }, []);

  const monthlyValue = useMemo(() => {
    const monthNumber = Number(month);
    const yearNumber = Number(year);
    if (!Number.isInteger(monthNumber) || !Number.isInteger(yearNumber)) return "";
    return monthlyLaneTitle(
      `${yearNumber}-${String(monthNumber).padStart(2, "0")}-01`,
    );
  }, [month, year]);

  const customValue = normalizeLaneTitle(customTitle);
  const finalTitle = mode === "monthly" ? monthlyValue : customValue;
  const customParsed = parseMonthlyLaneTitle(customValue);
  const normalizedHint =
    mode === "custom" && customParsed && customParsed.title !== customTitle.trim()
      ? customParsed.title
      : null;

  useEffect(() => {
    setServerConflict(null);
  }, [finalTitle]);

  const conflict = useMemo(
    () =>
      finalTitle
        ? findMonthlyLaneConflict(lanes, assignee, finalTitle)
        : null,
    [assignee, finalTitle, lanes],
  );
  const conflictLane = serverConflict ?? conflict;
  const canSubmit = Boolean(finalTitle) && !conflictLane && !saving;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setSaving(true);
    setError(null);
    try {
      await onCreate(finalTitle);
      onOpenChange(false);
    } catch (e) {
      if (e instanceof MonthlyLaneConflictError) {
        setServerConflict(e.existingLane);
        setError(e.message);
      } else {
        setError((e as Error).message);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>Adicionar fila</DialogTitle>
          <DialogDescription>
            Crie uma fila mensal padronizada ou uma fila personalizada para{" "}
            <span className="font-medium text-foreground">{assignee}</span>.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-muted/30 p-1">
            <button
              type="button"
              onClick={() => setMode("monthly")}
              className={cn(
                "flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                mode === "monthly"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <CalendarDays className="h-4 w-4" />
              Fila mensal
            </button>
            <button
              type="button"
              onClick={() => setMode("custom")}
              className={cn(
                "flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                mode === "custom"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Plus className="h-4 w-4" />
              Fila personalizada
            </button>
          </div>

          {mode === "monthly" ? (
            <div className="space-y-3">
              <div className="grid grid-cols-[1fr_120px] gap-3">
                <div className="space-y-1.5">
                  <span className="text-sm font-medium">Mês</span>
                  <Select value={month} onValueChange={setMonth}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o mês" />
                    </SelectTrigger>
                    <SelectContent>
                      {MONTH_NAMES_PT.map((name, index) => (
                        <SelectItem key={name} value={String(index + 1)}>
                          {name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <span className="text-sm font-medium">Ano</span>
                  <Select value={year} onValueChange={setYear}>
                    <SelectTrigger>
                      <SelectValue placeholder="Ano" />
                    </SelectTrigger>
                    <SelectContent>
                      {yearOptions.map((option) => (
                        <SelectItem key={option} value={String(option)}>
                          {option}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="rounded-md border border-border bg-muted/30 px-3 py-2 text-sm">
                Prévia:{" "}
                <span className="font-semibold text-foreground">{monthlyValue || "—"}</span>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <span className="text-sm font-medium">Nome da fila</span>
              <Input
                value={customTitle}
                onChange={(event) => setCustomTitle(event.target.value)}
                placeholder="Ex.: Demandas especiais"
                autoFocus
                onKeyDown={(event) => {
                  if (event.key === "Enter") void handleSubmit();
                }}
              />
              {customTitle.trim() && (
                <div className="rounded-md border border-border bg-muted/30 px-3 py-2 text-sm">
                  Prévia:{" "}
                  <span className="font-semibold text-foreground">{customValue || "—"}</span>
                </div>
              )}
              {normalizedHint && (
                <p className="text-xs text-muted-foreground">
                  Fila mensal reconhecida e padronizada automaticamente como{" "}
                  <span className="font-medium text-foreground">{normalizedHint}</span>.
                </p>
              )}
            </div>
          )}

          {conflictLane && (
            <div
              role="alert"
              className="rounded-md border border-amber-500/50 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-100"
            >
              <div className="flex gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="space-y-1">
                  <p>
                    A fila mensal <span className="font-medium">{conflictLane.title}</span> já
                    existe para este responsável.
                  </p>
                  <Button
                    type="button"
                    variant="link"
                    className="h-auto p-0 text-sm"
                    onClick={() => onOpenExisting(conflictLane.id)}
                  >
                    Abrir fila existente
                  </Button>
                </div>
              </div>
            </div>
          )}

          {error && !conflictLane && <p className="text-sm text-destructive">{error}</p>}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Cancelar
          </Button>
          <Button type="button" onClick={handleSubmit} disabled={!canSubmit}>
            {saving ? "Criando..." : "Criar fila"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LaneHeaderMetric({
  label,
  value,
  valueClassName,
  compact,
}: {
  label: string;
  value: string;
  valueClassName?: string;
  compact: boolean;
}) {
  return (
    <div className={cn("flex shrink-0 flex-col leading-none", compact ? "items-end" : "items-center text-center")}>
      <span
        className={cn(
          "font-semibold tabular-nums text-foreground/75",
          compact ? "text-[10px]" : "text-xs font-bold text-foreground",
          valueClassName,
        )}
      >
        {value}
      </span>
      <span
        className={cn(
          "mt-0.5 uppercase tracking-wide text-muted-foreground/50",
          compact ? "text-[8px]" : "text-[8.5px] mt-1 font-medium tracking-wider text-muted-foreground/60",
        )}
      >
        {label}
      </span>
    </div>
  );
}

function LaneColumn({
  lane,
  laneId,
  title,
  cards,
  reviews,
  demands = [],
  projectNameById,
  onApproveReview,
  onRequestCorrectionReview,
  onRename,
  onDelete,
  onStatusChange,
  onOpenCard,
  onOpenDemand,
  isUnassigned,
  dragHandleProps,
  laneSetNodeRef,
  laneStyle,
  isLaneDragging,
  assigneeName,
  isAdmin = false,
  onOpenBoardSettings,
  onOpenWeekly,
  orientation = "vertical",
}: {
  lane?: Lane;
  laneId: string;
  title: string;
  cards: DashboardCard[];
  reviews: ReviewRow[];
  demands?: DemandBoardCard[];
  projectNameById: Map<number, string>;
  onApproveReview: (r: ReviewRow) => void;
  onRequestCorrectionReview: (r: ReviewRow) => void;
  onRename?: (next: string) => void | Promise<void>;
  onDelete?: () => void | Promise<void>;
  onStatusChange: (c: DashboardCard, s: CardStatus) => void;
  onOpenCard: (c: DashboardCard) => void;
  onOpenDemand: (d: DemandBoardCard) => void;
  isUnassigned?: boolean;
  dragHandleProps?: React.HTMLAttributes<HTMLButtonElement> & {
    ref?: (el: HTMLElement | null) => void;
  };
  laneSetNodeRef?: (el: HTMLElement | null) => void;
  laneStyle?: React.CSSProperties;
  isLaneDragging?: boolean;
  assigneeName: string;
  isAdmin?: boolean;
  onOpenBoardSettings?: () => void;
  onOpenWeekly?: () => void;
  orientation?: KanbanOrientation;
}) {
  const horizontal = orientation === "horizontal";
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(title);
  useEffect(() => setDraft(title), [title]);
  const isMonthly = isMonthlyLaneTitle(title);
  const collapsedStorageKey = `dashboard:collapsed-lane:${encodeURIComponent(assigneeName)}:${laneId}`;
  const [isCollapsed, setIsCollapsed] = useState(false);
  useEffect(() => {
    try {
      setIsCollapsed(window.localStorage.getItem(collapsedStorageKey) === "true");
    } catch {
      setIsCollapsed(false);
    }
  }, [collapsedStorageKey]);
  void lane;

  const qc = useQueryClient();

  // Mês atual (data local do browser): borda vermelha discreta, mesmo
  // destaque visual da semana atual na WeeklyPlanView. Sem persistência.
  const now = new Date();
  const currentMonthISO = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
  const isCurrentMonth = monthlyTitleToDateISO(title) === currentMonthISO;
  const [capacity, setCapacity] = useState<number | null>(null);
  const [isCapacityDialogOpen, setIsCapacityDialogOpen] = useState(false);
  const [capacityDraft, setCapacityDraft] = useState("");

  useEffect(() => {
    if (!isMonthly || !assigneeName) {
      setCapacity(null);
      return;
    }
    const isoMonth = monthlyTitleToDateISO(title);
    if (!isoMonth) return;
    fetchUserCapacity(assigneeName, isoMonth).then((data) => {
      setCapacity(data?.capacity_hours ?? null);
    });
  }, [isMonthly, assigneeName, title]);

  const workedRange = useMemo(() => monthTitleToRange(title), [title]);
  const { data: workedRows } = useQuery({
    queryKey: [
      "dashboard",
      "worked-hours",
      "month",
      normalizeAssigneeName(assigneeName),
      workedRange?.start ?? "none",
    ],
    queryFn: () => fetchDailyWorkedHours(workedRange ?? undefined),
    enabled: isMonthly && !!workedRange,
  });
  const workedByAssignee = useMemo(() => aggregateWorkedHours(workedRows ?? []), [workedRows]);
  const workedHours = useMemo(
    () => secondsToHours(workedByAssignee.get(normalizeAssigneeName(assigneeName))?.totalSeconds ?? 0),
    [assigneeName, workedByAssignee],
  );

  // Horas planejadas da coluna — recalculadas sempre que os cards mudam,
  // portanto atualizam em tempo real ao mover cards entre colunas.
  // Demandas Avulsas somam apenas as horas INDIVIDUAIS do responsável desta
  // fila — as horas nunca são divididas entre as pessoas da demanda.
  const plannedHours = useMemo(
    () =>
      sumLaneEstimatedHours(cards) + demands.reduce((acc, d) => acc + (Number(d.ownHours) || 0), 0),
    [cards, demands],
  );

  const capacitySummary = useMemo(
    () => ({
      plannedHours,
      capacityHours: capacity,
    }),
    [plannedHours, capacity],
  );

  const overCapacity = isOverCapacity(capacitySummary);
  const excess = getCapacityExcess(capacitySummary);

  const handleSaveCapacity = async () => {
    const hours = parseFloat(capacityDraft);
    if (isNaN(hours)) {
      toast.error("Por favor, insira um número válido.");
      return;
    }
    try {
      const isoMonth = monthlyTitleToDateISO(title);
      if (!isoMonth) throw new Error("Título de fila inválido para capacidade");
      await upsertUserCapacity(assigneeName, isoMonth, hours);
      setCapacity(hours);
      setIsCapacityDialogOpen(false);
      toast.success("Capacidade atualizada!");
      qc.invalidateQueries({ queryKey: ["dashboard", "user_capacity", assigneeName, isoMonth] });
    } catch (err) {
      toast.error("Erro ao salvar capacidade.");
    }
  };

  return (
    <div
      ref={laneSetNodeRef}
      data-lane-id={laneId}
      style={{ width: horizontal ? undefined : "var(--kb-col)", ...laneStyle }}
      className={cn(
        "relative shrink-0 flex flex-col max-h-full",
        horizontal && "w-full rounded-[10px] bg-muted/30 border border-border/60",
        horizontal && isCurrentMonth && "border-red-600/50",
        isLaneDragging && "opacity-50",
      )}
    >
      <div
        className={cn(
          "contents",
          !horizontal &&
            "relative flex min-h-0 flex-col rounded-[10px] bg-muted/30 border border-border/60 overflow-hidden",
          !horizontal && isCurrentMonth && "border-red-600/50",
        )}
      >
      <div
        style={{ paddingTop: "var(--kb-head-py)", paddingBottom: "var(--kb-head-py)" }}
        className={cn(
          "group px-2.5 flex shrink-0 flex-col justify-center bg-card min-h-[44px] gap-0.5 py-1",
          isCollapsed ? "rounded-[9px]" : "border-b border-border/50 rounded-t-lg",
        )}
      >
        {editing && onRename ? (
          <div className="flex items-center gap-1.5 w-full">
            <Input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className="h-7 text-sm"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  onRename(draft.trim() || title);
                  setEditing(false);
                }
                if (e.key === "Escape") {
                  setDraft(title);
                  setEditing(false);
                }
              }}
            />
            <button
              className="p-1 text-emerald-600 hover:bg-accent rounded"
              onClick={() => {
                onRename(draft.trim() || title);
                setEditing(false);
              }}
            >
              <Check className="h-4 w-4" />
            </button>
            <button
              className="p-1 text-muted-foreground hover:bg-accent rounded"
              onClick={() => {
                setDraft(title);
                setEditing(false);
              }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <>
            <div className={cn("flex w-full flex-row items-center justify-between gap-2", !horizontal && "flex-wrap gap-y-1")}>
              {(

              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div
                      className="flex min-w-0 flex-1 items-center gap-1.5 cursor-pointer rounded-md px-1 -mx-1 transition-colors hover:bg-muted/20"
                      onClick={() => {
                        setCapacityDraft(capacity?.toString() ?? "0");
                        setIsCapacityDialogOpen(true);
                      }}
                    >
                      {dragHandleProps && (
                        <button
                          type="button"
                          className="shrink-0 text-muted-foreground/15 hover:text-muted-foreground/35 transition-colors p-0 h-auto bg-transparent border-none cursor-grab active:cursor-grabbing"
                          {...dragHandleProps}
                        >
                          <GripVertical className="h-3 w-3" />
                        </button>
                      )}
                      <h3 className="text-[12px] font-medium tracking-widest leading-none truncate uppercase text-foreground/75">
                        {isMonthly ? title.toUpperCase() : title}
                      </h3>
                    </div>
                  </TooltipTrigger>
                  <TooltipContent
                    side="top"
                    className="text-xs bg-neutral-900 text-white border-neutral-800"
                  >
                    <p>Cartões: {cards.length}</p>
                    {!isMonthly && !isUnassigned && (
                      <p className="text-[10px] opacity-70 mt-1">Clique para configurar</p>
                    )}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
              )}
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={isCollapsed ? "Expandir fila" : "Recolher fila"}
                      aria-expanded={!isCollapsed}
                      className="shrink-0 p-0.5 rounded opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-muted-foreground/45 hover:text-foreground hover:bg-muted/30 transition-all"
                      onClick={(event) => {
                        event.stopPropagation();
                        setIsCollapsed((previous) => {
                          const next = !previous;
                          try {
                            window.localStorage.setItem(collapsedStorageKey, String(next));
                          } catch {
                            /* localStorage indisponível — estado fica em memória */
                          }
                          return next;
                        });
                      }}
                    >
                      <ChevronDown
                        className={cn("h-3.5 w-3.5 transition-transform", isCollapsed && "-rotate-90")}
                      />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent
                    side="top"
                    className="text-xs bg-neutral-900 text-white border-neutral-800"
                  >
                    <p>{isCollapsed ? "Expandir fila" : "Recolher fila"}</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
              {isMonthly && onOpenWeekly && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        aria-label="Ver planejamento semanal"
                        className="shrink-0 p-0.5 rounded opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-muted-foreground/45 hover:text-foreground hover:bg-muted/30 transition-opacity"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenWeekly();
                        }}
                      >
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent
                      side="top"
                      className="text-xs bg-neutral-900 text-white border-neutral-800"
                    >
                      <p>Ver planejamento semanal</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
              {isAdmin && isMonthly && (plannedHours > 0 || capacity != null || workedHours > 0) && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <div
                        className={cn(
                          "flex shrink-0 cursor-default select-none items-start tabular-nums",
                          horizontal ? "gap-2.5" : "order-last basis-full grid grid-cols-3 justify-items-center gap-2 border-t border-border/40 pt-2 mt-1",
                        )}
                      >
                        <LaneHeaderMetric
                          compact={horizontal}
                          label="Trabalhadas"
                          value={formatHoursCompact(workedHours)}
                          valueClassName="text-emerald-600 dark:text-emerald-400"
                        />
                        <LaneHeaderMetric
                          compact={horizontal}
                          label="Capacidade"
                          value={capacity != null ? formatHoursCompact(capacity) : "—"}
                        />
                        <LaneHeaderMetric
                          compact={horizontal}
                          label="Planejadas"
                          value={formatHoursCompact(plannedHours)}
                        />
                      </div>
                    </TooltipTrigger>
                    <TooltipContent
                      side="top"
                      className="text-xs bg-neutral-900 text-white border-neutral-800"
                    >
                      <p>Trabalhadas: {formatHoursCompact(workedHours)}</p>
                      <p>Capacidade: {capacity != null ? formatHoursCompact(capacity) : "—"}</p>
                      <p>Planejadas: {formatHoursCompact(plannedHours)}</p>
                      {overCapacity && <p>Excedente: {formatHoursCompact(excess)}</p>}
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
              {isUnassigned && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground"
                        aria-label="Configurações do quadro"
                        onClick={() => onOpenBoardSettings?.()}
                      >
                        <Settings className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent
                      side="top"
                      className="text-xs bg-neutral-900 text-white border-neutral-800"
                    >
                      <p>Configurações do quadro</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
            </div>
            <Dialog open={isCapacityDialogOpen} onOpenChange={setIsCapacityDialogOpen}>
              <DialogContent className="sm:max-w-[425px]">
                <DialogHeader>
                  <div className="flex items-center gap-2 pr-6">
                    <DialogTitle>Configurações da Fila</DialogTitle>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-foreground"
                      aria-label="Baixar cards da fila em Excel"
                      title="Baixar cards da fila em Excel (.xlsx)"
                      onClick={() => {
                        try {
                          exportLaneCardsToExcel(title, cards, demands);
                          toast.success(`${cards.length + demands.length} card(s) exportado(s)`);
                        } catch (e) {
                          toast.error("Falha ao exportar Excel: " + (e as Error).message);
                        }
                      }}
                    >
                      <Download className="h-4 w-4" />
                    </Button>
                  </div>
                  <DialogDescription>
                    {isAdmin && isMonthly
                      ? `Ajuste o título ou a capacidade para ${assigneeName}.`
                      : "Ajuste o título da fila."}
                  </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="grid grid-cols-4 items-center gap-4">
                    <label className="text-right text-sm font-medium">Título</label>
                    <Input
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      className="col-span-3"
                    />
                  </div>
                  {isAdmin && isMonthly && (
                    <div className="grid grid-cols-4 items-center gap-4">
                      <label className="text-right text-sm font-medium">Capacidade (h)</label>
                      <Input
                        type="number"
                        step="0.5"
                        value={capacityDraft}
                        onChange={(e) => setCapacityDraft(e.target.value)}
                        className="col-span-3"
                      />
                    </div>
                  )}
                </div>
                <DialogFooter className="flex justify-between sm:justify-between items-center w-full">
                  {!isUnassigned && onDelete && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive hover:bg-destructive/10"
                      onClick={() => {
                        onDelete();
                        setIsCapacityDialogOpen(false);
                      }}
                    >
                      <Trash2 className="h-4 w-4 mr-2" /> Excluir Fila
                    </Button>
                  )}
                  <div className="flex gap-2 ml-auto">
                    <Button variant="outline" onClick={() => setIsCapacityDialogOpen(false)}>
                      Cancelar
                    </Button>
                    <Button
                      onClick={async () => {
                        if (draft.trim() !== title && onRename) {
                          await onRename(draft.trim());
                        }
                        if (isAdmin && isMonthly) {
                          await handleSaveCapacity();
                        } else {
                          setIsCapacityDialogOpen(false);
                        }
                      }}
                    >
                      Salvar
                    </Button>
                  </div>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </>
        )}
      </div>

      <SortableContext
        id={`lane:${laneId}`}
        items={[
          ...reviews.map((r) => `rev:${r.id}`),
          ...cards.map((c) => c.key),
          ...(demands ?? []).filter((d) => d.assigneeRowId).map((d) => `dem:${d.assigneeRowId}`),
        ]}
        strategy={horizontal ? horizontalListSortingStrategy : verticalListSortingStrategy}
      >
        <DroppableLaneBody
          laneId={laneId}
          collapsed={isCollapsed}
          cards={cards}
          reviews={reviews}
          demands={demands}
          projectNameById={projectNameById}
          onApproveReview={onApproveReview}
          onRequestCorrectionReview={onRequestCorrectionReview}
          onStatusChange={onStatusChange}
          onOpenCard={onOpenCard}
          onOpenDemand={onOpenDemand}
          isAdmin={isAdmin}
          horizontal={horizontal}
        />
      </SortableContext>
      </div>
    </div>
  );
}

function SortableLaneColumn(props: {
  lane: Lane;
  cards: DashboardCard[];
  reviews: ReviewRow[];
  demands?: DemandBoardCard[];
  projectNameById: Map<number, string>;
  onApproveReview: (r: ReviewRow) => void;
  onRequestCorrectionReview: (r: ReviewRow) => void;
  onStatusChange: (c: DashboardCard, s: CardStatus) => void;
  onOpenCard: (c: DashboardCard) => void;
  onOpenDemand: (d: DemandBoardCard) => void;
  onRename: (next: string) => void | Promise<void>;
  onDelete: () => void | Promise<void>;
  isAdmin?: boolean;
  onOpenWeekly?: () => void;
  orientation?: KanbanOrientation;
}) {
  const { lane } = props;
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: `laneItem:${lane.id}` });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };
  return (
    <LaneColumn
      lane={lane}
      laneId={lane.id}
      title={lane.title}
      cards={props.cards}
      reviews={props.reviews}
      demands={props.demands}
      projectNameById={props.projectNameById}
      onApproveReview={props.onApproveReview}
      onRequestCorrectionReview={props.onRequestCorrectionReview}
      onStatusChange={props.onStatusChange}
      onOpenCard={props.onOpenCard}
      onOpenDemand={props.onOpenDemand}
      onRename={props.onRename}
      onDelete={props.onDelete}
      laneSetNodeRef={setNodeRef}
      laneStyle={style}
      isLaneDragging={isDragging}
      assigneeName={lane.assignee_name}
      isAdmin={props.isAdmin}
      onOpenWeekly={props.onOpenWeekly}
      orientation={props.orientation}
      dragHandleProps={{
        ref: setActivatorNodeRef as unknown as (el: HTMLElement | null) => void,
        ...attributes,
        ...(listeners as React.HTMLAttributes<HTMLButtonElement>),
      }}
    />
  );
}

function DroppableLaneBody({
  laneId,
  collapsed = false,
  cards,
  reviews,
  demands = [],
  projectNameById,
  onApproveReview,
  onRequestCorrectionReview,
  onStatusChange,
  onOpenCard,
  onOpenDemand,
  isAdmin = false,
  horizontal = false,
}: {
  laneId: string;
  collapsed?: boolean;
  cards: DashboardCard[];
  reviews: ReviewRow[];
  demands?: DemandBoardCard[];
  projectNameById: Map<number, string>;
  onApproveReview: (r: ReviewRow) => void;
  onRequestCorrectionReview: (r: ReviewRow) => void;
  onStatusChange: (c: DashboardCard, s: CardStatus) => void;
  onOpenCard: (c: DashboardCard) => void;
  onOpenDemand: (d: DemandBoardCard) => void;
  isAdmin?: boolean;
  horizontal?: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `lane:${laneId}` });
  // Orientação horizontal: itens lado a lado, largura fixa por card
  const itemShell = horizontal ? "shrink-0 w-[var(--kb-col)]" : "";
  return (
    <div
      ref={setNodeRef}
      style={
        collapsed
          ? { padding: 0 }
          : { padding: "var(--kb-card-gap)", gap: "var(--kb-card-gap)" }
      }
      className={cn(
        collapsed
          ? "flex-none h-0 min-h-0 overflow-hidden"
          : horizontal
            ? "flex-1 flex flex-row overflow-x-auto overflow-y-hidden min-h-[100px] transition-colors"
            : "flex-1 flex flex-col overflow-y-auto min-h-[100px] transition-colors",
        isOver && "bg-primary/5",
      )}
    >
      {collapsed ? null : (
        <>
          {reviews.map((r) => (
            <div key={`rev:${r.id}`} className={itemShell}>
              <SortableReview
                review={r}
                projectName={
                  projectNameById.get(r.runrunit_project_id) ?? `Projeto #${r.runrunit_project_id}`
                }
                onApprove={() => onApproveReview(r)}
                onRequestCorrection={() => onRequestCorrectionReview(r)}
              />
            </div>
          ))}
          {cards.map((c) => (
            <div key={c.key} className={itemShell}>
              <SortableCard
                card={c}
                onStatusChange={onStatusChange}
                onOpenCard={onOpenCard}
                isAdmin={isAdmin}
              />
            </div>
          ))}
          {demands.map((d) => (
            <div key={d.key} className={itemShell}>
              <SortableDemand card={d} onOpenDemand={onOpenDemand} />
            </div>
          ))}
          {cards.length === 0 && reviews.length === 0 && demands.length === 0 && (
            <div className="text-center text-xs text-muted-foreground py-6">Arraste cards para cá</div>
          )}
        </>
      )}
    </div>
  );
}

function SortableCard({
  card,
  onStatusChange,
  onOpenCard,
  isAdmin = false,
}: {
  card: DashboardCard;
  onStatusChange: (c: DashboardCard, s: CardStatus) => void;
  onOpenCard: (c: DashboardCard) => void;
  isAdmin?: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: card.key,
  });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };
  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      <CardActionsMenu card={card}>
        <ProjectCardView
          card={card}
          onStatusChange={onStatusChange}
          onOpenCard={onOpenCard}
          isAdmin={isAdmin}
        />
      </CardActionsMenu>
    </div>
  );
}

function Row({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-1.5 text-foreground/80">
      <span className="text-muted-foreground">{icon}</span>
      <span className="truncate">{children}</span>
    </div>
  );
}

const RUNRUNIT_TASK_TONE_CLASS: Record<RunrunitTaskStatusTone, string> = {
  done: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
  active: "bg-sky-100 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300",
  neutral: "bg-muted text-muted-foreground",
};

function formatNoteRelativeTime(timestamp: string): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "DATA INDISPONÍVEL";

  const delta = date.getTime() - Date.now();
  if (Math.abs(delta) < 60_000) return "AGORA";

  const units: [number, Intl.RelativeTimeFormatUnit][] = [
    [365 * 24 * 60 * 60 * 1000, "year"],
    [30 * 24 * 60 * 60 * 1000, "month"],
    [24 * 60 * 60 * 1000, "day"],
    [60 * 60 * 1000, "hour"],
    [60 * 1000, "minute"],
  ];
  const unit = units.find(([duration]) => Math.abs(delta) >= duration);
  if (!unit) return "AGORA";

  return new Intl.RelativeTimeFormat("pt-BR", { numeric: "auto" })
    .format(Math.round(delta / unit[0]), unit[1])
    .toLocaleUpperCase("pt-BR");
}

type DashboardCardComment = {
  id: string;
  card_id: string;
  is_duplicate: boolean;
  author_user_id: string | null;
  body: string;
  author: string;
  created_at: string;
  edited_at: string | null;
  edited_by: string | null;
  deleted_at: string | null;
  deleted_by: string | null;
};

function CardDetailsDialog({
  card,
  onClose,
  onAddComment,
  onEditComment,
  onDeleteComment,
  currentUserName,
  commentOwnerUserId,
  onSaveClassifications,
  onSaveManualEstimate,
  onDeleteDuplicate,
  readOnly,
  onSendForReview,
  onStatusChange,
}: {
  card: DashboardCard | null;
  onClose: () => void;
  onAddComment: (c: DashboardCard, body: string) => Promise<DashboardCardComment>;
  onEditComment: (
    c: DashboardCard,
    commentId: string,
    body: string,
  ) => Promise<DashboardCardComment>;
  onDeleteComment: (
    c: DashboardCard,
    commentId: string,
  ) => Promise<DashboardCardComment>;
  currentUserName: string;
  commentOwnerUserId: string;
  onSaveClassifications: (
    c: DashboardCard,
    classifications: { is_tec: boolean; is_geo: boolean; is_rev: boolean; is_campo: boolean },
  ) => Promise<void>;
  onSaveManualEstimate: (c: DashboardCard, hours: number | null) => Promise<void>;
  onDeleteDuplicate: (c: DashboardCard) => Promise<void>;
  readOnly: boolean;
  onSendForReview: (c: DashboardCard) => void;
  onStatusChange?: (c: DashboardCard, s: CardStatus) => Promise<void> | void;
}) {
  const qc = useQueryClient();
  const [draftComment, setDraftComment] = useState("");
  const [savingComment, setSavingComment] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentBody, setEditingCommentBody] = useState("");
  const [savingCommentAction, setSavingCommentAction] = useState(false);
  const commentsBoxRef = useRef<HTMLDivElement>(null);
  const [isTec, setIsTec] = useState(false);
  const [isGeo, setIsGeo] = useState(false);
  const [isRev, setIsRev] = useState(false);
  const [isCampo, setIsCampo] = useState(false);
  const [savingClassifications, setSavingClassifications] = useState(false);
  const [manualHours, setManualHours] = useState("");
  const [savingEstimate, setSavingEstimate] = useState(false);
  const [isDeleteConfirmationOpen, setIsDeleteConfirmationOpen] = useState(false);
  const [localStatus, setLocalStatus] = useState<CardStatus>("a fazer" as CardStatus);
  const [taskAssigneeFilter, setTaskAssigneeFilter] = useState("all");
  useEffect(() => {
    if (card) setLocalStatus(card.status);
    const manual = card?.card?.manual_estimated_hours;
    setManualHours(manual == null ? "" : hoursToClockInput(Number(manual)));
    setDraftComment("");
    setIsTec(card?.card?.is_tec ?? false);
    setIsGeo(card?.card?.is_geo ?? false);
    setIsRev(card?.card?.is_rev ?? false);
    setIsCampo(card?.card?.is_campo ?? false);
  }, [card]);

  useEffect(() => {
    setTaskAssigneeFilter("all");
  }, [card?.key]);

  useEffect(() => {
    setIsDeleteConfirmationOpen(false);
  }, [card?.key]);

  const tasksQ = useQuery({
    queryKey: ["runrunit-tasks", card?.runrunit_project_id ?? null],
    queryFn: () => fetchRunrunitTasksByProject(card?.runrunit_project_id ?? 0),
    enabled: !!card,
    staleTime: 30_000,
  });

  const commentsQ = useQuery({
    queryKey: [
      "dashboard-card-comments",
      card?.card?.id ?? null,
      card?.card?.is_duplicate === true,
    ],
    queryFn: async () => {
      if (!card?.card?.id) return [];
      const { data, error } = await (supabase as any)
        .from("dashboard_card_comments")
        .select("id,card_id,is_duplicate,author_user_id,body,author,created_at,edited_at,edited_by,deleted_at,deleted_by")
        .eq("card_id", card.card.id)
        .eq("is_duplicate", card.card.is_duplicate === true)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as DashboardCardComment[];
    },
    enabled: !!card?.card?.id,
    staleTime: 0,
  });

  useEffect(() => {
    const box = commentsBoxRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [commentsQ.data, card?.key]);

  const cardAssigneeIdQ = useQuery({
    queryKey: [
      "runrunit-project-assignee-id",
      card?.runrunit_project_id ?? null,
      card?.assignee_name ?? null,
    ],
    queryFn: () =>
      fetchRunrunitProjectAssigneeId(
        card?.runrunit_project_id ?? 0,
        card?.assignee_name ?? null,
      ),
    enabled: !!card?.runrunit_project_id && !!card?.assignee_name,
    staleTime: 30_000,
  });

  const tasks = useMemo(() => tasksQ.data ?? [], [tasksQ.data]);
  const taskAssignees = useMemo(() => collectRunrunitTaskAssignees(tasks), [tasks]);
  const cardAssigneeId = useMemo(
    () => cardAssigneeIdQ.data ?? resolveRunrunitAssigneeId(tasks, card?.assignee_name),
    [cardAssigneeIdQ.data, tasks, card?.assignee_name],
  );
  const taskFilterAssigneeId =
    taskAssigneeFilter === "all"
      ? null
      : taskAssigneeFilter === "card"
        ? (cardAssigneeId ?? "")
        : taskAssigneeFilter;
  const filteredTasks = useMemo(
    () => filterRunrunitTasksByAssignee(tasks, taskFilterAssigneeId),
    [tasks, taskFilterAssigneeId],
  );

  if (!card) return null;
  const p = card.project;
  const isAwaitingReview = card.review_status === "aguardando revisão";
  const submitComment = async () => {
    const body = draftComment.trim();
    if (!body || savingComment) return;

    setSavingComment(true);
    try {
      const saved = await onAddComment(card, body);
      const key = ["dashboard-card-comments", saved.card_id, saved.is_duplicate];
      qc.setQueryData<typeof commentsQ.data>(key, (previous) => [
        ...(previous ?? []),
        saved,
      ]);
      setDraftComment("");
    } catch (error) {
      toast.error(`Não foi possível enviar o comentário: ${(error as Error).message}`);
    } finally {
      setSavingComment(false);
    }
  };

  const saveCommentEdit = async (comment: DashboardCardComment) => {
    const body = editingCommentBody.trim();
    if (!body || savingCommentAction) return;

    setSavingCommentAction(true);
    try {
      const saved = await onEditComment(card, comment.id, body);
      const key = ["dashboard-card-comments", saved.card_id, saved.is_duplicate];
      qc.setQueryData<DashboardCardComment[]>(key, (previous) =>
        previous?.map((item) => (item.id === saved.id ? saved : item)),
      );
      setEditingCommentId(null);
      setEditingCommentBody("");
    } catch (error) {
      toast.error(`Não foi possível editar o comentário: ${(error as Error).message}`);
    } finally {
      setSavingCommentAction(false);
    }
  };

  const deleteComment = async (comment: DashboardCardComment) => {
    if (savingCommentAction) return;
    if (!window.confirm("Excluir este comentário? O registro da exclusão ficará no histórico.")) return;

    setSavingCommentAction(true);
    try {
      const saved = await onDeleteComment(card, comment.id);
      const key = ["dashboard-card-comments", saved.card_id, saved.is_duplicate];
      qc.setQueryData<DashboardCardComment[]>(key, (previous) =>
        previous?.map((item) => (item.id === saved.id ? saved : item)),
      );
      if (editingCommentId === saved.id) {
        setEditingCommentId(null);
        setEditingCommentBody("");
      }
    } catch (error) {
      toast.error(`Não foi possível excluir o comentário: ${(error as Error).message}`);
    } finally {
      setSavingCommentAction(false);
    }
  };

  const formattedDelivery = p.desired_delivery_date
    ? new Date(
        (p.desired_delivery_date as string).length <= 10
          ? `${p.desired_delivery_date}T00:00:00Z`
          : (p.desired_delivery_date as string),
      ).toLocaleDateString("pt-BR", { timeZone: "UTC" })
    : null;

  return (
    <Dialog open={!!card} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-[680px] p-0 gap-0 overflow-hidden">
        {/* Cabeçalho — título e identificação */}
        <DialogHeader className="px-6 pt-6 pb-4 space-y-3 text-left border-b border-border/60 bg-card">
          <DialogTitle className="text-[18px] font-semibold leading-snug tracking-tight pr-6">
            {p.project_name}
          </DialogTitle>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-muted-foreground">
              <Building2 className="h-3 w-3" />
              {p.client_name ?? "Sem cliente"}
            </span>
            {p.project_group_name && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-muted-foreground">
                <FolderTree className="h-3 w-3" />
                {p.project_group_name}
              </span>
            )}
            {p.assignee_name && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-muted-foreground">
                <UserCircle2 className="h-3 w-3" />
                {p.assignee_name}
              </span>
            )}
            {onStatusChange && !readOnly ? (
              <CardStatusSelect
                card={{ ...card, status: localStatus }}
                onStatusChange={(c, s) => {
                  setLocalStatus(s);
                  void onStatusChange(c, s);
                }}
                triggerClassName="h-7 rounded-full text-xs px-2.5 bg-background text-foreground font-medium"
              />
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium bg-background">
                <span className={cn("h-1.5 w-1.5 rounded-full", STATUS_DOT_CLASS[localStatus])} />
                {STATUS_LABEL[localStatus]}
              </span>
            )}
          </div>
          <DialogDescription className="sr-only">Detalhes do projeto</DialogDescription>
        </DialogHeader>

        <div className="max-h-[70vh] overflow-y-auto">
          <div className="px-6 py-4 space-y-4">
            {/* Resumo compacto */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-border/60 bg-muted/20 px-3.5 py-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <div className="text-[11px] leading-tight text-muted-foreground">Entrega desejada</div>
                  <div className="text-sm font-medium font-mono tabular-nums leading-snug">{formattedDelivery ?? "—"}</div>
                </div>
              </div>
              <div className="flex items-center gap-2.5 min-w-0 sm:border-l sm:border-border/60 sm:pl-3">
                <Users className="h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <div className="text-[11px] leading-tight text-muted-foreground">Time</div>
                  <div className="text-sm font-medium truncate leading-snug">{p.team_name ?? "—"}</div>
                </div>
              </div>
            </div>

            {card.correction_note && (
              <div className="rounded-lg border border-orange-200 bg-orange-50 p-3.5 dark:bg-[#3A2208] dark:border-orange-900/50">
                <div className="text-xs font-semibold text-orange-800 dark:text-orange-200 mb-1.5 inline-flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5" /> Correção solicitada
                </div>
                <div className="text-sm leading-relaxed text-orange-900 dark:text-orange-100 whitespace-pre-wrap">
                  {card.correction_note}
                </div>
              </div>
            )}

            {(() => {
              const classificationsDirty =
                isTec !== (card.card?.is_tec ?? false) ||
                isGeo !== (card.card?.is_geo ?? false) ||
                isRev !== (card.card?.is_rev ?? false) ||
                isCampo !== (card.card?.is_campo ?? false);
              const classificationItems = [
                { key: "tec", code: "TEC", label: "Técnico", active: isTec, toggle: () => setIsTec((v) => !v) },
                { key: "geo", code: "GEO", label: "Geo", active: isGeo, toggle: () => setIsGeo((v) => !v) },
                { key: "rev", code: "REV", label: "Revisão", active: isRev, toggle: () => setIsRev((v) => !v) },
                { key: "campo", code: "CAM", label: "Campo", active: isCampo, toggle: () => setIsCampo((v) => !v) },
              ];
              return (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Classificações
                    </h4>
                    {!readOnly && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 px-2.5 text-xs"
                        disabled={savingClassifications || !classificationsDirty}
                        onClick={async () => {
                          setSavingClassifications(true);
                          try {
                            await onSaveClassifications(card, {
                              is_tec: isTec,
                              is_geo: isGeo,
                              is_rev: isRev,
                              is_campo: isCampo,
                            });
                          } catch {
                            // O manipulador exibe o erro e mantém os valores para nova tentativa.
                          } finally {
                            setSavingClassifications(false);
                          }
                        }}
                      >
                        {savingClassifications ? "Salvando…" : "Salvar"}
                      </Button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {classificationItems.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        aria-pressed={item.active}
                        disabled={readOnly || savingClassifications}
                        onClick={item.toggle}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60",
                          item.active
                            ? "border-primary/50 bg-primary/10 text-primary"
                            : "border-border/70 bg-background text-muted-foreground hover:bg-muted/40 hover:text-foreground",
                        )}
                      >
                        {item.active && <Check className="h-3 w-3 shrink-0" />}
                        <span>{item.label}</span>
                        <span className="font-mono text-[10px] opacity-70">{item.code}</span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* Estimativa de horas — automática com ajuste manual opcional */}
            {(() => {
              const auto = card.card?.auto_estimated_hours ?? null;
              const manual = card.card?.manual_estimated_hours ?? null;
              const parsed = parseManualHoursInput(manualHours);
              const invalid = parsed === undefined;
              const unchanged = parsed === manual;
              const fmt = (h: number | null) =>
                h == null ? "—" : formatHoursCompact(Number(h));
              const save = async (value: number | null) => {
                setSavingEstimate(true);
                try {
                  await onSaveManualEstimate(card, value);
                } catch {
                  // O manipulador já exibe o erro.
                } finally {
                  setSavingEstimate(false);
                }
              };
              return (
                <div className="space-y-2 border-t border-border/60 pt-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Estimativa de horas
                    </h4>
                    {manual != null && (
                      <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-medium text-accent-foreground">
                        Manual ativo: {fmt(manual)}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border/60 bg-muted/20 px-2.5 text-xs">
                      <span className="text-muted-foreground">Automática</span>
                      <span
                        className={cn(
                          "font-mono font-medium tabular-nums text-foreground",
                          manual != null && "line-through text-muted-foreground",
                        )}
                      >
                        {fmt(auto)}
                      </span>
                    </div>
                    <Input
                      value={manualHours}
                      onChange={(e) => setManualHours(e.target.value)}
                      placeholder="Ajuste (ex.: 1:30)"
                      aria-label="Ajuste manual (hh:mm)"
                      disabled={readOnly || savingEstimate}
                      aria-invalid={invalid}
                      className="h-8 w-36 text-xs font-mono tabular-nums"
                    />
                    {!readOnly && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 px-3 text-xs"
                          disabled={savingEstimate || invalid || unchanged}
                          onClick={() => save(parsed ?? null)}
                        >
                          {savingEstimate ? "Salvando…" : "Salvar"}
                        </Button>
                        {manual != null && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8 px-2.5 text-xs text-muted-foreground"
                            disabled={savingEstimate}
                            onClick={() => save(null)}
                          >
                            Reverter
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                  {invalid ? (
                    <p className="text-xs text-destructive">Informe um tempo válido (ex.: 8, 1:30 ou 1,5).</p>
                  ) : !unchanged && parsed != null ? (
                    <p className="text-xs text-muted-foreground">Exibição no card: {formatHoursCompact(parsed)}</p>
                  ) : null}
                </div>
              );
            })()}

            {/* Comentários individuais do card */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-muted-foreground" />
                <h4 className="text-sm font-semibold">Comentários</h4>
              </div>
              <div
                ref={commentsBoxRef}
                className="max-h-48 min-h-24 space-y-3 overflow-y-auto rounded-lg border border-border/60 bg-muted/10 p-2 [scrollbar-width:thin]"
              >
                {commentsQ.isLoading ? (
                  <p className="text-xs text-muted-foreground">Carregando comentários…</p>
                ) : commentsQ.isError ? (
                  <p className="text-xs text-destructive">Não foi possível carregar os comentários.</p>
                ) : commentsQ.data?.length ? (
                  commentsQ.data.map((comment) => {
                    const isEditing = editingCommentId === comment.id;
                    return (
                      <article key={comment.id} className="border-b border-border/50 pb-3 last:border-0 last:pb-0">
                        <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                          <span className="text-xs font-semibold text-foreground">
                            {comment.author || "Usuário"}
                          </span>
                          <div className="flex flex-wrap items-center gap-2">
                            <time
                              className="text-[10px] text-muted-foreground"
                              dateTime={comment.created_at}
                            >
                              {new Date(comment.created_at).toLocaleString("pt-BR")}
                            </time>
                            {!readOnly && !comment.deleted_at && !isEditing && (
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="h-6 w-6"
                                    aria-label="Ações do comentário"
                                    title="Ações do comentário"
                                  >
                                    <MoreHorizontal className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  {Boolean(commentOwnerUserId) &&
                                    comment.author_user_id === commentOwnerUserId && (
                                    <DropdownMenuItem
                                      onSelect={() => {
                                        setEditingCommentId(comment.id);
                                        setEditingCommentBody(comment.body);
                                      }}
                                    >
                                      <Pencil className="mr-2 h-3.5 w-3.5" />
                                      Editar
                                    </DropdownMenuItem>
                                  )}
                                  <DropdownMenuItem
                                    className="text-destructive focus:text-destructive"
                                    onSelect={() => void deleteComment(comment)}
                                    disabled={savingCommentAction}
                                  >
                                    <Trash2 className="mr-2 h-3.5 w-3.5" />
                                    Excluir
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            )}
                          </div>
                        </div>
                        {comment.deleted_at ? (
                          <p className="text-xs italic text-muted-foreground">
                            Comentário excluído em{" "}
                            {new Date(comment.deleted_at).toLocaleString("pt-BR")} por{" "}
                            <span className="font-medium">{comment.deleted_by || "Usuário"}</span>
                          </p>
                        ) : (
                          <>
                            {comment.edited_at && (
                              <p className="mb-1 text-[10px] text-muted-foreground">
                                Editado
                              </p>
                            )}
                            {isEditing ? (
                              <div className="space-y-2">
                                <Textarea
                                  value={editingCommentBody}
                                  onChange={(event) => setEditingCommentBody(event.target.value)}
                                  rows={3}
                                  className="resize-none text-sm"
                                  aria-label="Editar texto do comentário"
                                  disabled={savingCommentAction}
                                />
                                <div className="flex justify-end gap-2">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => {
                                      setEditingCommentId(null);
                                      setEditingCommentBody("");
                                    }}
                                    disabled={savingCommentAction}
                                  >
                                    Cancelar
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => void saveCommentEdit(comment)}
                                    disabled={savingCommentAction || !editingCommentBody.trim()}
                                  >
                                    {savingCommentAction ? "Salvando…" : "Salvar edição"}
                                  </Button>
                                </div>
                              </div>
                            ) : (
                              <p className="whitespace-pre-wrap break-words text-sm text-foreground/90">
                                {comment.body}
                              </p>
                            )}
                          </>
                        )}
                      </article>
                    );
                  })
                ) : (
                  <p className="py-4 text-center text-xs text-muted-foreground">
                    Nenhum comentário ainda.
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Textarea
                  value={draftComment}
                  onChange={(event) => setDraftComment(event.target.value)}
                  placeholder="Escreva seu comentário…"
                  rows={3}
                  className="resize-none"
                  disabled={readOnly || savingComment}
                  onKeyDown={(event) => {
                    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                      event.preventDefault();
                      void submitComment();
                    }
                  }}
                />
                <div className="flex items-center justify-end gap-2">
                  <Button
                    size="sm"
                    onClick={() => void submitComment()}
                    disabled={readOnly || savingComment || !draftComment.trim()}
                  >
                    <Send className="h-4 w-4" />
                    {savingComment ? "Enviando…" : "Enviar comentário"}
                  </Button>
                </div>
              </div>
            </div>

            {/* Tarefas vinculadas do Runrun.it — leitura, fonte compacta */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ListChecks className="h-4 w-4 text-muted-foreground" />
                  <h4 className="text-sm font-semibold">Tarefas vinculadas</h4>
                </div>
                <div className="flex items-center gap-2">
                  <Select value={taskAssigneeFilter} onValueChange={setTaskAssigneeFilter}>
                    <SelectTrigger
                      className="h-7 w-[180px] text-xs"
                      aria-label="Filtrar tarefas por responsável"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos os responsáveis</SelectItem>
                      <SelectItem value="card">Responsável do card</SelectItem>
                      {taskAssignees.map((assignee) => (
                        <SelectItem key={assignee.id} value={assignee.id}>
                          {assignee.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {!tasksQ.isLoading && !tasksQ.isError && tasks.length > 0 && (
                    <span className="text-[11px] tabular-nums text-muted-foreground">
                      {filteredTasks.length}
                    </span>
                  )}
                </div>
              </div>
              {tasksQ.isLoading ? (
                <p className="text-xs text-muted-foreground">Carregando tarefas…</p>
              ) : tasksQ.isError ? (
                <p className="text-xs text-destructive">Não foi possível carregar as tarefas.</p>
              ) : tasks.length === 0 ? (
                <p className="text-xs text-muted-foreground">Nenhuma tarefa vinculada.</p>
              ) : filteredTasks.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Nenhuma tarefa para este responsável.
                </p>
              ) : (
                <div className="max-h-48 overflow-y-auto rounded-lg border border-border/60 bg-muted/10 p-2 [scrollbar-width:thin]">
                  <ul className="grid grid-cols-1 gap-x-4 gap-y-1.5 sm:grid-cols-2">
                    {filteredTasks.map((task) => {
                      const tone = runrunitTaskStatusTone(task);
                      const label = runrunitTaskStatusLabel(task);
                      const statusTitle = [
                        `Status: ${task.status ?? "—"}`,
                        task.board_stage_name ? `Etapa: ${task.board_stage_name}` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ");
                      return (
                        <li
                          key={task.id}
                          className="flex min-w-0 items-start justify-between gap-2 text-[11px] leading-snug"
                        >
                          <span
                            className="min-w-0 flex-1 break-words text-foreground/80"
                            title={task.title}
                          >
                            {task.title}
                          </span>
                          <span
                            className={cn(
                              "shrink-0 whitespace-nowrap rounded-sm px-1.5 py-0.5 text-[10px] font-medium",
                              RUNRUNIT_TASK_TONE_CLASS[tone],
                            )}
                            title={statusTitle}
                          >
                            {label}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>

            {card.card?.is_duplicate && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-border/50 bg-muted/20 px-3 py-2 text-[11px] text-muted-foreground">
                <span>
                  Cópia criada por{" "}
                  <strong className="font-medium text-foreground">{card.card.created_by || "—"}</strong>
                </span>
                <span>
                  em{" "}
                  <strong className="font-medium text-foreground">
                    {card.card.created_at
                      ? new Date(card.card.created_at).toLocaleString("pt-BR")
                      : "—"}
                  </strong>
                </span>
              </div>
            )}

            {/* Sincronização / alteração — discreto */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/40 pt-3 text-[11px] leading-none text-muted-foreground/70 font-mono tabular-nums">
              <span>
                Sincronizado:{" "}
                {p.last_synced_at ? new Date(p.last_synced_at).toLocaleString("pt-BR") : "—"}
              </span>
              {card.updated_at ? (
                <span>
                  Alterado {card.updated_by ? `por ${card.updated_by}` : ""} ·{" "}
                  {new Date(card.updated_at).toLocaleString("pt-BR")}
                </span>
              ) : (
                <span>Sem alterações internas</span>
              )}
            </div>
          </div>
        </div>

        <DialogFooter className="px-6 py-4 bg-muted/20 border-t border-border/60 flex-row justify-end gap-2">
          {card.card?.is_duplicate && !readOnly && (
            <Button
              type="button"
              variant="destructive"
              className="mr-auto"
              onClick={() => setIsDeleteConfirmationOpen(true)}
            >
              <Trash2 className="h-4 w-4" /> Excluir cópia
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            Fechar
          </Button>
          {!card.card?.is_duplicate && (
            <Button onClick={() => onSendForReview(card)} disabled={isAwaitingReview}>
              <Send className="h-4 w-4" />{" "}
              {isAwaitingReview ? "Aguardando revisão" : "Enviar para revisão"}
            </Button>
          )}
        </DialogFooter>

        <AlertDialog
          open={isDeleteConfirmationOpen}
          onOpenChange={setIsDeleteConfirmationOpen}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Excluir esta cópia?</AlertDialogTitle>
              <AlertDialogDescription>
                Somente este card cópia será excluído. O card original e os demais quadros serão preservados.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={(event) => {
                  event.preventDefault();
                  setIsDeleteConfirmationOpen(false);
                  void onDeleteDuplicate(card);
                }}
              >
                Excluir cópia
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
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

function SortableDemand({
  card,
  onOpenDemand,
}: {
  card: DemandBoardCard;
  onOpenDemand: (d: DemandBoardCard) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: `dem:${card.assigneeRowId ?? card.key}`,
    disabled: !card.assigneeRowId,
  });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("cursor-grab active:cursor-grabbing touch-none", isDragging && "opacity-40")}
      {...attributes}
      {...listeners}
    >
      <DemandCardView card={card} onOpenCard={onOpenDemand} />
    </div>
  );
}

function SortableReview(props: React.ComponentProps<typeof ReviewItemView>) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: `rev:${props.review.id}`,
  });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("cursor-grab active:cursor-grabbing touch-none", isDragging && "opacity-40")}
      {...attributes}
      {...listeners}
    >
      <ReviewItemView {...props} />
    </div>
  );
}

function ReviewItemView({
  review,
  projectName,
  onApprove,
  onRequestCorrection,
}: {
  review: ReviewRow;
  projectName: string;
  onApprove: () => void;
  onRequestCorrection: () => void;
}) {
  return (
    <div className="rounded-lg border-2 border-purple-400 bg-purple-50 p-3 shadow-sm dark:bg-[#2E1A47] dark:border-purple-800 text-foreground">
      <div className="flex items-center gap-1.5 mb-2">
        <ShieldCheck className="h-3.5 w-3.5 text-purple-700 dark:text-purple-300" />
        <span className="text-[10px] font-bold uppercase tracking-wide text-purple-700 dark:text-purple-300">
          Revisão recebida
        </span>
      </div>
      <div className="font-semibold text-sm leading-snug line-clamp-3 text-foreground">
        {projectName}
      </div>
      <div className="mt-2 space-y-1 text-xs text-foreground/80">
        <Row icon={<UserCircle2 className="h-3.5 w-3.5" />}>
          Responsável: {review.original_assignee_name}
        </Row>
        <Row icon={<Send className="h-3.5 w-3.5" />}>
          Solicitado por: {review.requested_by_name}
        </Row>
        <Row icon={<ShieldCheck className="h-3.5 w-3.5" />}>Revisor: {review.reviewer_name}</Row>
        <Row icon={<Clock className="h-3.5 w-3.5" />}>Status: {review.review_status}</Row>
      </div>
      <div className="mt-3 pt-2 border-t border-purple-200 dark:border-purple-900 flex gap-2">
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs flex-1 bg-white dark:bg-black/30 dark:border-white/15 dark:text-neutral-100 dark:hover:bg-black/50"
          onClick={onRequestCorrection}
        >
          <AlertTriangle className="h-3 w-3 mr-1" /> Correção
        </Button>
        <Button size="sm" className="h-7 text-xs flex-1" onClick={onApprove}>
          <ShieldCheck className="h-3 w-3 mr-1" /> Aprovar
        </Button>
      </div>
    </div>
  );
}

function SendForReviewDialog({
  card,
  onClose,
  reviewerOptions,
  onConfirm,
}: {
  card: DashboardCard | null;
  onClose: () => void;
  reviewerOptions: string[];
  onConfirm: (c: DashboardCard, reviewer: string) => void;
}) {
  const [reviewer, setReviewer] = useState<string>("");
  useEffect(() => {
    setReviewer("");
  }, [card]);
  if (!card) return null;

  return (
    <Dialog open={!!card} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Enviar para revisão</DialogTitle>
          <DialogDescription>
            Escolha o revisor para o card “{card.project.project_name}”.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <label className="text-xs font-medium text-muted-foreground">Revisor</label>
          <Select value={reviewer} onValueChange={setReviewer}>
            <SelectTrigger>
              <SelectValue placeholder="Selecione um revisor…" />
            </SelectTrigger>
            <SelectContent>
              {reviewerOptions.map((r) => (
                <SelectItem key={r} value={r}>
                  {r}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={!reviewer} onClick={() => onConfirm(card, reviewer)}>
            Enviar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RequestCorrectionDialog({
  review,
  onClose,
  onConfirm,
}: {
  review: ReviewRow | null;
  onClose: () => void;
  onConfirm: (r: ReviewRow, note: string) => void;
}) {
  const [note, setNote] = useState("");
  useEffect(() => {
    setNote("");
  }, [review]);
  if (!review) return null;
  return (
    <Dialog open={!!review} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Solicitar correção</DialogTitle>
          <DialogDescription>Descreva o motivo da correção para o projeto.</DialogDescription>
        </DialogHeader>
        <Textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={5}
          placeholder="Explique o que precisa ser ajustado…"
        />
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={!note.trim()} onClick={() => onConfirm(review, note.trim())}>
            Confirmar correção
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
