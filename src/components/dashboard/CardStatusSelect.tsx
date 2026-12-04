import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { STATUSES, STATUS_DOT_CLASS, STATUS_LABEL, type CardStatus } from "@/lib/dashboard";
import type { DashboardCard } from "@/routes/_authenticated/dashboard";
import { cn } from "@/lib/utils";

export interface StatusSelectProps {
  value: CardStatus;
  onChange: (status: CardStatus) => void;
  className?: string;
  triggerClassName?: string;
  disabled?: boolean;
  ariaLabel?: string;
}

/**
 * Seletor compacto de status, usado na frente dos cards (Kanban e Calendário).
 *
 * `onPointerDown`/`onClick` com `stopPropagation` impedem que o clique no
 * controle inicie um drag (dnd-kit) ou dispare o clique de abrir detalhes.
 */
export function StatusSelect({
  value,
  onChange,
  className,
  triggerClassName,
  disabled = false,
  ariaLabel,
}: StatusSelectProps) {
  return (
    <div
      className={cn("flex flex-col", className)}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <Select value={value} onValueChange={(v) => onChange(v as CardStatus)} disabled={disabled}>
        <SelectTrigger
          aria-label={ariaLabel}
          className={cn(
            "h-6 text-[10px] leading-none px-2 py-0 bg-muted/20 border-border/40 text-muted-foreground hover:bg-muted/30 hover:text-foreground/80 data-[state=open]:bg-muted/30 focus:ring-0 focus:ring-offset-0 shadow-none",
            triggerClassName,
          )}
        >
          <SelectValue>
            <span className="inline-flex items-center gap-1.5">
              <span className={cn("h-1.5 w-1.5 rounded-full opacity-70", STATUS_DOT_CLASS[value])} />
              {STATUS_LABEL[value]}
            </span>
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {/* Todos os status são selecionáveis manualmente, inclusive "em revisão". */}
          {STATUSES.map((s) => (
            <SelectItem key={s} value={s} className="text-[11px]">
              <span className="inline-flex items-center gap-1.5">
                <span className={cn("h-1.5 w-1.5 rounded-full", STATUS_DOT_CLASS[s])} />
                {STATUS_LABEL[s]}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/**
 * Seletor de status do card do Kanban mensal: mesmo controle, ligado ao
 * `onStatusChange` do dashboard (`handleStatusChange`, que persiste em
 * `dashboard_project_cards`). Não há regra de status própria aqui.
 */
export function CardStatusSelect({
  card,
  onStatusChange,
  className,
  triggerClassName,
  disabled = false,
}: {
  card: DashboardCard;
  onStatusChange: (c: DashboardCard, s: CardStatus) => void;
  className?: string;
  triggerClassName?: string;
  disabled?: boolean;
}) {
  return (
    <StatusSelect
      value={card.status}
      onChange={(s) => onStatusChange(card, s)}
      disabled={disabled}
      {...(className !== undefined ? { className } : {})}
      {...(triggerClassName !== undefined ? { triggerClassName } : {})}
    />
  );
}
