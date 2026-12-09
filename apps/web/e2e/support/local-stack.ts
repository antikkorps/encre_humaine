import { randomBytes } from "node:crypto";
import { createDb, downloadGrants, eq, orders, sql } from "@encre/db";
import { hashToken } from "../../server/utils/newsletter";

/**
 * Données d'un achat créées directement en base locale, pour parcourir ce qui
 * suit le paiement sans Stripe (docs/05-shop.md §6). Uniquement avec la stack
 * locale (`E2E_LOCAL_STACK=1`) : la CI n'a ni Postgres ni Directus.
 */
export const LOCAL_STACK = process.env.E2E_LOCAL_STACK === "1";

/**
 * Env local (surcouche dev + socle), comme `nuxt.config` ; aucune valeur affichée.
 * `loadEnvFile` n'écrase pas une variable déjà définie : la surcouche passe donc
 * EN PREMIER, sinon le socle (adresses de prod) l'emporterait.
 */
export function loadLocalEnv(): void {
  for (const file of [".env.local", "../../infra/env/.env"]) process.loadEnvFile(file);
  assertLocal("DIRECTUS_PUBLIC_URL");
  assertLocal("APP_DATABASE_URL");
}

/** Garde-fou : ce parcours écrit en base, il ne doit jamais viser la prod. */
function assertLocal(name: string): void {
  const host = new URL(process.env[name] ?? "http://invalide").hostname;
  if (!["127.0.0.1", "localhost", "::1"].includes(host)) {
    throw new Error(`${name} ne vise pas la machine locale : parcours e2e annulé`);
  }
}

/** Un outil publié avec un fichier et un produit Stripe, pris dans le Directus local. */
export async function findSellableProduct(): Promise<{ stripeProductId: string; name: string }> {
  const url = new URL("/items/products", process.env.DIRECTUS_PUBLIC_URL);
  url.searchParams.set("filter[status][_eq]", "published");
  url.searchParams.set("filter[stripe_product_id][_nnull]", "true");
  url.searchParams.set("filter[download_file][_nnull]", "true");
  url.searchParams.set("fields", "name,stripe_product_id");
  url.searchParams.set("limit", "1");
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${process.env.DIRECTUS_READ_TOKEN}` },
  });
  const [product] =
    ((await response.json()) as { data?: Array<Record<string, string>> }).data ?? [];
  if (!product?.stripe_product_id)
    throw new Error("Aucun outil publié avec fichier dans le Directus local");
  return { stripeProductId: product.stripe_product_id, name: product.name ?? "" };
}

export interface SeededPurchase {
  token: string;
  sessionId: string;
  orderId: string;
}

const db = () => createDb(process.env.APP_DATABASE_URL ?? "");

/** Commande payée (licence équipe) et son droit ; le jeton n'existe qu'ici. */
export async function seedPurchase(product: { stripeProductId: string; name: string }) {
  const token = randomBytes(32).toString("base64url");
  const sessionId = `cs_test_e2e${randomBytes(12).toString("hex")}`;
  const [order] = await db()
    .insert(orders)
    .values({
      stripeSessionId: sessionId,
      email: "e2e@exemple.fr",
      items: [
        {
          stripeProductId: product.stripeProductId,
          name: product.name,
          quantity: 1,
          unitAmount: 3900,
          currency: "eur",
        },
      ],
      amountTotal: 3900,
      status: "paid",
      licence: "equipe",
    })
    .returning();
  if (!order) throw new Error("commande non créée");
  await db()
    .insert(downloadGrants)
    .values({
      orderId: order.id,
      stripeProductId: product.stripeProductId,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + 7 * 86_400_000),
    });
  return { token, sessionId, orderId: order.id } satisfies SeededPurchase;
}

/** Fait comme si le premier téléchargement datait de plus de 15 minutes. */
export async function endGrace(orderId: string): Promise<void> {
  await db()
    .update(downloadGrants)
    .set({ firstDownloadedAt: sql`now() - interval '16 minutes'` })
    .where(eq(downloadGrants.orderId, orderId));
}

export async function removePurchase(orderId: string): Promise<void> {
  await db().delete(orders).where(eq(orders.id, orderId));
}
