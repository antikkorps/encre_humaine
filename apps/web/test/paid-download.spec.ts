// @vitest-environment node
//
// Téléchargement d'un fichier acheté — docs/05-shop.md §6. Sous Postgres réel
// (PGlite) : un seul téléchargement, même avec deux clics simultanés ; refus
// après 7 jours ou après remboursement ; essai rendu si l'envoi échoue.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { type Database, downloadGrants, orders } from "@encre/db";
import { drizzle } from "drizzle-orm/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { ProductFileRef } from "../server/utils/lab-product";
import { generateConfirmationToken } from "../server/utils/newsletter";
import { type PurchasedFile, startPaidDelivery } from "../server/utils/paid-delivery";
import {
  consumeGrant,
  DOWNLOAD_GRACE_MS,
  findGrantBySession,
  findGrantByToken,
  isCheckoutSessionId,
  markDelivered,
  releaseGrant,
} from "../server/utils/paid-download";

const MIGRATIONS = [
  "0000_messy_yellowjacket.sql",
  "0010_labo_vente_fichiers.sql",
  "0011_download_grace.sql",
].map((file) => fileURLToPath(new URL(`../../../packages/db/migrations/${file}`, import.meta.url)));
const DAY = 86_400_000;

let pg: PGlite;
let db: Database;

beforeAll(async () => {
  pg = new PGlite();
  for (const migration of MIGRATIONS) await pg.exec(readFileSync(migration, "utf8"));
  db = drizzle(pg) as unknown as Database;
});

beforeEach(async () => {
  await pg.exec('TRUNCATE TABLE "app"."orders" CASCADE;');
});

/** Une commande payée et son droit ; renvoie le jeton en clair. */
async function purchase(over: { status?: "paid" | "refunded"; expiresInDays?: number } = {}) {
  const [order] = await db
    .insert(orders)
    .values({
      stripeSessionId: "cs_1",
      email: "camille@exemple.fr",
      items: [
        { stripeProductId: "prod_1", name: "Kit", quantity: 1, unitAmount: 3900, currency: "eur" },
      ],
      amountTotal: 3900,
      status: over.status ?? "paid",
      licence: "individuelle",
    })
    .returning();
  const { token, tokenHash } = generateConfirmationToken();
  const expiresAt = new Date(Date.now() + (over.expiresInDays ?? 7) * DAY);
  await db
    .insert(downloadGrants)
    .values({ orderId: order?.id ?? "", stripeProductId: "prod_1", tokenHash, expiresAt });
  return { token, orderId: order?.id ?? "" };
}

describe("findGrantByToken / findGrantBySession", () => {
  it("retrouve le droit par le jeton du mail ou par la session Stripe", async () => {
    const { token } = await purchase();
    const byToken = await findGrantByToken(db, token);
    expect(byToken).toMatchObject({
      stripeProductId: "prod_1",
      licence: "individuelle",
      remaining: 1,
      usable: true,
    });
    expect((await findGrantBySession(db, "cs_1"))?.id).toBe(byToken?.id);
    expect(await findGrantByToken(db, "inconnu")).toBeNull();
  });

  it("un droit remboursé ou expiré se lit mais n'est plus utilisable", async () => {
    const { token } = await purchase({ status: "refunded" });
    expect(await findGrantByToken(db, token)).toMatchObject({ usable: false });
  });
});

describe("consumeGrant", () => {
  it("deux clics simultanés passent (grâce), puis le lien est grillé", async () => {
    const { token } = await purchase();
    const grant = await findGrantByToken(db, token);
    const t0 = new Date();
    const results = await Promise.all([
      consumeGrant(db, grant?.id ?? "", t0),
      consumeGrant(db, grant?.id ?? "", t0),
    ]);
    expect(results).toEqual([true, true]);
    const after = new Date(t0.getTime() + DOWNLOAD_GRACE_MS + 1);
    expect(await findGrantByToken(db, token, after)).toMatchObject({ remaining: 0, usable: false });
  });

  it("refuse après 7 jours et après remboursement", async () => {
    const expired = await purchase({ expiresInDays: -1 });
    const grant = await findGrantByToken(db, expired.token);
    expect(await consumeGrant(db, grant?.id ?? "")).toBe(false);
    await pg.exec('TRUNCATE TABLE "app"."orders" CASCADE;');
    const refunded = await purchase({ status: "refunded" });
    const refundedGrant = await findGrantByToken(db, refunded.token);
    expect(await consumeGrant(db, refundedGrant?.id ?? "")).toBe(false);
  });

  it("releaseGrant rend l'essai quand l'envoi du fichier échoue", async () => {
    const { token } = await purchase();
    const grant = await findGrantByToken(db, token);
    await consumeGrant(db, grant?.id ?? "");
    await releaseGrant(db, grant?.id ?? "");
    expect(await findGrantByToken(db, token)).toMatchObject({ remaining: 1, usable: true });
    await releaseGrant(db, grant?.id ?? ""); // jamais en dessous de zéro
    expect(await findGrantByToken(db, token)).toMatchObject({ remaining: 1 });
  });
});

describe("15 minutes de grâce après le premier téléchargement", () => {
  const MINUTE = 60_000;

  it("le lien se relance pendant 15 minutes, puis il est grillé", async () => {
    const { token } = await purchase();
    const grant = await findGrantByToken(db, token);
    const t0 = new Date();
    expect(await consumeGrant(db, grant?.id ?? "", t0)).toBe(true);
    const later = new Date(t0.getTime() + 10 * MINUTE);
    expect(await findGrantByToken(db, token, later)).toMatchObject({ remaining: 0, usable: true });
    expect(await consumeGrant(db, grant?.id ?? "", later)).toBe(true);
    const tooLate = new Date(t0.getTime() + 16 * MINUTE);
    expect(await findGrantByToken(db, token, tooLate)).toMatchObject({ usable: false });
    expect(await consumeGrant(db, grant?.id ?? "", tooLate)).toBe(false);
  });

  it("la grâce compte depuis le PREMIER téléchargement, pas depuis le dernier", async () => {
    const { token } = await purchase();
    const grant = await findGrantByToken(db, token);
    const t0 = new Date();
    await consumeGrant(db, grant?.id ?? "", t0);
    await consumeGrant(db, grant?.id ?? "", new Date(t0.getTime() + 14 * MINUTE));
    expect(await consumeGrant(db, grant?.id ?? "", new Date(t0.getTime() + 20 * MINUTE))).toBe(
      false,
    );
  });

  it("pas de grâce au-delà des 7 jours ni après remboursement", async () => {
    const { token } = await purchase({ status: "refunded" });
    const grant = await findGrantByToken(db, token);
    expect(await consumeGrant(db, grant?.id ?? "")).toBe(false);
  });

  it("un essai rendu (rien reçu) efface le début de la grâce", async () => {
    const { token } = await purchase();
    const grant = await findGrantByToken(db, token);
    const t0 = new Date();
    await consumeGrant(db, grant?.id ?? "", t0);
    await releaseGrant(db, grant?.id ?? "");
    // Une heure plus tard, l'essai est intact : il n'a jamais servi.
    const hourLater = new Date(t0.getTime() + 60 * MINUTE);
    expect(await consumeGrant(db, grant?.id ?? "", hourLater)).toBe(true);
  });
});

describe("markDelivered", () => {
  it("note le premier téléchargement sur la commande, sans écraser sa date", async () => {
    const { orderId } = await purchase();
    await markDelivered(db, orderId);
    const [first] = await db.select().from(orders);
    expect(first?.fulfillmentStatus).toBe("delivered");
    await markDelivered(db, orderId);
    const [again] = await db.select().from(orders);
    expect(again?.fulfilledAt?.getTime()).toBe(first?.fulfilledAt?.getTime());
  });
});

describe("après un renvoi de lien", () => {
  it("la page de confirmation prend le droit le plus récent de la commande", async () => {
    const { orderId } = await purchase();
    const first = await findGrantBySession(db, "cs_1");
    await consumeGrant(db, first?.id ?? "", new Date(Date.now() - 20 * 60_000));
    const { tokenHash } = generateConfirmationToken();
    await db.insert(downloadGrants).values({
      orderId,
      stripeProductId: "prod_1",
      tokenHash,
      expiresAt: new Date(Date.now() + 7 * DAY),
      createdAt: new Date(Date.now() + 1000),
    });
    expect(await findGrantBySession(db, "cs_1")).toMatchObject({ usable: true, remaining: 1 });
  });
});

describe("isCheckoutSessionId", () => {
  it("n'accepte que la forme d'un identifiant de session Stripe", () => {
    expect(isCheckoutSessionId("cs_test_a1B2c3D4e5F6g7H8i9")).toBe(true);
    expect(isCheckoutSessionId("cs_live_a1B2c3D4e5F6g7H8i9")).toBe(true);
    expect(isCheckoutSessionId("cs_1")).toBe(false);
    expect(isCheckoutSessionId("pi_test_a1B2c3D4e5F6g7H8i9")).toBe(false);
    expect(isCheckoutSessionId("cs_test_a1B2c3D4e5F6'; drop")).toBe(false);
  });
});

describe("startPaidDelivery", () => {
  const file: ProductFileRef = {
    id: "f1",
    type: "application/zip",
    filename: "kit.zip",
    format: "ZIP",
    size: 800_000,
  };
  const product: PurchasedFile = { slug: "kit", name: "Kit", file };
  const body = () => new ReadableStream({ start: (c) => c.close() });
  const deps = (over: Partial<Parameters<typeof startPaidDelivery>[2]> = {}) => ({
    loadFile: async () => product,
    fetchFile: async () => body(),
    ...over,
  });

  async function grantOf(token: string) {
    const grant = await findGrantByToken(db, token);
    if (!grant) throw new Error("droit introuvable");
    return grant;
  }

  it("envoi terminé : l'essai est pris et la commande passe « livrée »", async () => {
    const { token } = await purchase();
    const delivery = await startPaidDelivery(db, await grantOf(token), deps());
    if (!delivery.ok) throw new Error(delivery.reason);
    expect(delivery.product.slug).toBe("kit");
    await delivery.settle(true);
    expect(await findGrantByToken(db, token)).toMatchObject({ remaining: 0 });
    const [order] = await db.select().from(orders);
    expect(order?.fulfillmentStatus).toBe("delivered");
  });

  it("connexion coupée avant la fin : l'essai est rendu, rien n'est livré", async () => {
    const { token } = await purchase();
    const delivery = await startPaidDelivery(db, await grantOf(token), deps());
    if (!delivery.ok) throw new Error(delivery.reason);
    await delivery.settle(false);
    expect(await findGrantByToken(db, token)).toMatchObject({ remaining: 1, deliveredAt: null });
  });

  it("fichier illisible après la prise de l'essai : l'essai est rendu", async () => {
    const { token } = await purchase();
    const delivery = await startPaidDelivery(
      db,
      await grantOf(token),
      deps({ fetchFile: async () => null }),
    );
    expect(delivery).toEqual({ ok: false, reason: "unreadable" });
    expect(await findGrantByToken(db, token)).toMatchObject({ remaining: 1 });
  });

  it("produit introuvable : rien n'est décompté", async () => {
    const { token } = await purchase();
    const delivery = await startPaidDelivery(
      db,
      await grantOf(token),
      deps({ loadFile: async () => null }),
    );
    expect(delivery).toEqual({ ok: false, reason: "missing" });
    expect(await findGrantByToken(db, token)).toMatchObject({ remaining: 1 });
  });

  it("lien déjà utilisé : refus, sans lire le fichier", async () => {
    const { token } = await purchase();
    const grant = await grantOf(token);
    // Premier téléchargement il y a 20 minutes : la grâce est passée.
    await consumeGrant(db, grant.id, new Date(Date.now() - 20 * 60_000));
    let fetched = false;
    const fetchFile = async () => {
      fetched = true;
      return body();
    };
    const delivery = await startPaidDelivery(db, grant, deps({ fetchFile }));
    expect(delivery).toEqual({ ok: false, reason: "used" });
    expect(fetched).toBe(false);
  });
});
