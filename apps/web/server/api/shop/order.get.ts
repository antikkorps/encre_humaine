/**
 * État de la commande pour la page de confirmation —
 * `GET /api/shop/order?session_id=…` (docs/05-shop.md §6, docs/06 §confirmation).
 * `pending` tant que le webhook n'a pas enregistré la commande : la page
 * revérifie. L'identifiant de session, connu du seul acheteur, sert de clé.
 */
export default defineEventHandler(async (event) => {
  enforceRateLimit(event, "shop-order", { limit: 30, windowMs: 60_000 });
  const sessionId = String(getQuery(event).session_id ?? "");
  if (!isCheckoutSessionId(sessionId)) {
    throw createError({ statusCode: 404, statusMessage: "Commande introuvable" });
  }
  const grant = await findGrantBySession(serverDb(), sessionId);
  return grant
    ? { status: "ready" as const, ...(await describeGrant(grant)) }
    : { status: "pending" as const };
});
