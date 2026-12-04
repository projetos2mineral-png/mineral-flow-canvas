/** An empty selection means all values; selected values are combined with OR. */
export function matchesCalendarSelection(value: string, selected: ReadonlySet<string>): boolean {
  return selected.size === 0 || selected.has(value);
}

export function calendarOptionMatches(label: string, query: string): boolean {
  const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();
  return normalize(label).includes(normalize(query));
}