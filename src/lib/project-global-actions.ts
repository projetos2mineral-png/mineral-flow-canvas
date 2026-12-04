import { supabase } from "@/integrations/supabase/client";
import {
  createLane,
  fetchLanes,
  findLaneByTitle,
  isMonthlyLaneTitle,
  laneBelongsToAssignee,
  monthlyTitleToDateISO,
  normalizeStatus,
  upsertPlanning,
  type CardStatus,
  type Lane,
  type ProjectCardRow,
} from "@/lib/dashboard";
import { fetchBoardAntecedence } from "@/lib/board-antecedence";
import { targetLaneTitleFor } from "@/lib/projects";

/**
 * Ações que afetam TODOS os quadros (todos os responsáveis) de um projeto.
 * Fonte única dessas regras: usada pelo Kanban e pelo Calendário.
 */

const DONE_LANE_TITLES = ["Concluídos", "Concluidos"];

/** Fila que recebe, em cada quadro, os cards de um projeto suspenso. */
export const SUSPENDED_LANE_TITLE = "SUSPENSO/AG. INFORMAÇÃO";

/** Compara títulos ignorando caixa, acentos e espaços ("Suspenso / Ag. Informacao"). */
function laneTitleKey(title: string): string {
  return title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, "")
    .toLowerCase();
}

/** Fila de suspensos do quadro do responsável, quando já existe. */
export function findSuspendedLane(
  lanes: Pick<Lane, "id" | "assignee_name" | "title" | "position">[],
  assigneeName: string,
): Lane | null {
  const key = laneTitleKey(SUSPENDED_LANE_TITLE);
  const found = lanes.find(
    (lane) => laneBelongsToAssignee(lane, assigneeName) && laneTitleKey(lane.title) === key,
  );
  return (found as Lane | undefined) ?? null;
}

/**
 * Devolve a fila de suspensos do quadro, criando-a ao final do quadro quando
 * ainda não existe. A lista `lanes` recebe a fila criada, para que chamadas
 * seguintes no mesmo lote a reutilizem.
 */
export async function ensureSuspendedLane(lanes: Lane[], assigneeName: string): Promise<Lane> {
  const existing = findSuspendedLane(lanes, assigneeName);
  if (existing) return existing;
  const position =
    lanes
      .filter((lane) => laneBelongsToAssignee(lane, assigneeName))
      .reduce((max, lane) => Math.max(max, lane.position ?? 0), -1) + 1;
  try {
    const created = await createLane(assigneeName, SUSPENDED_LANE_TITLE, position);
    lanes.push(created);
    return created;
  } catch (error) {
    // Outra aba/usuário pode ter criado a fila no mesmo instante.
    const again = findSuspendedLane(await fetchLanes(), assigneeName);
    if (again) return again;
    throw error;
  }
}

/** Resumo de um projeto a partir dos cards de todos os responsáveis. */
export interface ProjectCardSummary {
  assignees: string[];
  /** Soma das horas estimadas de todos os responsáveis; null quando nenhum tem estimativa. */
  hours: number | null;
  /** Status comum a todos os quadros, ou "misto" quando divergem. */
  status: CardStatus | "misto";
  is_tec: boolean;
  is_geo: boolean;
  is_rev: boolean;
  is_campo: boolean;
}

export function summarizeProjectCards(cards: ProjectCardRow[]): Map<number, ProjectCardSummary> {
  const out = new Map<number, ProjectCardSummary>();
  for (const card of cards) {
    const status = normalizeStatus(card.status);
    const rawHours = card.total_estimated_hours;
    const hours = rawHours != null && Number.isFinite(Number(rawHours)) ? Number(rawHours) : null;
    const current = out.get(card.runrunit_project_id);
    if (!current) {
      out.set(card.runrunit_project_id, {
        assignees: [card.assignee_name],
        hours,
        status,
        is_tec: card.is_tec === true,
        is_geo: card.is_geo === true,
        is_rev: card.is_rev === true,
        is_campo: card.is_campo === true,
      });
      continue;
    }
    current.assignees.push(card.assignee_name);
    if (hours != null) current.hours = (current.hours ?? 0) + hours;
    if (current.status !== status) current.status = "misto";
    current.is_tec ||= card.is_tec === true;
    current.is_geo ||= card.is_geo === true;
    current.is_rev ||= card.is_rev === true;
    current.is_campo ||= card.is_campo === true;
  }
  return out;
}

/**
 * Campos gravados em um card ao aplicar um status em todos os quadros.
 * `statusLaneId` é a fila do quadro ligada ao status (suspensos ou concluídos).
 * - suspenso: vai para o topo da fila "SUSPENSO/AG. INFORMAÇÃO" do quadro;
 *   só cai em "Sem fila" se essa fila não puder ser obtida;
 * - concluído: vai para a fila "Concluídos" do quadro, quando ela existir;
 * - demais: só o status muda, a fila é preservada.
 */
export function statusPatchForBoard(
  status: CardStatus,
  statusLaneId: string | null,
): Record<string, unknown> {
  if (status === "suspenso") {
    return { status, lane_id: statusLaneId, position: -1, manually_positioned: true };
  }
  if (status === "concluído" && statusLaneId) return { status, lane_id: statusLaneId };
  return { status };
}

/** Títulos distintos das filas mensais existentes, em ordem cronológica. */
export function monthlyLaneTitleOptions(lanes: Pick<Lane, "title">[]): string[] {
  const byKey = new Map<string, string>();
  for (const lane of lanes) {
    const title = lane.title.trim();
    if (!isMonthlyLaneTitle(title)) continue;
    const key = monthlyTitleToDateISO(title) ?? title.toLowerCase();
    if (!byKey.has(key)) byKey.set(key, title);
  }
  return Array.from(byKey.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, title]) => title);
}

interface BoardRow {
  id: string;
  assignee_name: string;
  status: string | null;
  lane_id: string | null;
}

async function fetchBoardRows(projectId: number): Promise<BoardRow[]> {
  const { data, error } = await (supabase as any)
    .from("dashboard_project_cards")
    .select("id,assignee_name,status,lane_id")
    .eq("runrunit_project_id", projectId);
  if (error) throw new Error(error.message);
  return (data ?? []) as BoardRow[];
}

function audit(updatedBy: string): Record<string, unknown> {
  return { updated_by: updatedBy, updated_at: new Date().toISOString() };
}

export interface StatusAllBoardsResult {
  total: number;
  updated: number;
  failed: string[];
}

/** Aplica o mesmo status em todos os quadros do projeto. */
export async function setProjectStatusAllBoards(
  projectId: number,
  status: CardStatus,
  updatedBy: string,
): Promise<StatusAllBoardsResult> {
  const rows = await fetchBoardRows(projectId);
  if (rows.length === 0) return { total: 0, updated: 0, failed: [] };

  // "concluído" e "suspenso" dependem do quadro (fila própria de cada responsável).
  if (status !== "concluído" && status !== "suspenso") {
    const { error } = await (supabase as any)
      .from("dashboard_project_cards")
      .update({ ...statusPatchForBoard(status, null), ...audit(updatedBy) })
      .eq("runrunit_project_id", projectId);
    if (error) throw new Error(error.message);
    return { total: rows.length, updated: rows.length, failed: [] };
  }

  const lanes = await fetchLanes();
  const failed: string[] = [];
  let updated = 0;
  for (const row of rows) {
    let statusLane: Lane | null;
    if (status === "suspenso") {
      // Sem a fila de suspensos (falha ao criar), o card ainda é suspenso em "Sem fila".
      statusLane = await ensureSuspendedLane(lanes, row.assignee_name).catch(() => null);
    } else {
      statusLane = findLaneByTitle(lanes, row.assignee_name, DONE_LANE_TITLES);
    }
    const { error } = await (supabase as any)
      .from("dashboard_project_cards")
      .update({ ...statusPatchForBoard(status, statusLane?.id ?? null), ...audit(updatedBy) })
      .eq("id", row.id);
    if (error) failed.push(row.assignee_name);
    else updated++;
  }
  return { total: rows.length, updated, failed };
}

/** Dependências de `setProjectStatusEverywhere`, substituíveis em teste. */
export interface StatusEverywhereDeps {
  savePlanning: (input: {
    planning_id: string | null;
    runrunit_project_id: number;
    planning_status: CardStatus;
  }) => Promise<unknown>;
  setBoards: (
    projectId: number,
    status: CardStatus,
    updatedBy: string,
  ) => Promise<StatusAllBoardsResult>;
}

/**
 * Ação em lote do Calendário: grava o status geral do projeto (Calendário) e
 * aplica o mesmo status em todos os quadros do Kanban. O status do Calendário
 * continua editável sozinho depois, sem tocar no Kanban.
 */
export async function setProjectStatusEverywhere(
  project: { runrunit_project_id: number; planning_id: string | null },
  status: CardStatus,
  updatedBy: string,
  deps: StatusEverywhereDeps = {
    savePlanning: upsertPlanning,
    setBoards: setProjectStatusAllBoards,
  },
): Promise<StatusAllBoardsResult> {
  await deps.savePlanning({
    planning_id: project.planning_id,
    runrunit_project_id: project.runrunit_project_id,
    planning_status: status,
  });
  return deps.setBoards(project.runrunit_project_id, status, updatedBy);
}

export interface MoveAllBoardsResult {
  total: number;
  moved: number;
  /** Quadros onde a fila de destino não existe. */
  missing: string[];
  failed: string[];
}

async function moveAllBoards(
  projectId: number,
  updatedBy: string,
  resolveTitle: (assigneeName: string) => Promise<string | null>,
  patchFor: (row: BoardRow) => Record<string, unknown>,
): Promise<MoveAllBoardsResult> {
  const rows = await fetchBoardRows(projectId);
  const result: MoveAllBoardsResult = { total: rows.length, moved: 0, missing: [], failed: [] };
  if (rows.length === 0) return result;
  const lanes = await fetchLanes();
  for (const row of rows) {
    // Cards concluídos não são movidos.
    if (normalizeStatus(row.status) === "concluído" || row.status === "concluido") continue;
    const title = await resolveTitle(row.assignee_name);
    const lane = title ? findLaneByTitle(lanes, row.assignee_name, [title]) : null;
    if (!lane) {
      result.missing.push(`${row.assignee_name} (${title ?? "mês"})`);
      continue;
    }
    const { error } = await (supabase as any)
      .from("dashboard_project_cards")
      .update({ lane_id: lane.id, ...patchFor(row), ...audit(updatedBy) })
      .eq("id", row.id);
    if (error) result.failed.push(row.assignee_name);
    else result.moved++;
  }
  return result;
}

/**
 * Envia todos os cards do projeto para a fila mensal da data de entrega,
 * respeitando a antecedência de cada quadro. Suspensos voltam para "a iniciar".
 */
export function sendProjectToDeliveryAllBoards(
  projectId: number,
  desiredDate: string,
  updatedBy: string,
): Promise<MoveAllBoardsResult> {
  return moveAllBoards(
    projectId,
    updatedBy,
    async (assigneeName) => {
      let antecedence = 0;
      try {
        antecedence = await fetchBoardAntecedence(assigneeName);
      } catch {
        antecedence = 0;
      }
      return targetLaneTitleFor(desiredDate, antecedence);
    },
    (row) => ({
      manually_positioned: false,
      ...(row.status === "suspenso" ? { status: "a iniciar" } : {}),
    }),
  );
}

/** Envia todos os cards do projeto para a fila mensal escolhida (mesmo título em cada quadro). */
export function sendProjectToMonthAllBoards(
  projectId: number,
  laneTitle: string,
  updatedBy: string,
): Promise<MoveAllBoardsResult> {
  return moveAllBoards(
    projectId,
    updatedBy,
    async () => laneTitle,
    () => ({ manually_positioned: true }),
  );
}
