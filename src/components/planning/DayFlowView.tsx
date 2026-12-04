import { useEffect, useRef } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WeekLanesView, type WeekLanesViewProps } from "./WeekLanesView";

export interface DayFlowViewProps extends WeekLanesViewProps {
  /** ISO do dia atual; a tela abre posicionada nele. */
  todayISO: string;
  /** Incrementa a cada clique em "Hoje" para rolar de volta ao dia atual. */
  scrollToTodaySignal: number;
  onLoadEarlier: () => void;
  onLoadLater: () => void;
}

/** Visão diária contínua: as mesmas raias da semana, em rolagem livre entre datas. */
export function DayFlowView({
  todayISO,
  scrollToTodaySignal,
  onLoadEarlier,
  onLoadLater,
  ...lanes
}: DayFlowViewProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const firstRun = useRef(true);

  // Sincroniza a rolagem (DOM) com o dia atual: instantâneo ao abrir, suave no botão "Hoje".
  useEffect(() => {
    const el = rootRef.current?.querySelector<HTMLElement>(`[data-day="${todayISO}"]`);
    if (!el) return;
    el.scrollIntoView({ block: "start", behavior: firstRun.current ? "auto" : "smooth" });
    firstRun.current = false;
  }, [todayISO, scrollToTodaySignal]);

  return (
    <div ref={rootRef}>
      <WeekLanesView
        {...lanes}
        before={
          <Button variant="ghost" size="sm" className="self-center text-xs" onClick={onLoadEarlier}>
            <ChevronUp className="mr-1 h-3.5 w-3.5" />
            Carregar dias anteriores
          </Button>
        }
        after={
          <Button variant="ghost" size="sm" className="self-center text-xs" onClick={onLoadLater}>
            <ChevronDown className="mr-1 h-3.5 w-3.5" />
            Carregar dias seguintes
          </Button>
        }
      />
    </div>
  );
}
