/**
 * Signature commune aux mails envoyés aux visiteurs, dans la graphie demandée
 * par Éléonore (2026-12-04). Une seule source : un mail signé autrement que les
 * autres se remarque.
 */
export const EMAIL_SIGNATURE = "Eléonore - L'Encre Humaine";

/** Texte du mail de confirmation du double opt-in (docs/03 §3.1). */
export function newsletterConfirmationText(opts: {
  firstName?: string | null;
  link: string;
}): string {
  return [
    opts.firstName ? `Bonjour ${opts.firstName},` : "Bonjour,",
    "",
    "Merci de votre intérêt pour la newsletter de L'Encre Humaine.",
    "Pour finaliser votre inscription, confirmez votre adresse :",
    "",
    opts.link,
    "",
    "Ce lien expire dans 30 jours. Si vous n'êtes pas à l'origine de cette",
    "demande, ignorez simplement ce message.",
    "",
    EMAIL_SIGNATURE,
  ].join("\n");
}

/** Formate un montant en centimes vers une chaîne lisible (ex. 2900 → 29,00 €). */
export function formatAmount(cents: number, currency: string): string {
  const value = (cents / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2 });
  return `${value} ${currency.toUpperCase() === "EUR" ? "€" : currency.toUpperCase()}`;
}

/** « 8 décembre 2026 à 14 h 32 », heure de Paris quel que soit le serveur. */
export function parisDateTime(date: Date): string {
  const parts = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";
  return `${part("day")} ${part("month")} ${part("year")} à ${Number(part("hour"))} h ${part("minute")}`;
}

/** « 15 décembre 2026 », heure de Paris. */
export const parisDate = (date: Date) =>
  date.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "long" });

/** SIREN lisible : « 123 456 789 ». */
export const formatSiren = (siren: string) => siren.replace(/^(\d{3})(\d{3})(\d{3})$/, "$1 $2 $3");
