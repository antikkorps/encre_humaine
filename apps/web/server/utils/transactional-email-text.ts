import type { Order } from "@encre/db";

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

/** Récapitulatif texte des lignes d'une commande. */
export function orderLines(order: Order): string {
  return order.items
    .map((it) => `- ${it.quantity} × ${it.name} (${formatAmount(it.unitAmount, it.currency)})`)
    .join("\n");
}

/** Texte du mail de confirmation de commande (docs/03 §1). */
export function orderConfirmationText(order: Order): string {
  return [
    order.name ? `Bonjour ${order.name},` : "Bonjour,",
    "",
    "Merci pour votre commande. Voici le récapitulatif :",
    "",
    orderLines(order),
    "",
    `Total : ${formatAmount(order.amountTotal, order.currency)}`,
    // Ligne absente sans frais de port, plutôt qu'une ligne vide de plus.
    ...(order.amountShipping
      ? [`dont livraison : ${formatAmount(order.amountShipping, order.currency)}`]
      : []),
    "",
    "TVA non applicable, art. 293 B du CGI.",
    "",
    "Nous revenons vers vous pour l'expédition.",
    "",
    EMAIL_SIGNATURE,
  ].join("\n");
}
