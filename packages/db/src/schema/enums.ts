import { app } from "./_schema.ts";

/** Enums du schéma `app` — docs/01-data-model.md §4. */
export const audienceEnum = app.enum("audience", ["organisation", "particulier"]);
export const orderStatusEnum = app.enum("order_status", [
  "paid",
  "refunded",
  "partially_refunded",
  "canceled",
]);
export const fulfillmentStatusEnum = app.enum("fulfillment_status", [
  "pending",
  "shipped",
  "delivered",
]);
/** Diagnostic B2B (organisations) ou B2C (particuliers) — docs/11-diagnostics.md. */
export const diagnosticKindEnum = app.enum("diagnostic_kind", ["b2b", "b2c"]);
export const leadStatusEnum = app.enum("lead_status", ["new", "contacted", "closed"]);
export const subscriberStatusEnum = app.enum("subscriber_status", [
  "pending",
  "confirmed",
  "unsubscribed",
]);
/** « Vous êtes plutôt… » du formulaire des ressources gratuites — docs/05-shop.md §13. */
export const downloadProfileEnum = app.enum("download_profile", [
  "leader_hr",
  "manager",
  "transition",
]);
/** Licence d'un fichier vendu — CGV numériques art. 7.2, docs/05-shop.md §1. */
export const licenceEnum = app.enum("licence", ["individuelle", "equipe", "entreprise"]);
