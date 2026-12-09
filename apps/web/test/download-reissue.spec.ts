// @vitest-environment node
//
// Renvoi d'un lien de téléchargement — docs/05-shop.md §6 (CGV art. 6 : « qui
// lui renvoie un lien »). Lancé par Franck à la demande d'Éléonore, depuis le
// conteneur web seulement.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { type Database, downloadGrants, orders } from "@encre/db";
import { drizzle } from "drizzle-orm/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { isLoopback, reissueDownload } from "../server/utils/download-reissue";
import { findGrantByToken } from "../server/utils/paid-download";

const MIGRATIONS = [
  "0000_messy_yellowjacket.sql",
  "0010_labo_vente_fichiers.sql",
  "0011_download_grace.sql",
].map((file) => fileURLToPath(new URL(`../../../packages/db/migrations/${file}`, import.meta.url)));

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

async function order(over: { status?: "paid" | "refunded"; licence?: "equipe" | null } = {}) {
  const [row] = await db
    .insert(orders)
    .values({
      stripeSessionId: `cs_${Math.random()}`,
      email: "camille@exemple.fr",
      items: [
        { stripeProductId: "prod_1", name: "Kit", quantity: 1, unitAmount: 3900, currency: "eur" },
      ],
      amountTotal: 3900,
      status: over.status ?? "paid",
      licence: over.licence === undefined ? "equipe" : over.licence,
    })
    .returning();
  return row?.id ?? "";
}

describe("reissueDownload", () => {
  it("crée un nouveau droit utilisable 7 jours pour une commande payée", async () => {
    const id = await order();
    const now = new Date();
    const result = await reissueDownload(db, id, now);
    if (!result.ok) throw new Error(result.reason);
    expect(result.order.id).toBe(id);
    expect(result.download.expiresAt.getTime() - now.getTime()).toBe(7 * 86_400_000);
    expect(await findGrantByToken(db, result.download.token)).toMatchObject({
      usable: true,
      remaining: 1,
    });
    expect(await db.select().from(downloadGrants)).toHaveLength(1);
  });

  it("refuse une commande inconnue, remboursée ou qui n'est pas un fichier", async () => {
    expect(await reissueDownload(db, "00000000-0000-7000-8000-000000000000")).toEqual({
      ok: false,
      reason: "commande introuvable",
    });
    expect(await reissueDownload(db, "pas-un-uuid")).toEqual({
      ok: false,
      reason: "commande introuvable",
    });
    expect(await reissueDownload(db, await order({ status: "refunded" }))).toEqual({
      ok: false,
      reason: "commande non payée (remboursée ?)",
    });
    expect(await reissueDownload(db, await order({ licence: null }))).toEqual({
      ok: false,
      reason: "pas une commande de fichier",
    });
  });
});

describe("isLoopback", () => {
  it("n'accepte que l'intérieur du conteneur", () => {
    for (const address of ["127.0.0.1", "::1", "::ffff:127.0.0.1"])
      expect(isLoopback(address)).toBe(true);
    for (const address of ["172.18.0.5", "10.0.0.1", "", undefined])
      expect(isLoopback(address)).toBe(false);
  });
});
