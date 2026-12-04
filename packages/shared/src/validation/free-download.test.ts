import * as v from "valibot";
import { describe, expect, it } from "vitest";
import { DOWNLOAD_PROFILES, FreeDownloadSchema } from "./free-download.ts";

/** Demande d'une ressource gratuite du Laboratoire — docs/05-shop.md §13.2. */
const valid = {
  slug: "checklist-entretiens-annuels",
  email: "  rh@exemple.fr ",
  turnstileToken: "tok",
};

describe("FreeDownloadSchema", () => {
  it("n'exige que l'e-mail : prénom et profil facultatifs, cases décochées par défaut", () => {
    const r = v.safeParse(FreeDownloadSchema, valid);
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(r.output).toMatchObject({
      email: "rh@exemple.fr",
      newsletter: false,
      contactOk: false,
    });
    expect(r.output.firstName).toBeUndefined();
    expect(r.output.profile).toBeUndefined();
  });

  it("un prénom ou un profil laissé vide vaut « non renseigné »", () => {
    const r = v.safeParse(FreeDownloadSchema, { ...valid, firstName: "  ", profile: "" });
    expect(r.success && r.output.firstName).toBeUndefined();
    expect(r.success && r.output.profile).toBeUndefined();
  });

  it("accepte les trois profils fermés", () => {
    expect(DOWNLOAD_PROFILES).toEqual(["leader_hr", "manager", "transition"]);
    for (const profile of DOWNLOAD_PROFILES) {
      expect(v.safeParse(FreeDownloadSchema, { ...valid, profile }).success).toBe(true);
    }
  });

  it.each([
    ["e-mail invalide", { email: "pas-un-email" }],
    ["profil inconnu", { profile: "robot" }],
    ["slug fantaisiste", { slug: "../etc/passwd" }],
    ["sans Turnstile", { turnstileToken: "" }],
    ["case d'un type inattendu", { newsletter: "oui" }],
  ])("refuse : %s", (_, patch) => {
    expect(v.safeParse(FreeDownloadSchema, { ...valid, ...patch }).success).toBe(false);
  });

  // Sinon « Victime@x.fr » et « victime@x.fr » passent pour deux adresses et
  // contournent la garde anti-inondation (revue du 2026-12-04).
  it("met l'e-mail en minuscules", () => {
    const r = v.safeParse(FreeDownloadSchema, { ...valid, email: " RH@Exemple.FR " });
    expect(r.success && r.output.email).toBe("rh@exemple.fr");
  });
});
