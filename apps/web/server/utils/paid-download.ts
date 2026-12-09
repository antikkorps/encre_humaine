import {
  and,
  type Database,
  desc,
  downloadGrants,
  eq,
  gt,
  isNull,
  or,
  orders,
  sql,
} from "@encre/db";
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
  /** Encore téléchargeable : essai restant ou grâce en cours, pas expiré, commande payée. */
  usable: boolean;
}

/**
 * Après le premier téléchargement, le lien se relance encore 15 minutes : le
 * serveur ne peut pas savoir si le navigateur a tout reçu (tampons réseau), un
 * téléchargement coupé ne doit pas coûter l'achat (décision du 2026-12-09).
 */
export const DOWNLOAD_GRACE_MS = 15 * 60_000;

const GRANT_FIELDS = {
  id: downloadGrants.id,
  orderId: downloadGrants.orderId,
  stripeProductId: downloadGrants.stripeProductId,
  maxDownloads: downloadGrants.maxDownloads,
  downloadCount: downloadGrants.downloadCount,
  expiresAt: downloadGrants.expiresAt,
  firstDownloadedAt: downloadGrants.firstDownloadedAt,
  status: orders.status,
  fulfilledAt: orders.fulfilledAt,
  items: orders.items,
  licence: orders.licence,
};
type GrantRow = { [K in keyof typeof GRANT_FIELDS]: (typeof GRANT_FIELDS)[K]["_"]["data"] };

/** Les 15 minutes qui suivent le premier téléchargement. */
const inGrace = (firstDownloadedAt: Date | null, now: Date) =>
  firstDownloadedAt !== null && now.getTime() - firstDownloadedAt.getTime() < DOWNLOAD_GRACE_MS;

function toView(row: GrantRow, now: Date): GrantView {
  const remaining = Math.max(0, row.maxDownloads - row.downloadCount);
  const open = remaining > 0 || inGrace(row.firstDownloadedAt, now);
  return {
    id: row.id,
    orderId: row.orderId,
    stripeProductId: row.stripeProductId,
    productName: row.items[0]?.name ?? "Votre fichier",
    licence: row.licence,
    remaining,
    expiresAt: row.expiresAt,
    deliveredAt: row.fulfilledAt,
    usable: open && row.expiresAt > now && row.status === "paid",
  };
}

async function findGrant(db: Database, where: ReturnType<typeof eq>, now: Date) {
  const [row] = await db
    .select(GRANT_FIELDS)
    .from(downloadGrants)
    .innerJoin(orders, eq(orders.id, downloadGrants.orderId))
    .where(where)
    // Après un renvoi, une commande a plusieurs droits : le plus récent fait foi.
    .orderBy(desc(downloadGrants.createdAt))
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
 * téléchargement. Refusé si épuisé hors grâce, expiré ou si la commande n'est
 * plus payée (remboursement). Renvoie `true` si l'essai est pris.
 */
export async function consumeGrant(db: Database, grantId: string, now = new Date()) {
  const taken = await db
    .update(downloadGrants)
    .set({
      downloadCount: sql`${downloadGrants.downloadCount} + 1`,
      // Date en texte ISO + cast : postgres-js refuse une Date brute dans un
      // fragment `sql` (PGlite l'accepte, les tests ne le verraient pas).
      firstDownloadedAt: sql`coalesce(${downloadGrants.firstDownloadedAt}, ${now.toISOString()}::timestamptz)`,
      updatedAt: now,
    })
    .where(
      and(
        eq(downloadGrants.id, grantId),
        or(
          sql`${downloadGrants.downloadCount} < ${downloadGrants.maxDownloads}`,
          gt(downloadGrants.firstDownloadedAt, new Date(now.getTime() - DOWNLOAD_GRACE_MS)),
        ),
        gt(downloadGrants.expiresAt, now),
        sql`exists (select 1 from ${orders} where ${orders.id} = ${downloadGrants.orderId} and ${orders.status} = 'paid')`,
      ),
    )
    .returning({ id: downloadGrants.id });
  return taken.length === 1;
}

/**
 * Rend l'essai : l'envoi a échoué ou a été coupé, le client n'a rien reçu.
 * Revenu à zéro, le lien n'a jamais servi : la grâce n'a pas commencé.
 */
export async function releaseGrant(db: Database, grantId: string): Promise<void> {
  await db
    .update(downloadGrants)
    .set({
      downloadCount: sql`${downloadGrants.downloadCount} - 1`,
      firstDownloadedAt: sql`case when ${downloadGrants.downloadCount} = 1 then null else ${downloadGrants.firstDownloadedAt} end`,
    })
    .where(and(eq(downloadGrants.id, grantId), gt(downloadGrants.downloadCount, 0)));
}

/** Premier téléchargement réussi : signal « livré » pour Éléonore, date gardée. */
export async function markDelivered(db: Database, orderId: string, now = new Date()) {
  await db
    .update(orders)
    .set({ fulfillmentStatus: "delivered", fulfilledAt: now })
    .where(and(eq(orders.id, orderId), isNull(orders.fulfilledAt)));
}
