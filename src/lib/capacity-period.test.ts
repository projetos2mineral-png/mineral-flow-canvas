import { describe, expect, it } from "vitest";
import { currentCapacityMonth } from "./capacity-period";

describe("período inicial da Capacidade", () => {
  it("seleciona o mês atual ao entrar, em vez de todos os meses", () => {
    expect(currentCapacityMonth(new Date(2026, 11, 4))).toBe("Dezembro/2026");
  });

  it("acompanha a mudança de mês e ano em uma nova entrada", () => {
    expect(currentCapacityMonth(new Date(2026, 11, 31))).toBe("Dezembro/2026");
    expect(currentCapacityMonth(new Date(2027, 0, 1))).toBe("Janeiro/2027");
  });
});
