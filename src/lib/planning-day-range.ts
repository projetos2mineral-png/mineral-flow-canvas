/** Dias consecutivos da visão "Dia" do Calendário (rolagem livre, sem corte por semana). */

export interface PlanningDay {
  iso: string;
  weekday: string;
  dayOfMonth: number;
  isToday: boolean;
  /** Presente no primeiro dia da lista e no dia 1 de cada mês: vira o separador de mês. */
  monthLabel?: string;
}

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"] as const;
const MONTHS = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
] as const;

/** Data local em ISO (yyyy-mm-dd), sem conversão de fuso. */
export function toLocalISODate(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

/**
 * Lista contínua de dias de `today - daysBack` até `today + daysForward`, inclusive.
 * Valores negativos ou não inteiros são tratados como 0 / arredondados para baixo.
 */
export function buildDayRange(today: Date, daysBack: number, daysForward: number): PlanningDay[] {
  const back = Math.max(0, Math.floor(daysBack));
  const forward = Math.max(0, Math.floor(daysForward));
  const todayISO = toLocalISODate(today);
  const days: PlanningDay[] = [];
  for (let offset = -back; offset <= forward; offset++) {
    // Construtor com dia fora do intervalo normaliza mês/ano e não sofre com horário de verão.
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
    const iso = toLocalISODate(d);
    const day: PlanningDay = {
      iso,
      weekday: WEEKDAYS[d.getDay()] ?? "",
      dayOfMonth: d.getDate(),
      isToday: iso === todayISO,
    };
    if (days.length === 0 || d.getDate() === 1) {
      day.monthLabel = `${MONTHS[d.getMonth()] ?? ""} ${d.getFullYear()}`;
    }
    days.push(day);
  }
  return days;
}

export interface DayFlowRange {
  back: number;
  forward: number;
}

/** Folga de dias carregada além da data procurada, para o card não ficar na borda da lista. */
const RANGE_MARGIN_DAYS = 7;

/**
 * Amplia a janela da visão "Dia" até incluir `targetISO` (yyyy-mm-dd). Nunca encolhe;
 * devolve o mesmo objeto quando a data já está dentro da janela ou é inválida.
 */
export function expandRangeToInclude(
  range: DayFlowRange,
  today: Date,
  targetISO: string,
): DayFlowRange {
  const [y, m, d] = targetISO.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return range;
  const base = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const offset = Math.round((Date.UTC(y, m - 1, d) - base) / 86_400_000);
  if (offset < -range.back) return { ...range, back: -offset + RANGE_MARGIN_DAYS };
  if (offset > range.forward) return { ...range, forward: offset + RANGE_MARGIN_DAYS };
  return range;
}
