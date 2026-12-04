// @vitest-environment node
//
// Demandes de ressources gratuites (docs/05-shop.md §13) sous Postgres réel
// (PGlite) : jeton jamais stocké en clair, lien valable 30 jours, compteur sans
// plafond, anti-inondation de boîte mail, anonymisation à 12 mois.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { type Database, eq, resourceDownloads } from "@encre/db";
import { drizzle } from "drizzle-orm/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import {
  anonymizeOldDownloads,
  countDownload,
  createFreeDownload,
  FREE_DOWNLOAD_RETENTION_MS,
  FREE_DOWNLOAD_TTL_MS,
  findFreeDownload,
  markDownloadMailSent,
  recentDownloadMailExists,
} from "../server/utils/free-download";
import { hashToken } from "../server/utils/newsletter";

// 0000 crée le schéma `app` ; 0007 la table. Les GRANT (0008) visent un rôle absent de PGlite.
const MIGRATIONS = ["0000_messy_yellowjacket.sql", "0007_resource_downloads.sql"].map((file) =>
  fileURLToPath(new URL(`../../../packages/db/migrations/${file}`, import.meta.url)),
);

const REQUEST = {
  email: "rh@exemple.fr",
  firstName: "Camille",
  profile: "leader_hr" as const,
  productSlug: "gepp-en-une-page",
  productName: "La GEPP en une page",
  newsletterOptIn: true,
  contactOk: false,
  sourcePage: "/laboratoire/gepp-en-une-page",
};

describe("demandes de ressources gratuites", () => {
  let db: Database;
  const now = new Date("2026-12-04T10:00:00Z");

  beforeAll(async () => {
    const pg = new PGlite();
    for (const migration of MIGRATIONS) await pg.exec(readFileSync(migration, "utf8"));
    db = drizzle(pg) as unknown as Database;
  });

  it("enregistre la demande et ne garde que l'empreinte du jeton", async () => {
    const token = await createFreeDownload(db, REQUEST, now);
    expect(token).toMatch(/^[\w-]{40,}$/);
    const [row] = await db
      .select()
      .from(resourceDownloads)
      .where(eq(resourceDownloads.tokenHash, hashToken(token)));
    expect(row).toMatchObject({ email: "rh@exemple.fr", profile: "leader_hr", downloadCount: 0 });
    expect(JSON.stringify(row)).not.toContain(token);
    expect(row?.expiresAt.getTime()).toBe(now.getTime() + FREE_DOWNLOAD_TTL_MS);
  });

  it("retrouve la demande par son jeton pendant 30 jours, plus après", async () => {
    const token = await createFreeDownload(db, REQUEST, now);
    expect(await findFreeDownload(db, token, now)).toMatchObject({
      productSlug: REQUEST.productSlug,
    });
    const later = new Date(now.getTime() + FREE_DOWNLOAD_TTL_MS + 1000);
    expect(await findFreeDownload(db, token, later)).toBeNull();
    expect(await findFreeDownload(db, "jeton-inconnu-mais-de-bonne-longueur-0000", now)).toBeNull();
  });

  it("compte chaque téléchargement, sans plafond", async () => {
    const token = await createFreeDownload(db, REQUEST, now);
    const found = await findFreeDownload(db, token, now);
    if (!found) throw new Error("demande introuvable");
    for (let i = 0; i < 5; i++) await countDownload(db, found.id);
    expect((await findFreeDownload(db, token, now))?.downloadCount).toBe(5);
  });

  it("repère un mail déjà parti il y a moins de 10 minutes (anti-inondation)", async () => {
    const email = "inonde@exemple.fr";
    expect(await recentDownloadMailExists(db, email, REQUEST.productSlug, now)).toBe(false);
    const token = await createFreeDownload(db, { ...REQUEST, email }, now);
    const soon = new Date(now.getTime() + 5 * 60_000);
    // Demande enregistrée mais mail pas parti (panne Resend) : on doit pouvoir réessayer.
    expect(await recentDownloadMailExists(db, email, REQUEST.productSlug, soon)).toBe(false);
    await markDownloadMailSent(db, token);
    expect(await recentDownloadMailExists(db, email, REQUEST.productSlug, soon)).toBe(true);
    expect(await recentDownloadMailExists(db, email, "autre-ressource", soon)).toBe(false);
    const later = new Date(now.getTime() + 11 * 60_000);
    expect(await recentDownloadMailExists(db, email, REQUEST.productSlug, later)).toBe(false);
  });

  it("anonymise à 12 mois, garde 3 ans les personnes d'accord pour être recontactées", async () => {
    const old = new Date(now.getTime() - FREE_DOWNLOAD_RETENTION_MS - 1000);
    const plain = await createFreeDownload(db, { ...REQUEST, email: "vieux@exemple.fr" }, old);
    const agreed = await createFreeDownload(
      db,
      { ...REQUEST, email: "ok@exemple.fr", contactOk: true },
      old,
    );
    const fresh = await createFreeDownload(db, { ...REQUEST, email: "neuf@exemple.fr" }, now);

    expect(await anonymizeOldDownloads(db, now)).toBe(1);
    const byToken = async (token: string) =>
      (
        await db
          .select()
          .from(resourceDownloads)
          .where(eq(resourceDownloads.tokenHash, hashToken(token)))
      )[0];
    const anonymized = await byToken(plain);
    expect(anonymized).toMatchObject({ email: null, firstName: null, profile: "leader_hr" });
    expect(anonymized?.productSlug).toBe(REQUEST.productSlug); // statistiques conservées
    expect(anonymized?.anonymizedAt).toBeInstanceOf(Date);
    expect((await byToken(agreed))?.email).toBe("ok@exemple.fr");
    expect((await byToken(fresh))?.email).toBe("neuf@exemple.fr");
    // Relançable : rien de plus à faire au second passage.
    expect(await anonymizeOldDownloads(db, now)).toBe(0);

    const threeYears = new Date(old.getTime() + 3 * FREE_DOWNLOAD_RETENTION_MS + 2000);
    await anonymizeOldDownloads(db, threeYears);
    expect((await byToken(agreed))?.email).toBeNull();
  });
});
