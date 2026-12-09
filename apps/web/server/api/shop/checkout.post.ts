import { type LabCheckoutPayload, LabCheckoutSchema, resolveLicensee } from "@encre/shared";
import * as v from "valibot";
import { buildLabSessionParams, findPurchase } from "../../utils/lab-checkout-session";

/**
 * Achat d'un fichier — `POST /api/shop/checkout` (docs/05-shop.md §5). Un outil,
 * une licence, trois cases obligatoires. La licence est déduite du prix choisi,
 * revalidé contre le catalogue en vente ; jamais de montant venu du navigateur.
 * Renvoie l'URL de la page de paiement Stripe.
 */
export default defineEventHandler(async (event) => {
  // Rate-limit endpoint public (docs/06 §2). Pas de Turnstile (intention d'achat).
  enforceRateLimit(event, "checkout", { limit: 10, windowMs: 60_000 });
  const payload = parsePayload(await readBody(event));
  // Heure serveur des cases, prise avant tout appel réseau.
  const acceptedAt = new Date();

  const [catalog, cgvVersion] = await Promise.all([loadCatalog(), readCgvVersion()]);
  const purchase = findPurchase(catalog, payload.priceId);
  if (!purchase || !cgvVersion) {
    throwApiError("validation_error", "Cet outil n'est plus disponible à l'achat.");
  }
  const licensee = resolveLicensee(purchase.price.licence, payload);
  if (!licensee.ok) throwApiError("validation_error", licensee.message);

  const config = useRuntimeConfig();
  const session = await stripe().checkout.sessions.create(
    buildLabSessionParams({
      ...purchase,
      licensee,
      contactOk: payload.contactOk,
      acceptedAt,
      cgvVersion,
      baseUrl: config.public.baseUrl,
      vatEnabled: config.public.vatEnabled,
    }),
  );
  if (!session.url) {
    throwApiError("internal_error", "Création de la session de paiement impossible.");
  }
  return { url: session.url };
});

/** Les trois cases obligatoires sont vérifiées ici, quoi qu'affiche la fiche. */
function parsePayload(raw: unknown): LabCheckoutPayload {
  const parsed = v.safeParse(LabCheckoutSchema, raw);
  if (!parsed.success) {
    throwApiError("validation_error", "Cochez les trois cases obligatoires pour continuer.");
  }
  return parsed.output;
}
