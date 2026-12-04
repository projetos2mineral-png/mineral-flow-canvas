import { useState } from "react";
import { Check, ChevronDown, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { calendarOptionMatches } from "@/lib/calendar-filters";
import { cn } from "@/lib/utils";

export interface CalendarMultiSelectProps {
  label: string;
  placeholder: string;
  options: readonly string[];
  selected: Set<string>;
  onChange: (selected: Set<string>) => void;
  getOptionLabel?: (value: string) => string;
  className?: string;
}

export function CalendarMultiSelect({ label, placeholder, options, selected, onChange, getOptionLabel = (value) => value, className }: CalendarMultiSelectProps) {
  const [open, setOpen] = useState(false);
  const displayLabel = selected.size === 0 ? placeholder : selected.size === 1
    ? getOptionLabel(Array.from(selected)[0] ?? "") : `${selected.size} selecionados`;
  const toggle = (value: string) => {
    const next = new Set(selected);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    onChange(next);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" aria-label={`Filtrar por ${label.toLowerCase()}`} className={cn("h-9 w-48 justify-between px-3 font-normal", className)}>
          <span className="truncate">{displayLabel}</span>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[260px] max-w-[calc(100vw-2rem)] p-0" align="start">
        <Command filter={(value, query) => calendarOptionMatches(getOptionLabel(value), query) ? 1 : 0}>
          <CommandInput aria-label={`Buscar ${label.toLowerCase()}`} placeholder={`Buscar ${label.toLowerCase()}…`} />
          <CommandList aria-label={`Opções de ${label.toLowerCase()}`}>
            <CommandEmpty>Nenhum resultado encontrado.</CommandEmpty>
            <CommandGroup>
              {options.map((option) => (
                <CommandItem key={option} value={option} onSelect={() => toggle(option)} className="cursor-pointer text-xs">
                  <span role="checkbox" aria-checked={selected.has(option)} aria-label={getOptionLabel(option)} className="flex h-4 w-4 shrink-0 items-center justify-center">
                    {selected.has(option) ? <Check className="text-primary" /> : <Square className="text-muted-foreground" />}
                  </span>
                  <span className="min-w-0 break-words">{getOptionLabel(option)}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
        <div className="flex items-center justify-between border-t border-border p-2">
          <Button variant="ghost" size="sm" disabled={selected.size === 0} onClick={() => onChange(new Set())}>Limpar</Button>
          <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>Fechar</Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}