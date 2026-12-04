import { describe, expect, it } from "vitest";
import { buildDayRange } from "./planning-day-range";

describe("buildDayRange", () => {
  const today = new Date(2026, 11, 4); // 04/12/2026

  it("gera dias consecutivos sem corte por semana, incluindo hoje", () => {
    const days = buildDayRange(today, 15, 60);
    expect(days).toHaveLength(76);
    expect(days[0]?.iso).toBe("2026-11-19");
    expect(days[days.length - 1]?.iso).toBe("2027-02-02");
    expect(days.filter((d) => d.isToday).map((d) => d.iso)).toEqual(["2026-12-04"]);
    for (let i = 1; i < days.length; i++) {
      const prev = new Date(`${days[i - 1]?.iso}T12:00:00`);
      const cur = new Date(`${days[i]?.iso}T12:00:00`);
      expect(Math.round((cur.getTime() - prev.getTime()) / 86_400_000)).toBe(1);
    }
  });

  it("marca o separador de mês no primeiro dia da lista e em cada dia 1", () => {
    const labels = buildDayRange(today, 15, 60)
      .filter((d) => d.monthLabel)
      .map((d) => `${d.iso}=${d.monthLabel}`);
    expect(labels).toEqual([
      "2026-11-19=Novembro 2026",
      "2026-12-01=Dezembro 2026",
      "2027-01-01=Janeiro 2027",
      "2027-02-01=Fevereiro 2027",
    ]);
  });

  it("trata intervalos inválidos como zero", () => {
    expect(buildDayRange(today, -3, -1).map((d) => d.iso)).toEqual(["2026-12-04"]);
  });
});
