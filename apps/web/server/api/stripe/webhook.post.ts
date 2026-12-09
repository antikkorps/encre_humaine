import type Stripe from "stripe";

/**
 * Webhook Stripe — `POST /api/stripe/webhook` (docs/03-api-contracts.md §1).
 *
 * Contraintes critiques :
 *  - body BRUT pour la vérification de signature (pas de body-parser) ;
 *  - signature invalide → 400, aucun traitement ;
 *  - idempotence : `ON CONFLICT DO NOTHING` (cf. `recordCheckoutSession`) ;
 *  - 2xx uniquement après persistance réussie ; erreur transitoire → 5xx
 *    (createError relancée → Stripe réessaie).
 */
export default defineEventHandler(async (event) => {
  const { stripeWebhookSecret } = useRuntimeConfig();
  const signature = getHeader(event, "stripe-signature");
  const rawBody = await readRawBody(event, false); // Buffer : signature exacte

  if (!signature || !rawBody) {
    throwApiError("invalid_signature", "Signature Stripe manquante.");
  }

  let stripeEvent: Stripe.Event;
  try {
    stripeEvent = stripe().webhooks.constructEvent(rawBody, signature, stripeWebhookSecret);
  } catch {
    throwApiError("invalid_signature", "Signature Stripe invalide.");
  }

  const db = serverDb();

  switch (stripeEvent.type) {
    // `async_payment_succeeded` : paiement différé enfin réglé (même traitement,
    // idempotent si la session avait déjà été enregistrée).
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const session = stripeEvent.data.object;
      if (!isSessionPaid(session)) return { received: true }; // en attente : rien à faire

      // Le payload webhook ne contient pas les line_items : on récupère la
      // session complète (snapshot fidèle de la commande) avant persistance.
      // Seul `line_items` doit être étendu : `customer_details` et
      // `collected_information.shipping_details` sont inclus par défaut et ne
      // sont PAS expandables (l'API récente rejette `expand: shipping_details`).
      // Le code promo, lui, n'arrive qu'en id sans expansion : Éléonore a
      // besoin du code saisi (docs/05 §7). À confirmer en mode test.
      const full = await stripe().checkout.sessions.retrieve(session.id, {
        expand: ["line_items", "discounts.promotion_code"],
      });
      await recordCheckoutSession(db, full, resendOrderEmailer());
      return { received: true };
    }

    case "charge.refunded": {
      await applyRefund(db, stripeEvent.data.object);
      return { received: true };
    }

    default:
      // Événement non géré : accusé de réception (docs/03 §1). On le trace pour
      // repérer un signal Stripe inattendu (ex. litige) sans le faire rejouer.
      console.warn(`[stripe/webhook] événement non géré : ${stripeEvent.type}`);
      return { received: true };
  }
});
