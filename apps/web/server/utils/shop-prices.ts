import { isLicence, type LabLicence, LICENCES } from "@encre/shared/validation";
import type Stripe from "stripe";

/**
 * Prix Stripe d'un outil, un par licence — docs/05-shop.md §2. Chaque Price
 * porte la métadonnée `licence` ; un prix sans licence valide, ou deux prix
 * pour la même licence, est écarté : on n'affiche jamais un prix dont on ne
 * sait pas ce qu'il couvre.
 */
export interface LicencePrice {
  priceId: string;
  licence: LabLicence;
  unitAmount: number; // centimes
  currency: string;
}

/** Produit Stripe vendable : étendu, ni archivé ni supprimé. */
function sellableProductId(price: Stripe.Price): string | null {
  const product = price.product;
  if (typeof product === "string") return null; // produit non étendu
  if ("deleted" in product && product.deleted) return null;
  if ("active" in product && !product.active) return null;
  return product.id;
}

function toLicencePrice(price: Stripe.Price): LicencePrice | null {
  const licence = price.metadata?.licence;
  if (!price.active || price.unit_amount == null || !isLicence(licence)) return null;
  return {
    priceId: price.id,
    licence,
    unitAmount: price.unit_amount,
    currency: price.currency,
  };
}

/** Une licence vendue deux fois est ambiguë : on l'écarte et on le signale. */
function dropDuplicates(productId: string, prices: LicencePrice[]): LicencePrice[] {
  return LICENCES.flatMap((licence) => {
    const same = prices.filter((p) => p.licence === licence);
    if (same.length > 1) {
      console.error(`[laboratoire] ${productId} : plusieurs prix « ${licence} », écartés`);
      return [];
    }
    return same;
  });
}

/** Indexe les prix actifs par produit, triés individuelle → équipe → entreprise. */
export function buildPriceMap(prices: Stripe.Price[]): Map<string, LicencePrice[]> {
  const grouped = new Map<string, LicencePrice[]>();
  for (const price of prices) {
    const productId = sellableProductId(price);
    const licencePrice = toLicencePrice(price);
    if (!productId || !licencePrice) continue;
    grouped.set(productId, [...(grouped.get(productId) ?? []), licencePrice]);
  }
  return new Map([...grouped].map(([id, list]) => [id, dropDuplicates(id, list)]));
}

/** Le moins cher, pour la carte du catalogue (« à partir de »). */
export const cheapest = (prices: LicencePrice[]): LicencePrice | null =>
  prices.reduce<LicencePrice | null>(
    (min, p) => (min === null || p.unitAmount < min.unitAmount ? p : min),
    null,
  );
