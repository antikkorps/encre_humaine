/** « 9 décembre 2026 » ; `null` si la date manque ou est illisible (la ligne se masque). */
export function longDate(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}
