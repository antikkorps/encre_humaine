/** Poids d'un fichier pour l'affichage (« 812 Ko », « 1,5 Mo ») ; vide si inconnu. */
export function formatFileSize(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return "";
  const kilo = bytes / 1024;
  if (kilo < 1024) return `${Math.max(1, Math.round(kilo))} Ko`;
  return `${(kilo / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`;
}

/** « PDF · 812 Ko » pour une carte, une fiche ou un bouton ; vide sans fichier. */
export function fileLabel(
  file: { format: string; size: number | null } | null | undefined,
): string {
  return file ? [file.format, formatFileSize(file.size)].filter(Boolean).join(" · ") : "";
}
