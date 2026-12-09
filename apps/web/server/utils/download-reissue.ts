import { type Database, eq, type Order, orders } from "@encre/db";
import { grantDownload, type OrderDownload } from "./orders";

/**
 * Renvoi d'un lien de téléchargement — docs/05-shop.md §6 (CGV art. 6). Mail
 * perdu, lien utilisé ou fichier égaré : un NOUVEAU droit (un téléchargement,
 * 7 jours) pour la même commande ; l'ancien reste tel quel. Sans globals Nitro
 * → testable sous PGlite.
 */
export type Reissue =
  | { ok: true; order: Order; download: OrderDownload }
  | { ok: false; reason: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function reissueDownload(
  db: Database,
  orderId: string,
  now = new Date(),
): Promise<Reissue> {
  // Un identifiant mal recopié ne doit pas devenir une erreur Postgres.
  const [order] = UUID_RE.test(orderId)
    ? await db.select().from(orders).where(eq(orders.id, orderId)).limit(1)
    : [];
  if (!order) return { ok: false, reason: "commande introuvable" };
  if (order.status !== "paid") return { ok: false, reason: "commande non payée (remboursée ?)" };
  const download = await grantDownload(db, order, now);
  return download
    ? { ok: true, order, download }
    : { ok: false, reason: "pas une commande de fichier" };
}

/**
 * La requête vient-elle de l'intérieur du conteneur web ? Caddy et les autres
 * conteneurs arrivent par le réseau Docker, jamais par la boucle locale.
 */
export function isLoopback(address: string | undefined): boolean {
  return address === "127.0.0.1" || address === "::1" || address === "::ffff:127.0.0.1";
}
