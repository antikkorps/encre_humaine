// @vitest-environment node
//
// Session Stripe d'un achat de fichier — docs/05-shop.md §5. Construite par une
// fonction pure : licence déduite du prix, SIREN ou utilisateur sur la facture,
// preuves des cases dans les métadonnées.
import { describe, expect, it } from "vitest";
import { buildLabSessionParams, findPurchase } from "../server/utils/lab-checkout-session";
import type { ShopProduct } from "../server/utils/shop";

const IND = {
  priceId: "p_ind",
  licence: "individuelle" as const,
  unitAmount: 3900,
  currency: "eur",
};
const EQ = { priceId: "p_eq", licence: "equipe" as const, unitAmount: 8900, currency: "eur" };
const PRODUCT = {
  slug: "kit-reunion",
  name: "Le kit de la réunion d'équipe",
  edition: "Décembre 2026",
  access: "paid",
  prices: [IND, EQ],
} as unknown as ShopProduct;
const AT = new Date("2026-12-08T13:32:00.000Z");

function params(over: Partial<Parameters<typeof buildLabSessionParams>[0]> = {}) {
  return buildLabSessionParams({
    product: PRODUCT,
    price: EQ,
    licensee: { licenseeName: null, siren: "732829320" },
    contactOk: true,
    acceptedAt: AT,
    cgvVersion: "1.1",
    baseUrl: "https://encrehumaine.fr",
    vatEnabled: false,
    ...over,
  });
}

describe("findPurchase", () => {
  it("retrouve l'outil et la licence d'un prix en vente", () => {
    expect(findPurchase([PRODUCT], "p_eq")).toEqual({ product: PRODUCT, price: EQ });
  });

  it("refuse un prix inconnu ou celui d'un outil gratuit", () => {
    expect(findPurchase([PRODUCT], "p_autre")).toBeNull();
    const free = { ...PRODUCT, access: "free", prices: [IND] } as unknown as ShopProduct;
    expect(findPurchase([free], "p_ind")).toBeNull();
  });
});

describe("buildLabSessionParams", () => {
  it("un seul fichier, sans livraison, codes promo, facture avec 293 B", () => {
    const p = params();
    expect(p.line_items).toEqual([{ price: "p_eq", quantity: 1 }]);
    expect(p.mode).toBe("payment");
    expect(p.allow_promotion_codes).toBe(true);
    expect(p.billing_address_collection).toBe("required");
    expect(p).not.toHaveProperty("shipping_address_collection");
    expect(p.invoice_creation?.invoice_data?.footer).toBe("TVA non applicable, art. 293 B du CGI");
    expect(p.success_url).toBe(
      "https://encrehumaine.fr/laboratoire/confirmation?session_id={CHECKOUT_SESSION_ID}",
    );
    expect(p.cancel_url).toBe("https://encrehumaine.fr/laboratoire/kit-reunion");
  });

  it("équipe : raison sociale demandée par Stripe, licence/édition/SIREN sur la facture", () => {
    const p = params();
    expect(p.name_collection?.business).toEqual({ enabled: true, optional: false });
    expect(p.invoice_creation?.invoice_data?.custom_fields).toEqual([
      { name: "Licence", value: "Équipe (10 utilisateurs max.)" },
      { name: "Édition", value: "Décembre 2026" },
      { name: "SIREN", value: "732 829 320" },
    ]);
  });

  it("individuelle : pas de raison sociale ; utilisateur sur la facture s'il est nommé", () => {
    const named = params({ price: IND, licensee: { licenseeName: "Lou Martin", siren: null } });
    // Stripe refuse `optional` quand `enabled` vaut false (erreur vue en prod
    // le 2026-12-09) : pour l'individuelle, on n'envoie pas le bloc du tout.
    expect(named.name_collection).toBeUndefined();
    expect(named.invoice_creation?.invoice_data?.custom_fields).toContainEqual({
      name: "Utilisateur",
      value: "Lou Martin",
    });
    const buyer = params({ price: IND, licensee: { licenseeName: null, siren: null } });
    expect(buyer.invoice_creation?.invoice_data?.custom_fields).toHaveLength(2);
  });

  it("métadonnées : preuve des cases, version des CGV, licence, jamais de champ vide", () => {
    expect(params().metadata).toEqual({
      product_slug: "kit-reunion",
      licence: "equipe",
      edition: "Décembre 2026",
      licensee_siren: "732829320",
      cgv_version: "1.1",
      cgv_accepted_at: "2026-12-08T13:32:00.000Z",
      licence_ack_at: "2026-12-08T13:32:00.000Z",
      withdrawal_waiver_at: "2026-12-08T13:32:00.000Z",
      contact_ok: "true",
    });
  });

  it("TVA activée : calcul automatique, plus de mention 293 B", () => {
    const p = params({ vatEnabled: true });
    expect(p.automatic_tax).toEqual({ enabled: true });
    expect(p.invoice_creation?.invoice_data?.footer).toBeUndefined();
    expect(p.custom_text).toBeUndefined();
  });
});
