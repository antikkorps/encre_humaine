import {
  and,
  type Database,
  eq,
  gt,
  isNull,
  lt,
  type NewResourceDownload,
  type ResourceDownload,
  resourceDownloads,
  sql,
} from "@encre/db";
import { generateConfirmationToken, hashToken } from "./newsletter";

/**
 * Demandes de ressources gratuites du Laboratoire — docs/05-shop.md §13.
 * Sans globals Nitro (la base est injectée) → testable sous PGlite.
 */

/** Durée de validité du lien de téléchargement. */
export const FREE_DOWNLOAD_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 jours

/** Au-delà, e-mail et prénom sont effacés (la ligne reste pour les statistiques). */
export const FREE_DOWNLOAD_RETENTION_MS = 365 * 24 * 60 * 60 * 1000; // 12 mois

/** Les personnes d'accord pour être recontactées suivent la règle des contacts (3 ans). */
const CONTACT_OK_RETENTION_MS = 3 * FREE_DOWNLOAD_RETENTION_MS;

/** Délai minimal entre deux mails de la même ressource vers la même adresse. */
export const FREE_DOWNLOAD_MAIL_COOLDOWN_MS = 10 * 60 * 1000;

export type FreeDownloadRequest = Pick<
  NewResourceDownload,
  | "email"
  | "firstName"
  | "profile"
  | "productSlug"
  | "productName"
  | "newsletterOptIn"
  | "contactOk"
  | "sourcePage"
>;

/** Enregistre la demande ; renvoie le jeton en clair (jamais stocké). */
export async function createFreeDownload(
  db: Database,
  request: FreeDownloadRequest,
  now: Date = new Date(),
): Promise<string> {
  const { token, tokenHash } = generateConfirmationToken();
  await db.insert(resourceDownloads).values({
    ...request,
    tokenHash,
    expiresAt: new Date(now.getTime() + FREE_DOWNLOAD_TTL_MS),
    createdAt: now,
  });
  return token;
}

/** Demande retrouvée par son jeton ; `null` si inconnue ou expirée. */
export async function findFreeDownload(
  db: Database,
  token: string,
  now: Date = new Date(),
): Promise<ResourceDownload | null> {
  const [row] = await db
    .select()
    .from(resourceDownloads)
    .where(
      and(eq(resourceDownloads.tokenHash, hashToken(token)), gt(resourceDownloads.expiresAt, now)),
    )
    .limit(1);
  return row ?? null;
}

/** Un téléchargement de plus (simple compteur : pas de plafond pour du gratuit). */
export async function countDownload(db: Database, id: string): Promise<void> {
  await db
    .update(resourceDownloads)
    .set({ downloadCount: sql`${resourceDownloads.downloadCount} + 1` })
    .where(eq(resourceDownloads.id, id));
}

/** Note que le mail est bien parti (visible dans la liste de l'admin). */
export async function markDownloadMailSent(db: Database, token: string): Promise<void> {
  await db
    .update(resourceDownloads)
    .set({ emailSent: true })
    .where(eq(resourceDownloads.tokenHash, hashToken(token)));
}

/**
 * Un mail de cette ressource est-il PARTI vers cette adresse il y a moins de
 * 10 minutes ? Anti-abus : Turnstile et la limite par IP n'empêchent pas un
 * script réparti d'inonder une boîte mail tierce (même garde que les diagnostics).
 * Seuls les mails réellement envoyés comptent : après une panne d'envoi, la
 * personne doit pouvoir redemander tout de suite.
 */
export async function recentDownloadMailExists(
  db: Database,
  email: string,
  productSlug: string,
  now: Date = new Date(),
): Promise<boolean> {
  const since = new Date(now.getTime() - FREE_DOWNLOAD_MAIL_COOLDOWN_MS);
  const [row] = await db
    .select({ id: resourceDownloads.id })
    .from(resourceDownloads)
    .where(
      and(
        eq(resourceDownloads.email, email),
        eq(resourceDownloads.productSlug, productSlug),
        eq(resourceDownloads.emailSent, true),
        gt(resourceDownloads.createdAt, since),
      ),
    )
    .limit(1);
  return row !== undefined;
}

/**
 * Anonymisation RGPD (docs/05 §13.8) : e-mail et prénom effacés après 12 mois,
 * 3 ans si la personne a accepté d'être recontactée. Ressource, profil et date
 * restent pour les statistiques. Idempotent ; renvoie le nombre de lignes traitées.
 */
export async function anonymizeOldDownloads(db: Database, now: Date = new Date()): Promise<number> {
  const erase = { email: null, firstName: null, anonymizedAt: now };
  const olderThan = (ms: number) => lt(resourceDownloads.createdAt, new Date(now.getTime() - ms));
  const pending = isNull(resourceDownloads.anonymizedAt);
  const plain = await db
    .update(resourceDownloads)
    .set(erase)
    .where(
      and(pending, eq(resourceDownloads.contactOk, false), olderThan(FREE_DOWNLOAD_RETENTION_MS)),
    )
    .returning({ id: resourceDownloads.id });
  const agreed = await db
    .update(resourceDownloads)
    .set(erase)
    .where(and(pending, eq(resourceDownloads.contactOk, true), olderThan(CONTACT_OK_RETENTION_MS)))
    .returning({ id: resourceDownloads.id });
  return plain.length + agreed.length;
}

/** Forme d'un jeton de téléchargement (base64url) : évite de hacher n'importe quoi. */
export function isDownloadToken(token: string): boolean {
  return /^[\w-]{20,128}$/.test(token);
}
