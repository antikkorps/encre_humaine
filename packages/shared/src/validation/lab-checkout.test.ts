import * as v from "valibot";
import { describe, expect, it } from "vitest";
import {
  isValidSiren,
  LabCheckoutSchema,
  LICENCE_ACK_TEXT,
  LICENCES,
  resolveLicensee,
} from "./lab-checkout.ts";

/** Achat d'un fichier du Laboratoire — docs/05-shop.md §5 et §9. */
const valid = {
  priceId: "price_123",
  cgvAccepted: true,
  licenceAck: true,
  withdrawalWaiver: true,
};

describe("isValidSiren", () => {
  it.each(["732829320", "732 829 320", "443061841"])("accepte %s", (siren) => {
    expect(isValidSiren(siren)).toBe(true);
  });

  it.each([
    ["clé de Luhn fausse", "732829321"],
    ["trop court", "73282932"],
    ["lettres", "73282932A"],
    ["que des zéros (passe Luhn, n'existe pas)", "000000000"],
    ["vide", ""],
  ])("refuse : %s", (_, siren) => {
    expect(isValidSiren(siren)).toBe(false);
  });
});

describe("LabCheckoutSchema", () => {
  it("accepte un achat complet ; recontact absent = non", () => {
    const r = v.safeParse(LabCheckoutSchema, valid);
    expect(r.success && r.output.contactOk).toBe(false);
  });

  it.each([
    ["CGV non acceptées", { cgvAccepted: false }],
    ["case licence non cochée", { licenceAck: false }],
    ["renonciation non cochée", { withdrawalWaiver: false }],
    ["sans prix", { priceId: "" }],
    ["nom d'utilisateur trop long", { licenseeName: "x".repeat(121) }],
  ])("refuse : %s", (_, patch) => {
    expect(v.safeParse(LabCheckoutSchema, { ...valid, ...patch }).success).toBe(false);
  });
});

describe("resolveLicensee", () => {
  it("individuelle : nom facultatif, SIREN ignoré", () => {
    expect(resolveLicensee("individuelle", { licenseeName: " Lou Martin ", siren: "1" })).toEqual({
      ok: true,
      licenseeName: "Lou Martin",
      siren: null,
    });
    expect(resolveLicensee("individuelle", { licenseeName: "  " })).toEqual({
      ok: true,
      licenseeName: null,
      siren: null,
    });
  });

  it.each(["equipe", "entreprise"] as const)("%s : SIREN valide exigé, normalisé", (licence) => {
    expect(resolveLicensee(licence, { siren: "732 829 320", licenseeName: "X" })).toEqual({
      ok: true,
      licenseeName: null,
      siren: "732829320",
    });
    expect(resolveLicensee(licence, {}).ok).toBe(false);
    expect(resolveLicensee(licence, { siren: "732829321" }).ok).toBe(false);
  });
});

describe("textes contractuels", () => {
  it("une phrase de licence par licence, qui nomme la licence", () => {
    for (const licence of LICENCES) {
      expect(LICENCE_ACK_TEXT[licence]).toMatch(/^J’ai bien compris que ma licence/);
    }
    expect(LICENCE_ACK_TEXT.equipe).toContain("au plus 10 personnes");
  });
});
