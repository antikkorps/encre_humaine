// @vitest-environment node
//
// Signature des mails envoyés aux visiteurs (demande d'Éléonore, 2026-12-04) :
// « Eléonore - L'Encre Humaine » partout, y compris sur la confirmation de la
// lettre, qui ne portait que le nom de la marque (mail d'achat : paid-mail.spec).
import { describe, expect, it } from "vitest";
import { renderFreeDownloadEmail } from "../server/utils/free-download-email";
import {
  EMAIL_SIGNATURE,
  newsletterConfirmationText,
} from "../server/utils/transactional-email-text";

const lastLine = (text: string) => text.trimEnd().split("\n").at(-1);

describe("signature des mails", () => {
  it("s'écrit comme Éléonore l'a demandé", () => {
    expect(EMAIL_SIGNATURE).toBe("Eléonore - L'Encre Humaine");
  });

  it("clôt la confirmation de la lettre", () => {
    const text = newsletterConfirmationText({ firstName: "Camille", link: "https://x.test/c" });
    expect(text).toContain("Bonjour Camille,");
    expect(text).toContain("https://x.test/c");
    expect(lastLine(text)).toBe(EMAIL_SIGNATURE);
    expect(newsletterConfirmationText({ firstName: null, link: "l" })).toContain("Bonjour,");
  });

  it("clôt le mail d'une ressource gratuite, en texte comme en HTML", () => {
    const mail = renderFreeDownloadEmail({
      subjectTemplate: null,
      bodyTemplate: null,
      firstName: null,
      productName: "Doc",
      downloadUrl: "https://x.test/d",
      confirmUrl: null,
      origin: "https://x.test",
    });
    expect(lastLine(mail.text)).toBe(EMAIL_SIGNATURE);
    expect(mail.html).toContain(EMAIL_SIGNATURE);
  });
});
