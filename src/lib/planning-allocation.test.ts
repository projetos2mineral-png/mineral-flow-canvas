import { describe, expect, it } from "vitest";
import { effectivePlanningDate, planningAllocationPatch, planningDropTarget } from "./planning-allocation";

describe("Aguardando", () => {
  it("keeps a dated project waiting after its persisted allocation is read", () => {
    const saved = planningAllocationPatch(null, true);
    expect(effectivePlanningDate({ ...saved, desired_delivery_date: "2026-12-04" })).toBeNull();
  });
  it("assigns the waiting project to the chosen day", () => {
    const saved = planningAllocationPatch("2026-12-08");
    expect(saved.position).toBe(0);
    expect(effectivePlanningDate({ ...saved, desired_delivery_date: "2026-12-04" })).toBe("2026-12-08");
  });
  it("restores Runrun.it date without leaving the project waiting", () => {
    expect(effectivePlanningDate({ ...planningAllocationPatch(null), desired_delivery_date: "2026-12-04" })).toBe("2026-12-04");
  });
  it("accepts the waiting shelf as a drop target", () => {
    expect(planningDropTarget("d:none")).toBeNull();
  });
  it("accepts a calendar day as a drop target", () => {
    expect(planningDropTarget("d:2026-12-08")).toBe("2026-12-08");
  });
  it("rejects card IDs and unknown drop targets", () => {
    expect(planningDropTarget("p:123")).toBeUndefined();
    expect(planningDropTarget("d:unknown")).toBeUndefined();
  });
});