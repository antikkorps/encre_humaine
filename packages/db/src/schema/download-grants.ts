import { index, integer, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { createdAt, primaryId, updatedAt } from "./_helpers.ts";
import { app } from "./_schema.ts";
import { orders } from "./orders.ts";

/**
 * Table `download_grants` — droit de télécharger un fichier acheté
 * (docs/05-shop.md §6). Créé par le webhook dans la même transaction que la
 * commande. Seule l'empreinte du jeton est gardée (jamais le jeton en clair).
 * Le fichier est résolu au téléchargement par `stripe_product_id` : une
 * version corrigée par Éléonore profite aux acheteurs.
 */
export const downloadGrants = app.table(
  "download_grants",
  {
    id: primaryId(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    stripeProductId: text("stripe_product_id").notNull(),
    tokenHash: text("token_hash").notNull(),
    // Un seul téléchargement (décision d'Éléonore du 2026-12-08) ; la colonne
    // reste pour un renvoi ou un changement de règle sans migration.
    maxDownloads: integer("max_downloads").notNull().default(1),
    downloadCount: integer("download_count").notNull().default(0),
    // Début des 15 minutes de grâce (docs/05 §6) : le serveur ne peut pas savoir
    // si le navigateur a tout reçu, le lien se relance donc un court moment.
    firstDownloadedAt: timestamp("first_downloaded_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("download_grants_token_ux").on(t.tokenHash),
    index("download_grants_order_ix").on(t.orderId),
  ],
);
