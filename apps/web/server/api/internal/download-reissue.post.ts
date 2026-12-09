/**
 * Renvoi d'un lien — `POST /api/internal/download-reissue` `{ orderId }`
 * (docs/05-shop.md §6). Pas d'authentification publique sur ce site : seul un
 * appel lancé DANS le conteneur web est accepté (`make prod-download-reissue`),
 * et Caddy répond 404 sur `/api/internal/*`. Renvoie le même mail d'achat.
 */
export default defineEventHandler(async (event) => {
  if (!isLoopback(event.node.req.socket.remoteAddress)) {
    throw createError({ statusCode: 404, statusMessage: "Page introuvable" });
  }
  const body = await readBody<{ orderId?: unknown }>(event);
  const orderId = typeof body?.orderId === "string" ? body.orderId.trim() : "";
  const result = await reissueDownload(serverDb(), orderId);
  if (!result.ok) throw createError({ statusCode: 422, statusMessage: result.reason });

  await resendOrderEmailer().sendCustomerConfirmation(result.order, result.download);
  return {
    sentTo: result.order.email,
    expiresAt: result.download.expiresAt.toISOString(),
  };
});
