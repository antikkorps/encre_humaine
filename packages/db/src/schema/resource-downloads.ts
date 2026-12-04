import { boolean, index, integer, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createdAt, primaryId, updatedAt } from "./_helpers.ts";
import { app } from "./_schema.ts";
import { downloadProfileEnum } from "./enums.ts";

/**
 * Table `resource_downloads` — demandes de ressources gratuites du Laboratoire
 * (docs/05-shop.md §13.3). Une ligne par demande : la même personne peut
 * télécharger plusieurs ressources.
 *
 * RGPD : aucune IP. L'e-mail sert à envoyer la ressource et à rien d'autre sans
 * case cochée (`newsletter_opt_in`, `contact_ok`). Après 12 mois, e-mail et
 * prénom sont effacés (`anonymized_at`) ; la ligne reste pour les statistiques.
 * Le lien de téléchargement porte un jeton dont seule l'empreinte est gardée.
 */
export const resourceDownloads = app.table(
  "resource_downloads",
  {
    id: primaryId(),
    // NULL une fois la ligne anonymisée.
    email: text("email"),
    firstName: text("first_name"),
    profile: downloadProfileEnum("profile"),
    // Instantané : la liste reste lisible si la fiche est renommée ou retirée.
    productSlug: text("product_slug").notNull(),
    productName: text("product_name").notNull(),
    newsletterOptIn: boolean("newsletter_opt_in").notNull().default(false),
    contactOk: boolean("contact_ok").notNull().default(false),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    downloadCount: integer("download_count").notNull().default(0),
    emailSent: boolean("email_sent").notNull().default(false),
    sourcePage: text("source_page"),
    anonymizedAt: timestamp("anonymized_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("resource_downloads_token_ux").on(t.tokenHash),
    index("resource_downloads_email_ix").on(t.email),
    index("resource_downloads_product_ix").on(t.productSlug),
    index("resource_downloads_created_ix").on(t.createdAt),
  ],
);
