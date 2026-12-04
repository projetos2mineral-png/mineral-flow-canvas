import { useId, useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { planningEffectiveDate, type PlanningProject } from "@/lib/dashboard";
import { cn } from "@/lib/utils";

export interface ProjectSearchJumpProps {
  value: string;
  onChange: (value: string) => void;
  /** Projetos que batem com a busca (já limitados para exibição). */
  results: PlanningProject[];
  /** Total de projetos que batem com a busca, para avisar quando há mais do que os exibidos. */
  total: number;
  /** Leva o Calendário até o dia em que o projeto está alocado. */
  onPick: (project: PlanningProject) => void;
  className?: string;
}

function formatAllocatedDate(project: PlanningProject): string {
  const eff = planningEffectiveDate(project);
  if (!eff) return "Sem data";
  const [y, m, d] = eff.slice(0, 10).split("-");
  return `${d ?? ""}/${m ?? ""}/${y ?? ""}`;
}

/** Busca do Calendário: filtra os cards e, ao escolher um projeto, leva até o dia dele. */
export function ProjectSearchJump({
  value,
  onChange,
  results,
  total,
  onPick,
  className,
}: ProjectSearchJumpProps) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const hasQuery = value.trim().length > 0;
  const showList = open && hasQuery;

  const pick = (project: PlanningProject) => {
    setOpen(false);
    onPick(project);
  };

  return (
    <div className={cn("relative", className)}>
      <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
      <Input
        role="combobox"
        aria-label="Buscar projeto"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
          if (e.key === "Enter") {
            const first = results[0];
            if (first) pick(first);
          }
        }}
        placeholder="Buscar projeto…"
        className="h-9 w-56 pl-8"
      />
      {showList && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Projetos encontrados"
          className="absolute left-0 top-full z-50 mt-1 max-h-80 w-80 max-w-[90vw] overflow-y-auto rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-md"
        >
          {results.length === 0 && (
            <li className="px-2 py-2 text-xs text-muted-foreground">Nenhum projeto encontrado</li>
          )}
          {results.map((p) => (
            <li key={p.runrunit_project_id} role="option" aria-selected={false}>
              <button
                type="button"
                // Evita que o campo perca o foco (e a lista feche) antes do clique.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(p)}
                className="flex w-full flex-col gap-0.5 rounded-sm px-2 py-1.5 text-left hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:outline-hidden"
              >
                <span className="truncate text-xs font-medium">{p.project_name}</span>
                <span className="flex items-center gap-2 text-[11px] text-muted-foreground">
                  <span className="min-w-0 truncate">{p.client_name ?? "Sem cliente"}</span>
                  <span className="ml-auto shrink-0 font-mono tabular-nums">
                    {formatAllocatedDate(p)}
                  </span>
                </span>
              </button>
            </li>
          ))}
          {total > results.length && (
            <li className="px-2 py-1.5 text-[11px] text-muted-foreground">
              +{total - results.length} projeto(s). Refine a busca para ver os demais.
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
