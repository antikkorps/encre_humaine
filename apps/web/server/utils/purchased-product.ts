import { readItems } from "@directus/sdk";
import { fetchProductFile } from "./lab-file-stream";
import { LAB_PRODUCT_FIELDS, mapProductFile } from "./lab-product";
import type { DeliveryDeps, PurchasedFile } from "./paid-delivery";
import type { CatalogProductInput } from "./shop";

/**
 * Fichier d'un outil ACHETÉ, retrouvé par son produit Stripe — docs/05-shop.md
 * §6. Volontairement sans condition de vente (`shop_enabled`, prix actif, accès
 * payant) : une vente fermée ou un prix retiré ne prive pas l'acheteur. Seule
 * limite : le compte serveur de Directus ne lit que les outils publiés.
 */
export async function loadPurchasedFile(stripeProductId: string): Promise<PurchasedFile | null> {
  const [product] = (await directusServer().request(
    readItems("products", {
      filter: { status: { _eq: "published" }, stripe_product_id: { _eq: stripeProductId } },
      limit: 1,
      fields: ["slug", "name", ...LAB_PRODUCT_FIELDS],
    }),
  )) as unknown as CatalogProductInput[];
  const file = mapProductFile(product?.download_file);
  if (!product || !file) return null;
  return { slug: product.slug, name: product.name ?? product.slug, file };
}

/** Directus et le flux réels, pour `startPaidDelivery`. */
export const purchasedFileDeps: DeliveryDeps = {
  loadFile: loadPurchasedFile,
  fetchFile: fetchProductFile,
};
