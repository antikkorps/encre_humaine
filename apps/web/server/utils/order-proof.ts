import type { NewOrder } from "@encre/db";
import { isLicence } from "@encre/shared/validation";
import type Stripe from "stripe";

/**
 * Preuve d'une commande de fichier — docs/05-shop.md §6 (CGV art. 3 et 12).
 * Lue dans la session Stripe : métadonnées posées par `buildLabSessionParams`
 * (heures des cases, version des CGV, licence…), raison sociale saisie chez
 * Stripe, code promo. Une session sans licence (achat d'avant la vente de
 * fichiers) ne porte aucune preuve. Sans globals Nitro : testable sous PGlite.
 */
type OrderProof = Pick<
  NewOrder,
  | "licence"
  | "licenseeName"
  | "licenseeOrg"
  | "licenseeSiren"
  | "edition"
  | "cgvVersion"
  | "cgvAcceptedAt"
  | "licenceAckAt"
  | "withdrawalWaiverAt"
  | "contactOk"
  | "promotionCode"
>;

const text = (value: string | undefined | null) => value?.trim() || null;

function date(value: string | undefined): Date | null {
  const parsed = value ? new Date(value) : null;
  return parsed && !Number.isNaN(parsed.getTime()) ? parsed : null;
}

/** Code promo saisi (premier rabais) ; l'id seul ne dit rien à Éléonore. */
function promotionCode(session: Stripe.Checkout.Session): string | null {
  const promo = session.discounts?.[0]?.promotion_code;
  return promo && typeof promo !== "string" ? promo.code : null;
}

export function sessionProof(session: Stripe.Checkout.Session): OrderProof | null {
  const meta = session.metadata ?? {};
  if (!isLicence(meta.licence)) return null;
  return {
    licence: meta.licence,
    licenseeName: text(meta.licensee_name),
    licenseeOrg: text(session.customer_details?.business_name),
    licenseeSiren: text(meta.licensee_siren),
    edition: text(meta.edition),
    cgvVersion: text(meta.cgv_version),
    cgvAcceptedAt: date(meta.cgv_accepted_at),
    licenceAckAt: date(meta.licence_ack_at),
    withdrawalWaiverAt: date(meta.withdrawal_waiver_at),
    contactOk: meta.contact_ok === "true",
    promotionCode: promotionCode(session),
  };
}
