import { isValidSiren, type LabLicence } from "@encre/shared/validation";

/**
 * État du formulaire d'achat de la fiche — docs/06-boutique.md §Achat, docs/05
 * §5. Pur (testé hors navigateur). Le serveur refait tous les contrôles : ici,
 * on évite seulement un aller-retour pour une erreur évidente.
 */
export interface PurchaseState {
  licence: LabLicence;
  licenseeName: string;
  siren: string;
  cgvAccepted: boolean;
  licenceAck: boolean;
  withdrawalWaiver: boolean;
  contactOk: boolean;
}

export const emptyPurchase = (licence: LabLicence): PurchaseState => ({
  licence,
  licenseeName: "",
  siren: "",
  cgvAccepted: false,
  licenceAck: false,
  withdrawalWaiver: false,
  contactOk: false,
});

export const needsSiren = (licence: LabLicence) => licence !== "individuelle";

export const requiredBoxesChecked = (s: PurchaseState) =>
  s.cgvAccepted && s.licenceAck && s.withdrawalWaiver;

/** Message du champ SIREN, ou `null` (licence individuelle : pas de SIREN). */
export function sirenError(s: PurchaseState): string | null {
  if (!needsSiren(s.licence) || isValidSiren(s.siren)) return null;
  return "Indiquez le SIREN de votre structure (9 chiffres).";
}

/** Corps de `POST /api/shop/checkout` : seul le champ de la licence affichée part. */
export function purchaseBody(s: PurchaseState, priceId: string) {
  const name = s.licenseeName.trim();
  return {
    priceId,
    ...(needsSiren(s.licence) ? { siren: s.siren } : name ? { licenseeName: name } : {}),
    cgvAccepted: s.cgvAccepted,
    licenceAck: s.licenceAck,
    withdrawalWaiver: s.withdrawalWaiver,
    contactOk: s.contactOk,
  };
}
