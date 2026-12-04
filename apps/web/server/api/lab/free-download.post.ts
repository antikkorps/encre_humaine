import { randomBytes } from "node:crypto";
import { readSingleton } from "@directus/sdk";
import { type FreeDownloadPayload, FreeDownloadSchema } from "@encre/shared";
import type { H3Event } from "h3";
import * as v from "valibot";

/**
 * Demande d'une ressource gratuite — `POST /api/lab/free-download`
 * (docs/05-shop.md §13.4). Flux : honeypot → validation → Turnstile →
 * rate-limit → la ressource est-elle bien gratuite et publiée ? → INSERT (sans
 * IP) → newsletter (double opt-in, lien placé dans le même mail) → mail.
 * Renvoie l'adresse de la page de téléchargement ; seule l'empreinte du jeton
 * est stockée. Le mail est un plus : la page fonctionne même s'il ne part pas.
 */
export default defineEventHandler(async (event) => {
  const raw = await readBody<Record<string, unknown>>(event);
  // Honeypot : faux succès (un bot n'apprend pas qu'il est repéré).
  if (typeof raw?.website === "string" && raw.website.trim() !== "") {
    return { downloadUrl: downloadPath(randomBytes(32).toString("base64url")) };
  }
  const payload = await guard(event, raw);
  const product = await loadFreeProduct(payload.slug);
  if (!product) throwApiError("not_found", "Cette ressource n'est plus disponible.");

  const db = serverDb();
  // Lu AVANT l'insertion : sinon la ligne qu'on écrit compterait comme « récente ».
  const alreadySent = await recentDownloadMailExists(db, payload.email, product.slug);
  const token = await createFreeDownload(db, {
    email: payload.email,
    firstName: payload.firstName ?? null,
    profile: payload.profile ?? null,
    productSlug: product.slug,
    productName: product.name,
    newsletterOptIn: payload.newsletter,
    contactOk: payload.contactOk,
    sourcePage: payload.sourcePage ?? null,
  });

  // Même adresse servie il y a moins de 10 min : pas de nouveau mail (une boîte
  // tierce ne doit pas pouvoir être inondée), mais la page reste accessible. La
  // demande d'inscription aux Tentacules voyage avec le mail : sans mail, pas de
  // jeton régénéré (il invaliderait le lien du mail précédent), et la page le dit.
  if (!alreadySent) await sendMailBestEffort(event, payload, product.name, token);
  return { downloadUrl: downloadPath(token) };
});

const downloadPath = (token: string) => `/laboratoire/telechargement/${token}`;

/** Validation, anti-robot, limite de débit. */
async function guard(event: H3Event, raw: unknown): Promise<FreeDownloadPayload> {
  const parsed = v.safeParse(FreeDownloadSchema, raw);
  if (!parsed.success) throwApiError("validation_error", "Formulaire invalide.");
  if (!(await verifyTurnstile(parsed.output.turnstileToken, getClientIp(event)))) {
    throwApiError("turnstile_failed", "Vérification anti-robot échouée.");
  }
  enforceRateLimit(event, "lab-free-download", { limit: 5, windowMs: 60_000 });
  return parsed.output;
}

/** Case Tentacules cochée → lien de confirmation à glisser dans le mail ; `null` sinon. */
async function newsletterConfirmUrl(
  event: H3Event,
  payload: FreeDownloadPayload,
): Promise<string | null> {
  if (!payload.newsletter) return null;
  try {
    const token = await prepareNewsletterOptIn({
      email: payload.email,
      firstName: payload.firstName,
      ip: getClientIp(event),
      userAgent: getHeader(event, "user-agent") ?? null,
    });
    return token ? newsletterConfirmationUrl(payload.email, token) : null;
  } catch (err) {
    console.error("[laboratoire] demande newsletter échouée :", err);
    return null;
  }
}

/** Le mail est un plus : la demande est enregistrée et la page déjà affichée. */
async function sendMailBestEffort(
  event: H3Event,
  payload: FreeDownloadPayload,
  productName: string,
  token: string,
): Promise<void> {
  try {
    const origin = useRuntimeConfig().public.baseUrl;
    const template = await directusServer().request(
      readSingleton("shop_page", { fields: ["free_mail_subject", "free_mail_body"] }),
    );
    const mail = renderFreeDownloadEmail({
      subjectTemplate: template?.free_mail_subject ?? null,
      bodyTemplate: template?.free_mail_body ?? null,
      firstName: payload.firstName ?? null,
      productName,
      downloadUrl: new URL(downloadPath(token), origin).toString(),
      confirmUrl: await newsletterConfirmUrl(event, payload),
      origin: new URL(origin).origin,
    });
    await sendFreeDownloadMail({ to: payload.email, ...mail });
    await markDownloadMailSent(serverDb(), token);
  } catch (err) {
    console.error("[laboratoire] envoi de la ressource échoué :", err);
  }
}
