// Achat d'un fichier depuis la fiche — docs/06-boutique.md §Achat, docs/05 §5.
// Seul le champ de la licence affichée part au serveur ; les trois cases
// obligatoires conditionnent le bouton ; le SIREN est contrôlé à la saisie.
import { describe, expect, it } from "vitest";
import {
  emptyPurchase,
  purchaseBody,
  requiredBoxesChecked,
  sirenError,
} from "../utils/lab-purchase";

const checked = { cgvAccepted: true, licenceAck: true, withdrawalWaiver: true };

describe("purchaseBody", () => {
  it("licence individuelle : l'utilisateur nommé, jamais le SIREN", () => {
    const state = {
      ...emptyPurchase("individuelle"),
      ...checked,
      licenseeName: "  Alex  ",
      siren: "732829320",
    };
    expect(purchaseBody(state, "price_1")).toEqual({
      priceId: "price_1",
      licenseeName: "Alex",
      cgvAccepted: true,
      licenceAck: true,
      withdrawalWaiver: true,
      contactOk: false,
    });
  });

  it("licence équipe : le SIREN, jamais l'utilisateur nommé", () => {
    const state = {
      ...emptyPurchase("equipe"),
      ...checked,
      licenseeName: "Alex",
      siren: "732 829 320",
      contactOk: true,
    };
    const body = purchaseBody(state, "price_2");
    expect(body).toMatchObject({ priceId: "price_2", siren: "732 829 320", contactOk: true });
    expect(body).not.toHaveProperty("licenseeName");
  });

  it("individuelle sans nom : aucun champ licenseeName (c'est l'acheteur)", () => {
    const state = { ...emptyPurchase("individuelle"), ...checked };
    expect(purchaseBody(state, "p")).not.toHaveProperty("licenseeName");
  });
});

describe("requiredBoxesChecked", () => {
  it("exige les trois cases obligatoires, pas la case recontact", () => {
    expect(requiredBoxesChecked({ ...emptyPurchase("equipe"), ...checked })).toBe(true);
    expect(
      requiredBoxesChecked({ ...emptyPurchase("equipe"), ...checked, licenceAck: false }),
    ).toBe(false);
  });
});

describe("sirenError", () => {
  it("équipe et entreprise : SIREN obligatoire et valide", () => {
    expect(sirenError({ ...emptyPurchase("equipe"), siren: "" })).toMatch(/SIREN/);
    expect(sirenError({ ...emptyPurchase("entreprise"), siren: "123456788" })).toMatch(/SIREN/);
    expect(sirenError({ ...emptyPurchase("equipe"), siren: "732 829 320" })).toBeNull();
  });

  it("individuelle : jamais d'erreur de SIREN", () => {
    expect(sirenError({ ...emptyPurchase("individuelle"), siren: "x" })).toBeNull();
  });
});
