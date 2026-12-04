import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Download, Loader2, MoreVertical } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { BATCH_BLOCKED_TITLE, useBatchUpdate } from "@/lib/batch-update-store";
import { importPlanningProject } from "@/lib/import-planning-project";
import type { PlanningProject } from "@/lib/dashboard";

export interface CalendarImportMenuProps {
  onImported: (project: PlanningProject) => void;
}

export function CalendarImportMenu({ onImported }: CalendarImportMenuProps) {
  const queryClient = useQueryClient();
  const batch = useBatchUpdate();
  const [open, setOpen] = useState(false);
  const [id, setId] = useState("");
  const [loading, setLoading] = useState(false);
  const inFlight = useRef(false);
  const blocked = batch.status === "running";

  const submit = async () => {
    if (inFlight.current || blocked) return;
    inFlight.current = true;
    setLoading(true);
    try {
      const project = await importPlanningProject(id, queryClient);
      if (!project) return;
      setOpen(false);
      setId("");
      onImported(project);
      toast.success("Projeto importado e exibido na Central de Planejamento");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível importar o projeto");
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" aria-label="Mais opções do Calendário" title="Mais opções do Calendário">
            <MoreVertical className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setOpen(true)} disabled={blocked || loading} title={blocked ? BATCH_BLOCKED_TITLE : undefined}>
            <Download className="mr-2 h-4 w-4" />
            Importar projeto por ID
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={open} onOpenChange={(next) => { if (!inFlight.current) setOpen(next); }}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Importar projeto por ID</DialogTitle>
            <DialogDescription>Runrun.it</DialogDescription>
          </DialogHeader>
          <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
            <label htmlFor="calendar-import-id" className="text-sm font-medium">ID do projeto no Runrun.it</label>
            <div className="flex gap-2">
              <Input id="calendar-import-id" value={id} onChange={(event) => setId(event.target.value.replace(/\D/g, ""))} placeholder="Ex.: 123456" inputMode="numeric" autoFocus disabled={loading} />
              <Button type="submit" disabled={!id || loading || blocked} title={blocked ? BATCH_BLOCKED_TITLE : undefined}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {loading ? "Importando…" : "Importar"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}