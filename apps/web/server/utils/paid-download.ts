import { and, type Database, downloadGrants, eq, gt, isNull, orders, sql } from "@encre/db";
import type { LabLicence } from "@encre/shared/validation";
import { hashToken } from "./newsletter";

/**
 * Téléchargement d'un fichier acheté — docs/05-shop.md §6. Un droit se retrouve
 * par le jeton du mail ou par la session Stripe (page de confirmation) : les
 * deux chemins décomptent le MÊME compteur. Sans globals Nitro → testable
 * sous PGlite.
 */
export interface GrantView {
  id: string;
  orderId: string;
  stripeProductId: string;
  productName: string;
  /** Licence achetée (récapitulatif de la page de confirmation). */
  licence: LabLicence | null;
  remaining: number;
  expiresAt: Date;
  /** Premier téléchargement (pour « déjà téléchargé le… ») ; `null` sinon. */
  deliveredAt: Date | null;
  /** Encore téléchargeable : essai restant, pas expiré, commande payée. */
  usable: boolean;
}

const GRANT_FIELDS = {
  id: downloadGrants.id,
  orderId: downloadGrants.orderId,
  stripeProductId: downloadGrants.stripeProductId,
  maxDownloads: downloadGrants.maxDownloads,
  downloadCount: downloadGrants.downloadCount,
  expiresAt: downloadGrants.expiresAt,
  status: orders.status,
  fulfilledAt: orders.fulfilledAt,
  items: orders.items,
  licence: orders.licence,
};
type GrantRow = { [K in keyof typeof GRANT_FIELDS]: (typeof GRANT_FIELDS)[K]["_"]["data"] };

function toView(row: GrantRow, now: Date): GrantView {
  const remaining = Math.max(0, row.maxDownloads - row.downloadCount);
  return {
    id: row.id,
    orderId: row.orderId,
    stripeProductId: row.stripeProductId,
    productName: row.items[0]?.name ?? "Votre fichier",
    licence: row.licence,
    remaining,
    expiresAt: row.expiresAt,
    deliveredAt: row.fulfilledAt,
    usable: remaining > 0 && row.expiresAt > now && row.status === "paid",
  };
}

async function findGrant(db: Database, where: ReturnType<typeof eq>, now: Date) {
  const [row] = await db
    .select(GRANT_FIELDS)
    .from(downloadGrants)
    .innerJoin(orders, eq(orders.id, downloadGrants.orderId))
    .where(where)
    .limit(1);
  return row ? toView(row as GrantRow, now) : null;
}

/** Forme d'un identifiant de session Checkout : évite une requête pour n'importe quoi. */
export function isCheckoutSessionId(id: string): boolean {
  return /^cs_(test|live)_[A-Za-z0-9]{10,255}$/.test(id);
}

/** Droit du lien envoyé par mail ; `null` si le jeton est inconnu. */
export const findGrantByToken = (db: Database, token: string, now = new Date()) =>
  findGrant(db, eq(downloadGrants.tokenHash, hashToken(token)), now);

/** Droit de la commande d'une session Stripe (page de confirmation). */
export const findGrantBySession = (db: Database, sessionId: string, now = new Date()) =>
  findGrant(db, eq(orders.stripeSessionId, sessionId), now);

/**
 * Prend l'essai, de façon atomique : deux clics simultanés ne font qu'un
 * téléchargement. Refusé si épuisé, expiré ou si la commande n'est plus payée
 * (remboursement). Renvoie `true` si l'essai est pris.
 */
export async function consumeGrant(db: Database, grantId: string, now = new Date()) {
  const taken = await db
    .update(downloadGrants)
    .set({ downloadCount: sql`${downloadGrants.downloadCount} + 1`, updatedAt: now })
    .where(
      and(
        eq(downloadGrants.id, grantId),
        sql`${downloadGrants.downloadCount} < ${downloadGrants.maxDownloads}`,
        gt(downloadGrants.expiresAt, now),
        sql`exists (select 1 from ${orders} where ${orders.id} = ${downloadGrants.orderId} and ${orders.status} = 'paid')`,
      ),
    )
    .returning({ id: downloadGrants.id });
  return taken.length === 1;
}

/** Rend l'essai : l'envoi a échoué ou a été coupé, le client n'a rien reçu. */
export async function releaseGrant(db: Database, grantId: string): Promise<void> {
  await db
    .update(downloadGrants)
    .set({ downloadCount: sql`${downloadGrants.downloadCount} - 1` })
    .where(and(eq(downloadGrants.id, grantId), gt(downloadGrants.downloadCount, 0)));
}

/** Premier téléchargement réussi : signal « livré » pour Éléonore, date gardée. */
export async function markDelivered(db: Database, orderId: string, now = new Date()) {
  await db
    .update(orders)
    .set({ fulfillmentStatus: "delivered", fulfilledAt: now })
    .where(and(eq(orders.id, orderId), isNull(orders.fulfilledAt)));
}
