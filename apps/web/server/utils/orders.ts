import { type Database, downloadGrants, eq, type NewOrder, type Order, orders } from "@encre/db";
import type Stripe from "stripe";
import { generateConfirmationToken } from "./newsletter";
import { sessionProof } from "./order-proof";

/**
 * Logique « dure » de la boutique — docs/03-api-contracts.md §1.
 * Volontairement SANS globals Nitro (createError/useRuntimeConfig) : ce module
 * est du pur métier + accès DB, donc testable hors runtime (cf. test
 * d'idempotence sous PGlite). Le handler webhook l'orchestre.
 */

/** Lien de téléchargement d'un fichier acheté (docs/05 §6) : 1 fois, 7 jours. */
export const DOWNLOAD_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Le jeton n'existe en clair qu'ici, le temps d'écrire le mail (seul le hash est stocké). */
export interface OrderDownload {
  token: string;
  expiresAt: Date;
}

/** Émetteur des emails de commande, injecté pour découpler l'envoi du 2xx. */
export interface OrderEmailer {
  /** Confirmation au client (best-effort) ; `download` = `null` hors achat de fichier. */
  sendCustomerConfirmation(order: Order, download: OrderDownload | null): Promise<void>;
  /** Notification à Eléonore (best-effort). */
  sendOwnerNotification(order: Order): Promise<void>;
}

/** Récupère l'id d'un champ Stripe qui peut être l'objet étendu ou son id. */
function refId(value: string | { id: string } | null | undefined): string | null {
  if (!value) return null;
  return typeof value === "string" ? value : value.id;
}

/** Mappe une session Checkout (line_items étendus) → ligne `orders` (snapshot). */
export function sessionToOrder(session: Stripe.Checkout.Session): NewOrder {
  const lineItems = session.line_items?.data ?? [];
  const items: NewOrder["items"] = lineItems.map((li) => ({
    stripeProductId: refId(li.price?.product as string | { id: string } | null) ?? undefined,
    name: li.description ?? "Article",
    quantity: li.quantity ?? 1,
    unitAmount: li.price?.unit_amount ?? 0,
    currency: li.price?.currency ?? session.currency ?? "eur",
  }));

  // L'adresse de livraison vit sous `collected_information` (API récente).
  const shippingDetails = session.collected_information?.shipping_details ?? null;
  const addr = shippingDetails?.address ?? null;
  const shipping = addr
    ? {
        name: shippingDetails?.name ?? undefined,
        line1: addr.line1 ?? undefined,
        line2: addr.line2 ?? undefined,
        postalCode: addr.postal_code ?? undefined,
        city: addr.city ?? undefined,
        country: addr.country ?? undefined,
      }
    : null;

  return {
    stripeSessionId: session.id,
    stripePaymentIntentId: refId(session.payment_intent),
    stripeCustomerId: refId(session.customer),
    email: session.customer_details?.email ?? session.customer_email ?? "",
    name: session.customer_details?.name ?? null,
    shipping,
    items,
    amountTotal: session.amount_total ?? 0,
    amountShipping: session.total_details?.amount_shipping ?? 0,
    currency: session.currency ?? "eur",
    // Franchise en base (ADR #4) : pas de TVA tant que VAT_ENABLED n'est pas câblé.
    vatApplied: false,
    amountVat: 0,
    status: "paid",
    ...sessionProof(session),
  };
}

type Tx = Pick<Database, "insert">;

/**
 * Droit de télécharger le fichier d'une commande de fichier (sinon `null`).
 * Partagé par le webhook et le renvoi d'un lien (docs/05 §6).
 */
export async function grantDownload(
  tx: Tx,
  order: Order,
  now = new Date(),
): Promise<OrderDownload | null> {
  const productId = order.items[0]?.stripeProductId;
  if (!order.licence || !productId) return null;
  const { token, tokenHash } = generateConfirmationToken();
  const expiresAt = new Date(now.getTime() + DOWNLOAD_TTL_MS);
  await tx
    .insert(downloadGrants)
    .values({ orderId: order.id, stripeProductId: productId, tokenHash, expiresAt });
  return { token, expiresAt };
}

/**
 * Enregistre la commande issue d'un `checkout.session.completed`, de façon
 * idempotente (docs/03 §1.5) : `ON CONFLICT (stripe_session_id) DO NOTHING`.
 * - Première fois : insère la commande ET son droit de téléchargement dans la
 *   même transaction, envoie les emails (best-effort), renvoie created=true.
 * - Rejeu Stripe : aucune insertion, aucun droit, aucun email, created=false.
 *
 * L'envoi d'email ne fait jamais échouer la persistance (découplage du 2xx).
 */
export async function recordCheckoutSession(
  db: Database,
  session: Stripe.Checkout.Session,
  emailer: OrderEmailer,
): Promise<{ created: boolean; order: Order | null }> {
  const saved = await db.transaction(async (tx) => {
    const [order] = await tx
      .insert(orders)
      .values(sessionToOrder(session))
      .onConflictDoNothing({ target: orders.stripeSessionId })
      .returning();
    return order ? { order, download: await grantDownload(tx, order) } : null;
  });
  if (!saved) return { created: false, order: null }; // rejeu : déjà traité

  await sendOrderMails(saved.order, saved.download, emailer);
  return { created: true, order: saved.order };
}

/**
 * Best-effort : un échec d'email ne crée pas de doublon ni de 5xx (docs/03 §1).
 * Envois indépendants : l'alerte d'Éléonore est sa seule trace de la vente,
 * elle part même si le mail de l'acheteur échoue (renvoi : docs/05 §6).
 */
async function sendOrderMails(
  order: Order,
  download: OrderDownload | null,
  emailer: OrderEmailer,
): Promise<void> {
  const sent = await Promise.allSettled([
    emailer.sendCustomerConfirmation(order, download),
    emailer.sendOwnerNotification(order),
  ]);
  for (const result of sent) {
    if (result.status === "rejected") {
      console.error(`[stripe/webhook] envoi email commande ${order.id} échoué :`, result.reason);
    }
  }
}

/**
 * La session est-elle réglée ? `no_payment_required` = total à 0 (code promo à
 * 100 %) : c'est une vente comme une autre. `unpaid` = paiement différé en
 * attente, enregistré plus tard par `checkout.session.async_payment_succeeded`.
 */
export function isSessionPaid(session: Stripe.Checkout.Session): boolean {
  return session.payment_status === "paid" || session.payment_status === "no_payment_required";
}

/**
 * Applique un remboursement Stripe (`charge.refunded`) — docs/03 §1.
 * Met `orders.status` à `refunded` (total) ou `partially_refunded` (partiel).
 * Rapproche la commande par `payment_intent`. No-op si commande inconnue.
 */
export async function applyRefund(db: Database, charge: Stripe.Charge): Promise<void> {
  const paymentIntentId = refId(charge.payment_intent);
  if (!paymentIntentId) return;

  const fullyRefunded = charge.amount_refunded >= charge.amount;
  const updated = await db
    .update(orders)
    .set({ status: fullyRefunded ? "refunded" : "partially_refunded" })
    .where(eq(orders.stripePaymentIntentId, paymentIntentId))
    .returning({ id: orders.id });

  // Aucune commande rapprochée : désync potentielle Stripe↔DB → on alerte
  // (best-effort, pas d'échec : un refund orphelin ne doit pas faire rejouer).
  if (updated.length === 0) {
    console.warn(
      `[stripe/webhook] charge.refunded sans commande correspondante (payment_intent ${paymentIntentId})`,
    );
  }
}
