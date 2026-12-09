/**
 * Formatage prix pour l'affichage (FR). Le montant vient TOUJOURS de Stripe en
 * centimes (`unit_amount`) — jamais de prix en dur (docs/05 §8). Phase 1 : EUR.
 */
export function formatPrice(unitAmount: number, currency: string): string {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(unitAmount / 100);
}

/** Prix d'une carte ou d'une fiche : « à partir de » dès qu'il y a plusieurs licences. */
export function fromPriceLabel(prices: Array<{ unitAmount: number; currency: string }>): string {
  const cheapest = prices.reduce<(typeof prices)[number] | null>(
    (min, p) => (!min || p.unitAmount < min.unitAmount ? p : min),
    null,
  );
  if (!cheapest) return "";
  const label = formatPrice(cheapest.unitAmount, cheapest.currency);
  return prices.length > 1 ? `à partir de ${label}` : label;
}
