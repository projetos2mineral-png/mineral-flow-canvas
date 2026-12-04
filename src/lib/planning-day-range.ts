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
