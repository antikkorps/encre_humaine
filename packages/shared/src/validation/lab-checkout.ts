import * as v from "valibot";

/**
 * Achat d'un fichier du Laboratoire — docs/05-shop.md §1, §5 et §9. Partagé
 * entre la fiche produit (contrôle à la saisie) et `POST /api/shop/checkout`
 * (contrôle qui fait foi). La licence n'est JAMAIS reçue du navigateur : le
 * serveur la déduit du prix Stripe choisi.
 */
export const LICENCES = ["individuelle", "equipe", "entreprise"] as const;
export type LabLicence = (typeof LICENCES)[number];

export const isLicence = (value: unknown): value is LabLicence =>
  typeof value === "string" && (LICENCES as readonly string[]).includes(value);

/**
 * Textes contractuels des cases (CGV v1.1, art. 3 ; case licence validée par
 * Éléonore le 2026-12-08). Dans le code et non dans l'admin : ils ne changent
 * qu'avec une nouvelle version des CGV, et le mail de confirmation les cite.
 */
export const CGV_ACCEPT_TEXT =
  "J’ai lu et j’accepte les CGV et la licence d’utilisation (article 7)";
export const WITHDRAWAL_TEXT =
  "Je demande l’accès immédiat au Support et je reconnais que je perds mon droit de rétractation dès le début du téléchargement";
export const PURCHASE_CONTACT_TEXT = "J’accepte qu’Éléonore me recontacte au sujet de cet achat";
export const LICENCE_ACK_TEXT: Record<LabLicence, string> = {
  individuelle:
    "J’ai bien compris que ma licence individuelle est réservée à une seule personne et ne peut être ni partagée, ni transmise.",
  equipe:
    "J’ai bien compris que ma licence équipe couvre au plus 10 personnes de ma structure, pour un usage interne.",
  entreprise:
    "J’ai bien compris que ma licence entreprise couvre les membres de ma structure, pour un usage interne, hors filiales.",
};

/** Nom court (fiche, mails) et libellé de facture (≤ 140 caractères, Stripe). */
export const LICENCE_NAME: Record<LabLicence, string> = {
  individuelle: "Licence individuelle",
  equipe: "Licence équipe",
  entreprise: "Licence entreprise",
};
export const LICENCE_INVOICE_LABEL: Record<LabLicence, string> = {
  individuelle: "Individuelle (1 utilisateur)",
  equipe: "Équipe (10 utilisateurs max.)",
  entreprise: "Entreprise (usage interne)",
};

/** Qui est couvert, en une ligne (CGV art. 7.2), sous chaque option de la fiche. */
export const LICENCE_COVERAGE: Record<LabLicence, string> = {
  individuelle: "1 personne, nommée à la commande",
  equipe: "jusqu’à 10 personnes d’une même structure",
  entreprise: "toute la structure, usage interne",
};

const digitsOnly = (siren: string) => siren.replace(/\s+/g, "");

/**
 * SIREN : 9 chiffres et clé de Luhn. « 000000000 » passe Luhn mais n'existe
 * pas : refusé, c'est la saisie de quelqu'un qui veut passer le champ.
 */
export function isValidSiren(input: string): boolean {
  const siren = digitsOnly(input);
  if (!/^\d{9}$/.test(siren) || /^0+$/.test(siren)) return false;
  let sum = 0;
  for (const [i, char] of [...siren].reverse().entries()) {
    const d = Number(char) * (i % 2 === 1 ? 2 : 1);
    sum += d > 9 ? d - 9 : d;
  }
  return sum % 10 === 0;
}

export const LabCheckoutSchema = v.object({
  priceId: v.pipe(v.string(), v.nonEmpty(), v.maxLength(100)),
  licenseeName: v.optional(v.pipe(v.string(), v.trim(), v.maxLength(120))),
  siren: v.optional(v.pipe(v.string(), v.maxLength(20))),
  cgvAccepted: v.literal(true),
  licenceAck: v.literal(true),
  withdrawalWaiver: v.literal(true),
  contactOk: v.optional(v.boolean(), false),
});
export type LabCheckoutPayload = v.InferOutput<typeof LabCheckoutSchema>;

export type LicenseeResult =
  | { ok: true; licenseeName: string | null; siren: string | null }
  | { ok: false; message: string };

/**
 * Qui est couvert, selon la licence (CGV art. 7.2) : nom facultatif pour une
 * licence individuelle (vide = l'acheteur), SIREN valide exigé sinon. Seul le
 * champ de la licence choisie est retenu.
 */
export function resolveLicensee(
  licence: LabLicence,
  input: { licenseeName?: string; siren?: string },
): LicenseeResult {
  if (licence === "individuelle") {
    const name = input.licenseeName?.trim() ?? "";
    return { ok: true, licenseeName: name || null, siren: null };
  }
  const siren = input.siren ?? "";
  if (!isValidSiren(siren)) {
    return { ok: false, message: "Indiquez le SIREN de votre structure (9 chiffres)." };
  }
  return { ok: true, licenseeName: null, siren: digitsOnly(siren) };
}
