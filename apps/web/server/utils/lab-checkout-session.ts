import { LICENCE_INVOICE_LABEL } from "@encre/shared/validation";
import type Stripe from "stripe";
import type { ShopProduct } from "./shop";
import type { LicencePrice } from "./shop-prices";

/**
 * Session Stripe d'un achat de fichier — docs/05-shop.md §5. Pure : l'endpoint
 * fournit l'outil, la licence (déduite du prix, jamais du navigateur) et les
 * preuves ; ici on ne fait que traduire en paramètres Stripe.
 */
export interface Purchase {
  product: ShopProduct;
  price: LicencePrice;
}

/** L'outil payant en vente qui porte ce prix, ou `null`. */
export function findPurchase(catalog: ShopProduct[], priceId: string): Purchase | null {
  for (const product of catalog) {
    if (product.access !== "paid") continue;
    const price = product.prices.find((p) => p.priceId === priceId);
    if (price) return { product, price };
  }
  return null;
}

export interface LabSessionInput extends Purchase {
  licensee: { licenseeName: string | null; siren: string | null };
  contactOk: boolean;
  /** Heure serveur des cases (on ne se fie pas à l'horloge du navigateur). */
  acceptedAt: Date;
  cgvVersion: string;
  baseUrl: string;
  vatEnabled: boolean;
}

const NO_VAT = "TVA non applicable, art. 293 B du CGI";
const formatSiren = (siren: string) => siren.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3");

/**
 * Lignes ajoutées à la facture : la licence porte sur une édition, et le SIREN
 * ou l'utilisateur nommé doivent figurer sur la facture (décision du 2026-12-08).
 */
function invoiceFields({ product, price, licensee }: LabSessionInput) {
  return [
    { name: "Licence", value: LICENCE_INVOICE_LABEL[price.licence] },
    { name: "Édition", value: product.edition ?? "" },
    ...(licensee.siren ? [{ name: "SIREN", value: formatSiren(licensee.siren) }] : []),
    ...(licensee.licenseeName ? [{ name: "Utilisateur", value: licensee.licenseeName }] : []),
  ].filter((field) => field.value !== "");
}

/** Métadonnées relues par le webhook ; Stripe refuse les valeurs vides. */
function sessionMetadata(input: LabSessionInput): Record<string, string> {
  const at = input.acceptedAt.toISOString();
  const entries = {
    product_slug: input.product.slug,
    licence: input.price.licence,
    edition: input.product.edition ?? "",
    licensee_name: input.licensee.licenseeName ?? "",
    licensee_siren: input.licensee.siren ?? "",
    cgv_version: input.cgvVersion,
    cgv_accepted_at: at,
    licence_ack_at: at,
    withdrawal_waiver_at: at,
    contact_ok: String(input.contactOk),
  };
  return Object.fromEntries(Object.entries(entries).filter(([, value]) => value !== ""));
}

export function buildLabSessionParams(input: LabSessionInput): Stripe.Checkout.SessionCreateParams {
  const { product, price, baseUrl, vatEnabled } = input;
  return {
    mode: "payment",
    line_items: [{ price: price.priceId, quantity: 1 }],
    locale: "fr",
    customer_creation: "if_required",
    allow_promotion_codes: true,
    billing_address_collection: "required",
    tax_id_collection: { enabled: true },
    // Raison sociale pour les licences d'organisation seulement. Bloc omis pour
    // l'individuelle : Stripe refuse `optional` à côté de `enabled: false`.
    ...(price.licence === "individuelle"
      ? {}
      : { name_collection: { business: { enabled: true, optional: false } } }),
    automatic_tax: { enabled: vatEnabled },
    invoice_creation: {
      enabled: true,
      invoice_data: {
        ...(vatEnabled ? {} : { footer: NO_VAT }),
        custom_fields: invoiceFields(input),
        metadata: { product_slug: product.slug, licence: price.licence },
      },
    },
    ...(vatEnabled ? {} : { custom_text: { submit: { message: NO_VAT } } }),
    metadata: sessionMetadata(input),
    success_url: `${baseUrl}/laboratoire/confirmation?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${baseUrl}/laboratoire/${product.slug}`,
  };
}
