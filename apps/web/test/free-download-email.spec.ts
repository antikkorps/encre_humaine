// @vitest-environment node
//
// Mail d'une ressource gratuite — docs/05-shop.md §13.6. Texte écrit par
// Éléonore dans l'admin, repères {prénom} et {document}, un seul mail pour le
// téléchargement et la confirmation des Tentacules.
import { describe, expect, it } from "vitest";
import { renderFreeDownloadEmail } from "../server/utils/free-download-email";
import { fillMailTemplate } from "../server/utils/mail-markup";

const BASE = {
  subjectTemplate: "{prénom}, voici « {document} »",
  bodyTemplate:
    "Bonjour {prénom},\n\nVoici **{document}**.\n\nEnvie d'en parler ? [Prenons rendez-vous](/contact).",
  firstName: "Camille",
  productName: "La GEPP en une page",
  downloadUrl: "https://encrehumaine.fr/laboratoire/telechargement/tok",
  confirmUrl: null,
  origin: "https://encrehumaine.fr",
};

describe("fillMailTemplate", () => {
  it("place le prénom et le document", () => {
    expect(
      fillMailTemplate("Bonjour {prénom}, voici {document}.", "Camille", { document: "Doc" }),
    ).toBe("Bonjour Camille, voici Doc.");
  });

  it("sans prénom, « Bonjour {prénom}, » devient « Bonjour, »", () => {
    expect(fillMailTemplate("Bonjour {prénom},", null, { document: "Doc" })).toBe("Bonjour,");
    expect(fillMailTemplate("Bonjour {prénom} !", "  ", { document: "Doc" })).toBe("Bonjour !");
    // Repère en tête de phrase : pas de virgule orpheline.
    expect(fillMailTemplate("{prénom}, voici {document}", null, { document: "Doc" })).toBe(
      "Voici Doc",
    );
  });

  it("tolère les variantes de saisie du repère", () => {
    expect(
      fillMailTemplate("Bonjour {Prénom} / {prenom} / { prénom }", "Al", { document: "D" }),
    ).toBe("Bonjour Al / Al / Al");
  });
});

describe("renderFreeDownloadEmail", () => {
  it("rend objet, texte et HTML avec le bouton de téléchargement", () => {
    const mail = renderFreeDownloadEmail(BASE);
    expect(mail.subject).toBe("Camille, voici « La GEPP en une page »");
    expect(mail.text).toContain("Bonjour Camille,");
    expect(mail.text).toContain(BASE.downloadUrl);
    expect(mail.html).toContain(`href="${BASE.downloadUrl}"`);
    expect(mail.html).toContain("<strong>La GEPP en une page</strong>");
  });

  it("rend les liens de l'admin en absolu, dans le HTML comme dans le texte", () => {
    const mail = renderFreeDownloadEmail(BASE);
    expect(mail.html).toContain('<a href="https://encrehumaine.fr/contact"');
    expect(mail.text).toContain("Prenons rendez-vous (https://encrehumaine.fr/contact)");
  });

  it("n'ajoute le bouton des Tentacules que si une confirmation est attendue", () => {
    expect(renderFreeDownloadEmail(BASE).html).not.toContain("Confirmer mon inscription");
    const confirmUrl = "https://encrehumaine.fr/newsletter/confirmation?token=t&email=e";
    const mail = renderFreeDownloadEmail({ ...BASE, confirmUrl });
    expect(mail.html).toContain("Confirmer mon inscription");
    expect(mail.html).toContain("token=t&amp;email=e");
    expect(mail.text).toContain(confirmUrl);
  });

  it("échappe ce qui vient du formulaire et de l'admin", () => {
    const mail = renderFreeDownloadEmail({
      ...BASE,
      firstName: "<script>alert(1)</script>",
      bodyTemplate: "Bonjour {prénom}, <img src=x onerror=1>",
    });
    expect(mail.html).not.toContain("<script>");
    expect(mail.html).not.toContain("<img");
  });

  it("retombe sur un texte par défaut quand l'admin est vide", () => {
    const mail = renderFreeDownloadEmail({ ...BASE, subjectTemplate: "", bodyTemplate: "  " });
    expect(mail.subject).toBe("Votre ressource : La GEPP en une page");
    expect(mail.text).toContain("Bonjour Camille,");
    const anonymous = renderFreeDownloadEmail({
      ...BASE,
      subjectTemplate: null,
      bodyTemplate: null,
      firstName: null,
    });
    expect(anonymous.text.startsWith("Bonjour,")).toBe(true);
  });

  // Le prénom vient d'un inconnu et part dans un mail signé du site : il ne doit
  // pouvoir y glisser ni lien ni mise en forme (revue du 2026-12-04).
  it("un prénom ne peut pas injecter de lien ni de gras dans le mail", () => {
    const mail = renderFreeDownloadEmail({
      ...BASE,
      firstName: "[Cliquez ici](https://evil.example) **Urgent**",
    });
    expect(mail.html).not.toContain('evil.example"');
    expect(mail.html).not.toContain('href="https://evil.example');
    expect(mail.html).not.toContain("<strong>Urgent</strong>");
    expect(mail.text).not.toContain("(https://evil.example)");
  });

  it("un prénom contenant « $& » est repris tel quel, sans réinterprétation", () => {
    expect(fillMailTemplate("Bonjour {prénom},", "Ma$&", { document: "Doc" })).toBe(
      "Bonjour Ma$&,",
    );
    expect(fillMailTemplate("Voici {document}", null, { document: "Doc $1" })).toBe("Voici Doc $1");
  });
});
