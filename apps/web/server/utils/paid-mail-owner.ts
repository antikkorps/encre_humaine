import type { Order } from "@encre/db";
import { LICENCE_INVOICE_LABEL } from "@encre/shared/validation";
import { noMarkup } from "./mail-markup";
import { discountOf } from "./paid-mail-recap";
import { formatAmount, formatSiren, parisDateTime } from "./transactional-email-text";

/**
 * Alerte « Nouvelle vente » pour Éléonore — docs/05-shop.md §7. Les commandes
 * ne sont pas dans l'admin : ce mail est sa seule trace côté site. Texte brut ;
 * répondre écrit directement à l'acheteur.
 */
export function renderOwnerSaleMail(order: Order) {
  const amount = (cents: number) => formatAmount(cents, order.currency);
  const product = noMarkup(order.items[0]?.name) || "Fichier";
  const edition = order.edition ? ` (${noMarkup(order.edition)})` : "";
  const discount = discountOf(order);
  const code =
    order.promotionCode && discount > 0
      ? ` (code ${noMarkup(order.promotionCode)} : -${amount(discount)})`
      : "";
  const lines = [
    "Une vente vient d'être payée sur le site.",
    "",
    `Produit : ${product}${edition}`,
    order.licence ? `Licence : ${LICENCE_INVOICE_LABEL[order.licence]}` : null,
    `Montant : ${amount(order.amountTotal)}${code}`,
    `Acheteur : ${[order.name, order.email].filter(Boolean).join(", ")}`,
    ...licenseeLines(order),
    order.cgvAcceptedAt
      ? `Cases cochées : CGV v${order.cgvVersion}, licence et accès immédiat, le ${parisDateTime(order.cgvAcceptedAt)}`
      : null,
    `Accepte d'être recontacté·e : ${order.contactOk ? "oui" : "non"}`,
    `Commande : ${order.id}`,
    "",
    "La facture est dans votre tableau de bord Stripe.",
    "Répondre à ce mail écrit directement à l'acheteur.",
  ];
  return {
    subject: `Nouvelle vente : ${amount(order.amountTotal)}, ${product}`,
    replyTo: order.email,
    text: lines.filter((line) => line !== null).join("\n"),
  };
}

/** Organisation (équipe, entreprise) ou utilisateur nommé (individuelle). */
function licenseeLines(order: Order): string[] {
  if (order.licenseeOrg) {
    const siren = order.licenseeSiren ? `, SIREN ${formatSiren(order.licenseeSiren)}` : "";
    return [`Organisation : ${noMarkup(order.licenseeOrg)}${siren}`];
  }
  return order.licenseeName ? [`Utilisateur nommé : ${noMarkup(order.licenseeName)}`] : [];
}
