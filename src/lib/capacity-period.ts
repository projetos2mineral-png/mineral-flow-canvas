import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

/** Período inicial da Capacidade, recalculado a cada entrada na página. */
export function currentCapacityMonth(now: Date = new Date()): string {
  const title = format(now, "LLLL/yyyy", { locale: ptBR });
  return title.charAt(0).toLocaleUpperCase("pt-BR") + title.slice(1);
}
