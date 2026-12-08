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
import { generateConfirmationToken } from "../server/utils/newsletter";
import {
  consumeGrant,
  findGrantBySession,
  findGrantByToken,
  markDelivered,
  releaseGrant,
} from "../server/utils/paid-download";

const MIGRATIONS = ["0000_messy_yellowjacket.sql", "0010_labo_vente_fichiers.sql"].map((file) =>
  fileURLToPath(new URL(`../../../packages/db/migrations/${file}`, import.meta.url)),
);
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
    expect(byToken).toMatchObject({ stripeProductId: "prod_1", remaining: 1, usable: true });
    expect((await findGrantBySession(db, "cs_1"))?.id).toBe(byToken?.id);
    expect(await findGrantByToken(db, "inconnu")).toBeNull();
  });

  it("un droit remboursé ou expiré se lit mais n'est plus utilisable", async () => {
    const { token } = await purchase({ status: "refunded" });
    expect(await findGrantByToken(db, token)).toMatchObject({ usable: false });
  });
});

describe("consumeGrant", () => {
  it("un seul téléchargement, même avec deux clics simultanés", async () => {
    const { token } = await purchase();
    const grant = await findGrantByToken(db, token);
    const results = await Promise.all([
      consumeGrant(db, grant?.id ?? ""),
      consumeGrant(db, grant?.id ?? ""),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await findGrantByToken(db, token)).toMatchObject({ remaining: 0, usable: false });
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
