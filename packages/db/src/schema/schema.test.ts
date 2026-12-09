import { getTableConfig } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { contactLeads } from "./contact-leads.ts";
import { diagnostics } from "./diagnostics.ts";
import { downloadGrants } from "./download-grants.ts";
import { newsletterSubscribers } from "./newsletter-subscribers.ts";
import { orders } from "./orders.ts";
import { resourceDownloads } from "./resource-downloads.ts";

/**
 * Tests de structure (offline). L'idempotence réelle du webhook
 * (double INSERT ON CONFLICT → 1 ligne) sera testée avec PGlite au moment
 * de l'endpoint webhook — docs/03 §5.1 / BACKLOG Phase 1.
 */
describe("schéma app", () => {
  it("orders est dans le schéma app", () => {
    expect(getTableConfig(orders).schema).toBe("app");
  });

  it("orders porte un index unique sur stripe_session_id (idempotence)", () => {
    const { indexes } = getTableConfig(orders);
    const unique = indexes.find((i) => i.config.name === "orders_stripe_session_ux");
    expect(unique?.config.unique).toBe(true);
    expect(unique?.config.columns.map((c) => (c as { name: string }).name)).toContain(
      "stripe_session_id",
    );
  });

  it("contact_leads ne contient AUCUNE colonne IP (RGPD, docs/01 §6)", () => {
    const cols = getTableConfig(contactLeads).columns.map((c) => c.name);
    expect(cols).not.toContain("ip");
    expect(cols).not.toContain("consent_ip");
  });

  it("newsletter_subscribers a un index unique sur email", () => {
    const { indexes } = getTableConfig(newsletterSubscribers);
    const unique = indexes.find((i) => i.config.name === "subscribers_email_ux");
    expect(unique?.config.unique).toBe(true);
  });

  it("montants en entiers (centimes), pas de float monétaire", () => {
    const cols = getTableConfig(orders).columns;
    for (const name of ["amount_total", "amount_shipping", "amount_vat"]) {
      const col = cols.find((c) => c.name === name);
      expect(col?.columnType).toBe("PgInteger");
    }
  });

  // Diagnostics B2B/B2C — docs/11-diagnostics.md.
  it("diagnostics : schéma app, aucune IP, aucune colonne pour la réponse sensible", () => {
    const cfg = getTableConfig(diagnostics);
    expect(cfg.schema).toBe("app");
    const cols = cfg.columns.map((c) => c.name);
    expect(cols).not.toContain("ip");
    expect(cols.some((c) => c.includes("difficulty"))).toBe(false);
  });

  it("diagnostics : un jeton de rapport ne désigne qu'un seul diagnostic", () => {
    const unique = getTableConfig(diagnostics).indexes.find(
      (i) => i.config.name === "diagnostics_report_token_ux",
    );
    expect(unique?.config.unique).toBe(true);
  });

  it("resource_downloads : schéma app, jeton unique, aucune colonne IP (docs/05 §13.3)", () => {
    const { schema, columns, indexes } = getTableConfig(resourceDownloads);
    expect(schema).toBe("app");
    const cols = columns.map((c) => c.name);
    expect(cols).not.toContain("ip");
    expect(cols).not.toContain("consent_ip");
    expect(cols).not.toContain("token"); // seule l'empreinte est stockée
    const unique = indexes.find((i) => i.config.name === "resource_downloads_token_ux");
    expect(unique?.config.unique).toBe(true);
  });

  it("download_grants : jeton unique, un seul téléchargement par défaut, 7 jours (docs/05 §6)", () => {
    const { schema, columns, indexes } = getTableConfig(downloadGrants);
    expect(schema).toBe("app");
    const cols = Object.fromEntries(columns.map((c) => [c.name, c]));
    expect(Object.keys(cols)).not.toContain("token");
    expect(Object.keys(cols)).not.toContain("ip");
    expect(cols.max_downloads?.default).toBe(1);
    expect(cols.download_count?.default).toBe(0);
    expect(cols.order_id?.notNull).toBe(true);
    const unique = indexes.find((i) => i.config.name === "download_grants_token_ux");
    expect(unique?.config.unique).toBe(true);
  });

  it("orders garde la preuve de la commande de fichier (docs/05 §6)", () => {
    const cols = getTableConfig(orders).columns.map((c) => c.name);
    for (const name of [
      "licence",
      "licensee_name",
      "licensee_org",
      "licensee_siren",
      "edition",
      "cgv_version",
      "cgv_accepted_at",
      "licence_ack_at",
      "withdrawal_waiver_at",
      "contact_ok",
      "promotion_code",
    ]) {
      expect(cols, name).toContain(name);
    }
  });
});
