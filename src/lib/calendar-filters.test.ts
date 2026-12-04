import { describe, expect, it } from "vitest";
import { calendarOptionMatches, matchesCalendarSelection } from "./calendar-filters";

describe("Calendar multiselect filters", () => {
  it("includes either selected status but excludes unselected statuses", () => {
    const selected = new Set(["a iniciar", "concluído"]);
    expect(matchesCalendarSelection("a iniciar", selected)).toBe(true);
    expect(matchesCalendarSelection("concluído", selected)).toBe(true);
    expect(matchesCalendarSelection("suspenso", selected)).toBe(false);
  });
  it("clearing a selection restores all values", () => {
    expect(matchesCalendarSelection("suspenso", new Set())).toBe(true);
  });
  it("searches option labels ignoring accents and case", () => {
    expect(calendarOptionMatches("Aguardando Órgão", "ORGAO")).toBe(true);
    expect(calendarOptionMatches("Mineral", "  min ")).toBe(true);
    expect(calendarOptionMatches("Mineral", "geo")).toBe(false);
  });
});