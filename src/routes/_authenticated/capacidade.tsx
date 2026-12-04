import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Check, ChevronsUpDown, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";

import { RequireLevel } from "@/components/RequireLevel";
import { LoadingScreen } from "@/components/LoadingScreen";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { fetchCards, fetchDashboardProjects, fetchDashboardUsers, fetchLanes } from "@/lib/dashboard";
import { fetchManualDemands, resolveAssigneeName } from "@/lib/manual-demands";
import {
  buildCapacityRows,
  collectMonths,
  fetchAllCapacities,
  formatHours,
  type CapacityRow,
} from "@/lib/capacity-overview";
import { monthlyLaneTitle } from "@/lib/dashboard";
import { fetchHiddenAssignees, isAssigneeHidden } from "@/lib/board-visibility";
import { currentCapacityMonth } from "@/lib/capacity-period";
import {
  aggregateWorkedHours,
  fetchDailyWorkedHours,
  fetchWorkedHoursImports,
  type WorkedHoursImportRow,
} from "@/lib/worked-hours";
import { monthTitleToRange } from "@/lib/worked-hours/period";
import { importWorkedHoursNow } from "@/lib/worked-hours/import.functions";

export const Route = createFileRoute("/_authenticated/capacidade")({
  head: () => ({
    meta: [
      { title: "Capacidade da equipe · Central de Planejamento" },
      {
        name: "description",
        content:
          "Compare horas disponíveis e horas planejadas por colaborador e acompanhe a ocupação da equipe.",
      },
      { property: "og:title", content: "Capacidade da equipe · Central de Planejamento" },
      {
        property: "og:description",
        content:
          "Compare horas disponíveis e horas planejadas por colaborador e acompanhe a ocupação da equipe.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <RequireLevel allow={["lider", "administrador"]}>
      <CapacityPage />
    </RequireLevel>
  ),
});

const ALL = "__all__";

function CapacityPage() {
  const [initialMonth] = useState(currentCapacityMonth);
  const [month, setMonth] = useState<string>(initialMonth);
  const [selectedPeople, setSelectedPeople] = useState<string[]>([]);
  const [open, setOpen] = useState(false);

  const hiddenAssignees = useQuery({ queryKey: ["dashboard", "hidden-assignees"], queryFn: fetchHiddenAssignees, staleTime: 0 });
  const users = useQuery({ queryKey: ["dashboard", "users"], queryFn: fetchDashboardUsers });
  const projects = useQuery({ queryKey: ["dashboard", "projects"], queryFn: fetchDashboardProjects });
  const lanes = useQuery({ queryKey: ["dashboard", "lanes"], queryFn: fetchLanes });
  const cards = useQuery({ queryKey: ["dashboard", "cards"], queryFn: () => fetchCards() });
  const demands = useQuery({ queryKey: ["manual-demands"], queryFn: fetchManualDemands });
  const capacities = useQuery({ queryKey: ["dashboard", "capacities"], queryFn: fetchAllCapacities });

  const workedRange = useMemo(
    () => (month === ALL ? undefined : (monthTitleToRange(month) ?? undefined)),
    [month],
  );
  const worked = useQuery({
    queryKey: ["dashboard", "worked-hours", month],
    queryFn: () => fetchDailyWorkedHours(workedRange),
  });
  const workedImports = useQuery({
    queryKey: ["dashboard", "worked-hours-imports"],
    queryFn: () => fetchWorkedHoursImports(5),
  });
  const queryClient = useQueryClient();
  const importMutation = useMutation({
    mutationFn: () => importWorkedHoursNow(),
    onSuccess: (result) => {
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(
        `Horas importadas: ${result.rowsUpserted} dia(s) atualizado(s), ${result.rowsChanged} alteração(ões).`,
      );
      void queryClient.invalidateQueries({ queryKey: ["dashboard", "worked-hours"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard", "worked-hours-imports"] });
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Falha ao importar horas.");
    },
  });

  const workedByUser = useMemo(
    () => aggregateWorkedHours(worked.data ?? []),
    [worked.data],
  );

  const loading =
    hiddenAssignees.isLoading || projects.isLoading || users.isLoading || lanes.isLoading || cards.isLoading || demands.isLoading || capacities.isLoading;
  const error = hiddenAssignees.error || projects.error || users.error || lanes.error || cards.error || demands.error || capacities.error;

  const people = useMemo(() => {
    const set = new Set<string>();

    // 1. Responsáveis cadastrados em projetos (v_dashboard_projects)
    for (const p of projects.data ?? []) {
      const name = p.assignee_name?.trim();
      if (name && name !== "Sem responsável") {
        set.add(name);
      }
    }

    // 2. Responsáveis cadastrados em cards com estimativas (dashboard_cards_with_estimates)
    for (const c of cards.data ?? []) {
      const name = c.assignee_name?.trim();
      if (name && name !== "Sem responsável") {
        set.add(name);
      }
    }

    // 3. Responsáveis cadastrados em demandas avulsas ativas
    const nameById = new Map((users.data ?? []).map((u) => [u.id, u.name]));
    for (const demand of demands.data ?? []) {
      if (demand.status !== "Ativa") continue;
      for (const a of demand.assignees ?? []) {
        const name = resolveAssigneeName(a, nameById)?.trim();
        if (name && name !== "Sem responsável") {
          set.add(name);
        }
      }
    }

    return Array.from(set)
      .filter((name) => !isAssigneeHidden(name, hiddenAssignees.data ?? new Set<string>()))
      .sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [projects.data, cards.data, demands.data, users.data, hiddenAssignees.data]);

  const months = useMemo(() => {
    const demandMonths = (demands.data ?? [])
      .map((d) => (d.desired_date ? monthlyLaneTitle(d.desired_date) : ""))
      .filter(Boolean);
    return collectMonths(lanes.data ?? [], capacities.data ?? [], [...demandMonths, initialMonth]);
  }, [lanes.data, capacities.data, demands.data, initialMonth]);

  const visibleSelection = selectedPeople.filter((name) => people.includes(name));

  const rows = useMemo<CapacityRow[]>(() => {
    if (loading || error) return [];
    const all = buildCapacityRows({
      responsibles: people,
      users: users.data ?? [],
      lanes: lanes.data ?? [],
      cards: cards.data ?? [],
      demands: demands.data ?? [],
      capacities: capacities.data ?? [],
      workedHours: workedByUser,
      months: month === ALL ? [] : [month],
    });
    if (visibleSelection.length === 0) return all;
    return all.filter((r) => visibleSelection.includes(r.userName));
  }, [loading, error, people, users.data, lanes.data, cards.data, demands.data, capacities.data, workedByUser, month, selectedPeople]);

  if (loading) return <LoadingScreen label="Carregando capacidade…" />;

  if (error) {
    return (
      <div className="p-6 text-sm text-red-600">
        Não foi possível carregar os dados de capacidade. Tente atualizar a página.
      </div>
    );
  }

  const togglePerson = (name: string) => {
    setSelectedPeople((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]
    );
  };

  const selectAll = () => setSelectedPeople([...people]);
  const clearAll = () => setSelectedPeople([]);

  const allSelected = visibleSelection.length === people.length;
  const noneSelected = visibleSelection.length === 0;

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <span className="text-xs text-muted-foreground">Período</span>
          <Select value={month} onValueChange={setMonth}>
            <SelectTrigger className="w-[190px]">
              <SelectValue placeholder="Todos os meses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todos os meses</SelectItem>
              {months.map((m) => (
                <SelectItem key={m} value={m}>
                  {m}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <span className="text-xs text-muted-foreground">Colaborador</span>
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                role="combobox"
                aria-expanded={open}
                className="w-[260px] justify-between"
              >
                <span className="truncate">
                  {noneSelected
                    ? "Todos os colaboradores"
                    : allSelected
                    ? "Todos os colaboradores"
                    : `${visibleSelection.length} selecionado(s)`}
                </span>
                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[260px] p-0">
              <Command>
                <CommandInput placeholder="Buscar colaborador…" />
                <CommandList>
                  <CommandEmpty>Nenhum colaborador encontrado.</CommandEmpty>
                  <CommandGroup>
                    <CommandItem onSelect={selectAll} className="cursor-pointer">
                      <Checkbox checked={allSelected} className="mr-2" />
                      <span className="flex-1">Selecionar todos</span>
                    </CommandItem>
                    {people.map((p) => {
                      const checked = selectedPeople.includes(p);
                      return (
                        <CommandItem
                          key={p}
                          onSelect={() => togglePerson(p)}
                          className="cursor-pointer"
                        >
                          <Checkbox checked={checked} className="mr-2" />
                          <span className="flex-1 truncate">{p}</span>
                          {checked && <Check className="h-4 w-4" />}
                        </CommandItem>
                      );
                    })}
                  </CommandGroup>
                </CommandList>
                <div className="flex items-center justify-between border-t p-2">
                  <Button variant="ghost" size="sm" onClick={clearAll} disabled={noneSelected}>
                    Limpar
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
                    Fechar
                  </Button>
                </div>
              </Command>
            </PopoverContent>
          </Popover>
        </div>

        {!noneSelected && (
          <div className="flex flex-wrap items-center gap-1 pb-0.5">
            {selectedPeople.map((p) => (
              <Badge key={p} variant="secondary" className="gap-1 pl-2 pr-1">
                <span className="max-w-[120px] truncate">{p}</span>
                <button
                  type="button"
                  onClick={() => togglePerson(p)}
                  className="rounded-full p-0.5 hover:bg-secondary-foreground/10"
                  aria-label={`Remover ${p}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            ))}
          </div>
        )}
        <div className="ml-auto flex shrink-0 flex-col items-end gap-1">
          <span className="text-[11px] tabular-nums text-muted-foreground">
            {formatLastImport(workedImports.data?.[0])}
          </span>
          <Button
            variant="outline"
            onClick={() => importMutation.mutate()}
            disabled={importMutation.isPending}
          >
            <RefreshCw className={cn("mr-2 h-4 w-4", importMutation.isPending && "animate-spin")} />
            {importMutation.isPending ? "Importando…" : "Importar horas agora"}
          </Button>
        </div>
      </div>

      <div className="rounded-lg border border-border bg-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] table-fixed text-sm">
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                <th scope="col" className="w-[30%] px-4 py-2 text-left text-[11px] font-semibold">COLABORADOR</th>
                <th scope="col" className="w-[35%] px-4 py-2 text-right text-[11px] font-semibold">REALIZADO</th>
                <th scope="col" className="w-[35%] px-4 py-2 text-right text-[11px] font-semibold">PLANEJADO</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-4 py-8 text-center text-muted-foreground">
                    Nenhum colaborador para os filtros selecionados.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.userName} className="border-t border-border align-middle">
                    <th scope="row" className="px-4 py-2 text-left text-foreground break-words">
                      <div className="text-[13px] font-medium leading-5">{r.userName}</div>
                      <div className="text-[11px] font-normal leading-4 tabular-nums text-muted-foreground">
                        {Number.isFinite(r.availableHours) && r.availableHours > 0
                          ? `Capacidade: ${formatHours(r.availableHours)}`
                          : "Capacidade não cadastrada"}
                      </div>
                    </th>
                    <td className="px-4 py-2 text-right">
                      <CapacityHoursCell row={r} measure="worked" />
                    </td>
                    <td className="px-4 py-2 text-right">
                      <CapacityHoursCell row={r} measure="planned" />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        Horas disponíveis vêm da capacidade mensal cadastrada nas filas da Central de Planejamento. Horas
        planejadas somam os projetos do Runrun.it posicionados em filas mensais e as horas individuais das
        demandas avulsas. Horas trabalhadas são importadas do relatório de horas do Runrun.it e não alteram
        a capacidade nem as horas planejadas.
      </p>
    </div>
  );
}

interface CapacityHoursCellProps {
  row: CapacityRow;
  measure: "worked" | "planned";
}

function CapacityHoursCell({ row: r, measure }: CapacityHoursCellProps) {
  const planned = measure === "planned";
  const hours = planned ? r.estimatedHours : r.workedHours;
  const hasHours = planned || r.workedDays > 0;
  const hasCapacity = Number.isFinite(r.availableHours) && r.availableHours > 0;
  // Ratios are presentation-only: worked and planned remain independent.
  const percent = hasCapacity
    ? planned ? r.occupancy : (r.workedHours / r.availableHours) * 100
    : null;
  const overCapacity = planned && percent !== null && percent > 100;

  return (
    <div className="ml-auto max-w-[280px] space-y-1 tabular-nums">
      <div className="flex items-center justify-between gap-3">
        <span
          className="text-base font-semibold leading-5 text-foreground"
          style={{ fontFamily: "'Inter', sans-serif" }}
        >
          {hasHours ? formatHours(hours) : <span className="text-muted-foreground">—</span>}
        </span>
        {hasCapacity && percent !== null && (
          <span
            className={cn("text-[11px] font-medium leading-4", overCapacity ? "text-chart-3" : "text-chart-4")}
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            {percent.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%
          </span>
        )}
      </div>
      {hasCapacity && percent !== null && (
        <>
          <Progress
            value={Math.min(100, Math.max(0, percent))}
            aria-label={`${planned ? "Planejado" : "Realizado"} de ${r.userName}`}
            aria-valuetext={`${percent.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}% da capacidade`}
            className={cn(
              "h-[5px] bg-muted",
              overCapacity ? "[&>div]:bg-chart-3" : "[&>div]:bg-chart-4",
            )}
          />
          {overCapacity && (
            <div
              className="text-left text-[11px] font-normal leading-4 text-chart-3"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              +{(r.estimatedHours - r.availableHours).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} h excedentes
            </div>
          )}
        </>
      )}
    </div>
  );
}

function formatLastImport(row: WorkedHoursImportRow | undefined): string {
  const ref = row ? row.finished_at ?? row.started_at : null;
  if (!ref) return "Nenhuma importação";
  const d = new Date(ref);
  const date = d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const time = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
  return `${date} às ${time}`;
}
