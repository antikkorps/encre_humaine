// @vitest-environment node
//
// Idempotence du webhook Stripe — docs/03-api-contracts.md §5.1 (invariant projet).
// Prouve que deux `checkout.session.completed` identiques (rejeu Stripe) ne créent
// QU'UNE commande et n'envoient QU'UN jeu d'emails. Tourne contre un Postgres réel
// embarqué (PGlite) pour valider le vrai `ON CONFLICT DO NOTHING` — pas un mock.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { type Database, downloadGrants, orders } from "@encre/db";
import { drizzle } from "drizzle-orm/pglite";
import type Stripe from "stripe";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { hashToken } from "../server/utils/newsletter";
import { isSessionPaid, type OrderEmailer, recordCheckoutSession } from "../server/utils/orders";

// 0000 crée `orders` ; 0010 lui ajoute la preuve des commandes de fichiers.
const MIGRATIONS = [
  "0000_messy_yellowjacket.sql",
  "0010_labo_vente_fichiers.sql",
  "0011_download_grace.sql",
].map((file) => fileURLToPath(new URL(`../../../packages/db/migrations/${file}`, import.meta.url)));

let pg: PGlite;
let db: Database;

beforeAll(async () => {
  pg = new PGlite();
  // `--> statement-breakpoint` commence par `--` → ligne de commentaire SQL :
  // le fichier entier est exécutable tel quel par PGlite.
  for (const migration of MIGRATIONS) await pg.exec(readFileSync(migration, "utf8"));
  db = drizzle(pg) as unknown as Database;
});

beforeEach(async () => {
  // CASCADE : `download_grants` référence `orders` (migration 0010).
  await pg.exec('TRUNCATE TABLE "app"."orders" CASCADE;');
});

/** Compteur d'envois pour vérifier « 1 commande → 1 jeu d'emails ». */
function countingEmailer() {
  const sent = { customer: 0, owner: 0 };
  const emailer: OrderEmailer = {
    async sendCustomerConfirmation() {
      sent.customer++;
    },
    async sendOwnerNotification() {
      sent.owner++;
    },
  };
  return { emailer, sent };
}

/** Session Checkout payée minimale, suffisante pour `sessionToOrder`. */
function paidSession(id = "cs_test_idem"): Stripe.Checkout.Session {
  return {
    id,
    payment_status: "paid",
    payment_intent: "pi_test_1",
    customer: "cus_test_1",
    customer_email: "client@example.com",
    customer_details: { email: "client@example.com", name: "Camille Client" },
    currency: "eur",
    amount_total: 3193,
    total_details: { amount_shipping: 293 },
    collected_information: {
      shipping_details: {
        name: "Camille Client",
        address: { line1: "1 rue de la Paix", postal_code: "75002", city: "Paris", country: "FR" },
      },
    },
    line_items: {
      data: [
        {
          description: "Serious game — Cohésion",
          quantity: 1,
          price: { unit_amount: 2900, currency: "eur", product: "prod_test_1" },
        },
      ],
    },
  } as unknown as Stripe.Checkout.Session;
}

describe("webhook Stripe — idempotence (docs/03 §5.1)", () => {
  it("deux fois le même checkout.session.completed → 1 commande, 1 jeu d'emails", async () => {
    const session = paidSession();
    const { emailer, sent } = countingEmailer();

    const first = await recordCheckoutSession(db, session, emailer);
    const second = await recordCheckoutSession(db, session, emailer);

    expect(first.created).toBe(true);
    expect(second.created).toBe(false); // rejeu : aucune insertion

    const rows = await db.select().from(orders);
    expect(rows).toHaveLength(1);
    expect(sent).toEqual({ customer: 1, owner: 1 });
  });

  it("mappe correctement la session vers la commande (snapshot)", async () => {
    const { emailer } = countingEmailer();
    await recordCheckoutSession(db, paidSession("cs_test_map"), emailer);

    const [row] = await db.select().from(orders);
    if (!row) throw new Error("commande non insérée");
    expect(row.email).toBe("client@example.com");
    expect(row.amountTotal).toBe(3193);
    expect(row.amountShipping).toBe(293);
    expect(row.vatApplied).toBe(false);
    expect(row.items).toEqual([
      {
        stripeProductId: "prod_test_1",
        name: "Serious game — Cohésion",
        quantity: 1,
        unitAmount: 2900,
        currency: "eur",
      },
    ]);
  });

  it("un échec d'envoi d'email ne fait pas échouer la persistance (best-effort)", async () => {
    const failing: OrderEmailer = {
      async sendCustomerConfirmation() {
        throw new Error("Resend indisponible");
      },
      async sendOwnerNotification() {},
    };

    const res = await recordCheckoutSession(db, paidSession("cs_test_email_fail"), failing);
    expect(res.created).toBe(true);
    expect(await db.select().from(orders)).toHaveLength(1);
  });

  it("l'alerte d'Éléonore part même si le mail de l'acheteur échoue (sa seule trace)", async () => {
    let ownerNotified = false;
    const failing: OrderEmailer = {
      async sendCustomerConfirmation() {
        throw new Error("Resend indisponible");
      },
      async sendOwnerNotification() {
        ownerNotified = true;
      },
    };
    await recordCheckoutSession(db, paidSession("cs_test_owner"), failing);
    expect(ownerNotified).toBe(true);
  });
});

/** Achat d'un fichier : métadonnées posées par `buildLabSessionParams`. */
function fileSession(id = "cs_test_file"): Stripe.Checkout.Session {
  return {
    ...paidSession(id),
    total_details: { amount_shipping: 0 },
    collected_information: null,
    customer_details: {
      email: "camille@exemple.fr",
      name: "Camille Martin",
      business_name: "Association Exemple",
    },
    discounts: [{ promotion_code: { id: "promo_1", code: "RENTREE10" } }],
    metadata: {
      product_slug: "kit-reunion",
      licence: "equipe",
      edition: "Décembre 2026",
      licensee_siren: "732829320",
      cgv_version: "1.1",
      cgv_accepted_at: "2026-12-08T13:32:00.000Z",
      licence_ack_at: "2026-12-08T13:32:00.000Z",
      withdrawal_waiver_at: "2026-12-08T13:32:00.000Z",
      contact_ok: "true",
    },
  } as unknown as Stripe.Checkout.Session;
}

/** Retient le lien remis au mail client (le seul endroit où le jeton existe en clair). */
function capturingEmailer() {
  const tokens: string[] = [];
  const emailer: OrderEmailer = {
    async sendCustomerConfirmation(_order, download) {
      if (download) tokens.push(download.token);
    },
    async sendOwnerNotification() {},
  };
  return { emailer, tokens };
}

describe("webhook Stripe — achat d'un fichier (docs/05 §6)", () => {
  it("garde la preuve de la commande : licence, SIREN, CGV, heures des cases, recontact", async () => {
    await recordCheckoutSession(db, fileSession(), capturingEmailer().emailer);
    const [row] = await db.select().from(orders);
    expect(row).toMatchObject({
      licence: "equipe",
      licenseeOrg: "Association Exemple",
      licenseeSiren: "732829320",
      licenseeName: null,
      edition: "Décembre 2026",
      cgvVersion: "1.1",
      contactOk: true,
      promotionCode: "RENTREE10",
      shipping: null,
    });
    expect(row?.cgvAcceptedAt?.toISOString()).toBe("2026-12-08T13:32:00.000Z");
    expect(row?.licenceAckAt?.toISOString()).toBe("2026-12-08T13:32:00.000Z");
    expect(row?.withdrawalWaiverAt?.toISOString()).toBe("2026-12-08T13:32:00.000Z");
  });

  it("crée UN droit de téléchargement (1 fois, 7 jours) ; seul le hash du jeton est stocké", async () => {
    const { emailer, tokens } = capturingEmailer();
    const before = Date.now();
    await recordCheckoutSession(db, fileSession(), emailer);
    const grants = await db.select().from(downloadGrants);
    expect(grants).toHaveLength(1);
    const [grant] = grants;
    expect(tokens).toHaveLength(1);
    expect(grant?.tokenHash).toBe(hashToken(tokens[0] ?? ""));
    expect(grant?.tokenHash).not.toBe(tokens[0]);
    expect(grant).toMatchObject({
      maxDownloads: 1,
      downloadCount: 0,
      stripeProductId: "prod_test_1",
    });
    const days = ((grant?.expiresAt.getTime() ?? 0) - before) / 86_400_000;
    expect(days).toBeGreaterThan(6.99);
    expect(days).toBeLessThan(7.01);
  });

  it("rejeu Stripe : ni nouveau droit, ni nouveau mail", async () => {
    const { emailer, tokens } = capturingEmailer();
    await recordCheckoutSession(db, fileSession(), emailer);
    await recordCheckoutSession(db, fileSession(), emailer);
    expect(await db.select().from(downloadGrants)).toHaveLength(1);
    expect(tokens).toHaveLength(1);
  });

  it("une ancienne commande sans licence ne crée aucun droit", async () => {
    await recordCheckoutSession(db, paidSession("cs_old"), capturingEmailer().emailer);
    expect(await db.select().from(downloadGrants)).toHaveLength(0);
  });
});

// Revue du 2026-12-09 : un code promo à 100 % donne `no_payment_required`, pas
// `paid` ; sans ce cas, la commande, le lien et les mails étaient perdus.
describe("isSessionPaid", () => {
  it("payée, ou rien à payer (code promo à 100 %) ; jamais en attente", () => {
    const session = (payment_status: string) =>
      ({ ...paidSession(), payment_status }) as Stripe.Checkout.Session;
    expect(isSessionPaid(session("paid"))).toBe(true);
    expect(isSessionPaid(session("no_payment_required"))).toBe(true);
    expect(isSessionPaid(session("unpaid"))).toBe(false);
  });
});
