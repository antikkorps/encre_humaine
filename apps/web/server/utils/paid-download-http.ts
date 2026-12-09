import type { H3Event } from "h3";
import { sendProductFile, whenResponseClosed } from "./lab-file-stream";
import { startPaidDelivery } from "./paid-delivery";
import type { GrantView } from "./paid-download";
import { loadPurchasedFile, purchasedFileDeps } from "./purchased-product";

/**
 * Pont HTTP du téléchargement payant, commun au lien du mail et à la page de
 * confirmation — docs/05-shop.md §6 (même compteur pour les deux).
 */

/** Ce que les pages affichent d'un achat ; ni e-mail, ni identifiant de fichier. */
export async function describeGrant(grant: GrantView) {
  const product = await loadPurchasedFile(grant.stripeProductId);
  return {
    kind: "paid" as const,
    name: product?.name ?? grant.productName,
    licence: grant.licence,
    expiresAt: grant.expiresAt.toISOString(),
    usable: grant.usable,
    deliveredAt: grant.deliveredAt?.toISOString() ?? null,
    /** `null` : l'outil a été retiré depuis l'achat (Éléonore renvoie un lien). */
    file: product ? { format: product.file.format, size: product.file.size } : null,
  };
}

/**
 * Remet le fichier, ou renvoie vers `backTo` (la page qui explique) avec
 * `erreur=<raison>` : le bouton est un formulaire natif, une erreur brute
 * s'afficherait telle quelle.
 */
export async function sendPaidDownload(event: H3Event, grant: GrantView, backTo: string) {
  const delivery = await startPaidDelivery(serverDb(), grant, purchasedFileDeps);
  if (!delivery.ok) {
    const separator = backTo.includes("?") ? "&" : "?";
    return sendRedirect(event, `${backTo}${separator}erreur=${delivery.reason}`, 303);
  }
  // Un seul essai : un envoi coupé le rend, un envoi complet marque « livré ».
  whenResponseClosed(event.node.res, (finished) => {
    delivery.settle(finished).catch((err) => {
      console.error("[laboratoire] fin de téléchargement non enregistrée :", err);
    });
  });
  return sendProductFile(event, delivery.product, delivery.body);
}
