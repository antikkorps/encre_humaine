import type { Database } from "@encre/db";
import type { DeliverableFile } from "./lab-file-stream";
import { consumeGrant, type GrantView, markDelivered, releaseGrant } from "./paid-download";

/**
 * Remise d'un fichier acheté — docs/05-shop.md §6, points 2 à 6. Un seul
 * téléchargement, relançable 15 minutes : l'essai est pris AVANT l'envoi, puis
 * rendu si l'envoi n'aboutit pas. Pendant la grâce, chaque clic remet le fichier. Directus et le flux sont
 * injectés → testable sous PGlite.
 */

/** Produit acheté, résolu au téléchargement (une version corrigée en profite). */
export interface PurchasedFile extends DeliverableFile {
  name: string;
}

export interface DeliveryDeps {
  loadFile(stripeProductId: string): Promise<PurchasedFile | null>;
  fetchFile(product: PurchasedFile): Promise<ReadableStream | null>;
}

/** `used` : épuisé, expiré ou remboursé ; `missing` : produit sans fichier ; `unreadable` : CMS en panne. */
export type DeliveryFailure = "used" | "missing" | "unreadable";

export type Delivery =
  | { ok: false; reason: DeliveryFailure }
  | {
      ok: true;
      product: PurchasedFile;
      body: ReadableStream;
      /** À appeler à la fin de l'envoi : `true` livré, `false` interrompu. */
      settle(finished: boolean): Promise<void>;
    };

export async function startPaidDelivery(
  db: Database,
  grant: GrantView,
  deps: DeliveryDeps,
  now = new Date(),
): Promise<Delivery> {
  // Produit d'abord : sans fichier, inutile de prendre puis rendre l'essai.
  const product = await deps.loadFile(grant.stripeProductId);
  if (!product) return { ok: false, reason: "missing" };
  if (!(await consumeGrant(db, grant.id, now))) return { ok: false, reason: "used" };

  const body = await deps.fetchFile(product);
  if (!body) {
    await releaseGrant(db, grant.id);
    return { ok: false, reason: "unreadable" };
  }
  const settle = (finished: boolean) =>
    finished ? markDelivered(db, grant.orderId) : releaseGrant(db, grant.id);
  return { ok: true, product, body, settle };
}
