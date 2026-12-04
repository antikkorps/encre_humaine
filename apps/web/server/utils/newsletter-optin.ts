import { eq, newsletterSubscribers } from "@encre/db";

interface OptInRequest {
  email: string;
  firstName?: string | null;
  ip: string | null;
  userAgent: string | null;
}

/**
 * Prépare une inscription à la newsletter (double opt-in maison, docs/03 §3.1) :
 * UPSERT `pending` (jeton hashé + expiration) → contact Resend en UNSUBSCRIBED.
 * Renvoie le jeton de confirmation en clair, ou `null` si la personne est déjà
 * abonnée (rien à confirmer). N'envoie AUCUN mail : l'appelant choisit dans
 * quel message placer le lien (mail dédié, ou mail d'une ressource gratuite).
 */
export async function prepareNewsletterOptIn(opts: OptInRequest): Promise<string | null> {
  const db = serverDb();
  const [existing] = await db
    .select()
    .from(newsletterSubscribers)
    .where(eq(newsletterSubscribers.email, opts.email))
    .limit(1);
  if (existing?.status === "confirmed") return null;

  const { token, tokenHash } = generateConfirmationToken();
  const firstName = opts.firstName ?? null;
  const pending = {
    status: "pending" as const,
    firstName,
    tokenHash,
    expiresAt: new Date(Date.now() + CONFIRMATION_TTL_MS),
    consentIp: opts.ip, // preuve de consentement (légitime ici, docs/01 §7)
    consentUserAgent: opts.userAgent,
  };
  if (!existing) {
    await db.insert(newsletterSubscribers).values({ email: opts.email, ...pending });
  } else {
    // pending (renvoi du mail) ou unsubscribed (ré-opt-in) → régénère + repousse.
    await db
      .update(newsletterSubscribers)
      .set({ ...pending, requestedAt: new Date() })
      .where(eq(newsletterSubscribers.id, existing.id));
  }
  await syncPendingContact(opts.email, firstName);
  return token;
}

/**
 * Demande d'inscription avec son mail de confirmation dédié. Partagé par
 * `/api/newsletter/subscribe` et le déblocage des diagnostics : une case cochée
 * ne vaut jamais inscription directe. Un abonné déjà confirmé ne reçoit rien
 * (idempotent). Lève si l'email de confirmation ne part pas.
 */
export async function requestNewsletterOptIn(opts: OptInRequest): Promise<void> {
  const token = await prepareNewsletterOptIn(opts);
  if (!token) return;
  await sendNewsletterConfirmation({ email: opts.email, firstName: opts.firstName, token });
}

/** Contact Resend en UNSUBSCRIBED : un pending ne reçoit aucun broadcast (best-effort). */
async function syncPendingContact(email: string, firstName: string | null): Promise<void> {
  try {
    const contactId = await upsertNewsletterContact({
      email,
      firstName: firstName ?? undefined,
      unsubscribed: true,
    });
    if (contactId) {
      await serverDb()
        .update(newsletterSubscribers)
        .set({ resendContactId: contactId })
        .where(eq(newsletterSubscribers.email, email));
    }
  } catch (err) {
    console.error(`[newsletter] sync contact Resend ${email} échouée :`, err);
  }
}
