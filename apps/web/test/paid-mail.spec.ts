// @vitest-environment node
//
// Mails d'un achat de fichier — docs/05-shop.md §7 (aperçu validé par Éléonore
// le 2026-12-08). Support durable (CGV art. 3) : les mentions obligatoires sont
// toujours ajoutées par le code, quel que soit le texte saisi dans l'admin.
import type { Order } from "@encre/db";
import {
  CGV_ACCEPT_TEXT,
  LICENCE_ACK_TEXT,
  PURCHASE_CONTACT_TEXT,
  WITHDRAWAL_TEXT,
} from "@encre/shared/validation";
import { describe, expect, it } from "vitest";
import { renderPaidMail } from "../server/utils/paid-mail";
import { renderOwnerSaleMail } from "../server/utils/paid-mail-owner";

const PAID_AT = new Date("2026-12-08T13:32:00Z"); // 14 h 32 à Paris

const ORDER = {
  id: "0193a0b0-0000-7000-8000-000000000001",
  email: "camille.martin@exemple.fr",
  name: "Camille Martin",
  items: [
    { stripeProductId: "prod_1", name: "Le kit", quantity: 1, unitAmount: 9889, currency: "eur" },
  ],
  amountTotal: 8900,
  currency: "eur",
  vatApplied: false,
  licence: "equipe",
  licenseeName: null,
  licenseeOrg: "Association Exemple",
  licenseeSiren: "123456789",
  edition: "Édition 2026",
  cgvVersion: "1.1",
  cgvAcceptedAt: PAID_AT,
  licenceAckAt: PAID_AT,
  withdrawalWaiverAt: PAID_AT,
  contactOk: true,
  promotionCode: "RENTREE10",
  createdAt: PAID_AT,
} as unknown as Order;

const input = (over: Partial<Parameters<typeof renderPaidMail>[0]> = {}) => ({
  order: ORDER,
  subjectTemplate: null,
  bodyTemplate: null,
  downloadUrl: "https://site.fr/laboratoire/telechargement/abc",
  expiresAt: new Date("2026-12-15T13:32:00Z"),
  cgvAttached: true,
  origin: "https://site.fr",
  ...over,
});

describe("renderPaidMail", () => {
  it("texte par défaut : objet, prénom et document", () => {
    const mail = renderPaidMail(input());
    expect(mail.subject).toBe("Votre commande : Le kit");
    expect(mail.text).toContain("Bonjour Camille,");
    expect(mail.html).toContain("<strong>Le kit</strong>");
  });

  it("texte d'Éléonore avec les repères {prénom}, {document} et {licence}", () => {
    const mail = renderPaidMail(
      input({ subjectTemplate: "Merci {prénom}", bodyTemplate: "Votre {licence} pour {document}" }),
    );
    expect(mail.subject).toBe("Merci Camille");
    expect(mail.text).toContain("Votre licence équipe pour Le kit");
  });

  it("mentions obligatoires, même avec un texte d'admin minimal", () => {
    const { text } = renderPaidMail(input({ bodyTemplate: "Merci." }));
    for (const expected of [
      "Commande du 8 décembre 2026 à 14 h 32",
      "Le kit",
      "Licence équipe",
      "Édition 2026",
      "Code RENTREE10",
      "-9,89 €",
      "Total payé",
      "89,00 €",
      "TVA non applicable, art. 293 B du CGI.",
      "Télécharger mon fichier : https://site.fr/laboratoire/telechargement/abc",
      "un seul téléchargement, jusqu'au 15 décembre 2026",
      "relancer pendant 15 minutes",
      "Association Exemple (SIREN 123 456 789)",
      "article 7",
      "envoyé par Stripe",
      "le 8 décembre 2026 à 14 h 32",
      `« ${CGV_ACCEPT_TEXT}. »`,
      `« ${LICENCE_ACK_TEXT.equipe} »`,
      `« ${WITHDRAWAL_TEXT}. »`,
      `« ${PURCHASE_CONTACT_TEXT}. »`,
      "(version 1.1)",
      "sont jointes à ce mail",
      "Répondez simplement à ce mail",
      "Eléonore - L'Encre Humaine",
    ]) {
      expect(text).toContain(expected);
    }
  });

  it("sans code promo ni recontact : ni ligne de remise, ni phrase de recontact", () => {
    const order = { ...ORDER, promotionCode: null, contactOk: false, amountTotal: 9889 } as Order;
    const { text } = renderPaidMail(input({ order }));
    expect(text).not.toContain("Code ");
    expect(text).not.toContain(PURCHASE_CONTACT_TEXT);
  });

  it("licence individuelle : nomme la personne couverte", () => {
    const order = {
      ...ORDER,
      licence: "individuelle",
      licenseeName: "Alex Dupont",
      licenseeOrg: null,
      licenseeSiren: null,
    } as Order;
    expect(renderPaidMail(input({ order })).text).toContain(
      "licence individuelle est réservée à Alex Dupont",
    );
  });

  it("garde les parenthèses d'une raison sociale", () => {
    const order = { ...ORDER, licenseeOrg: "ACME (France)" } as Order;
    expect(renderPaidMail(input({ order })).text).toContain("de ACME (France) (SIREN");
  });

  it("licence entreprise : la structure, hors filiales", () => {
    const order = { ...ORDER, licence: "entreprise" } as Order;
    expect(renderPaidMail(input({ order })).text).toContain(
      "couvre les membres de Association Exemple (SIREN 123 456 789), pour un usage interne, hors filiales",
    );
  });

  it("CGV illisibles au moment de l'envoi : renvoie vers la page des CGV au lieu de « jointes »", () => {
    const { text } = renderPaidMail(input({ cgvAttached: false }));
    expect(text).not.toContain("sont jointes à ce mail");
    expect(text).toContain("https://site.fr/cgv");
  });

  it("échappe tout ce qui vient de l'acheteur, de Stripe ou de l'admin", () => {
    const order = { ...ORDER, licenseeOrg: "<b>Asso</b> [x](https://pirate.fr)" } as Order;
    const { html } = renderPaidMail(input({ order, bodyTemplate: "<script>x</script>" }));
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<b>Asso");
    expect(html).not.toContain('href="https://pirate.fr"');
  });
});

describe("renderOwnerSaleMail", () => {
  it("tout ce qu'Éléonore doit savoir, réponse adressée à l'acheteur", () => {
    const mail = renderOwnerSaleMail(ORDER);
    expect(mail.subject).toBe("Nouvelle vente : 89,00 €, Le kit");
    expect(mail.replyTo).toBe("camille.martin@exemple.fr");
    for (const expected of [
      "Produit : Le kit (Édition 2026)",
      "Licence : Équipe (10 utilisateurs max.)",
      "Montant : 89,00 € (code RENTREE10 : -9,89 €)",
      "Acheteur : Camille Martin, camille.martin@exemple.fr",
      "Organisation : Association Exemple, SIREN 123 456 789",
      "Cases cochées : CGV v1.1, licence et accès immédiat, le 8 décembre 2026 à 14 h 32",
      "Accepte d'être recontacté·e : oui",
    ]) {
      expect(mail.text).toContain(expected);
    }
  });

  it("licence individuelle : l'utilisateur nommé ; pas de recontact → non", () => {
    const order = {
      ...ORDER,
      licence: "individuelle",
      licenseeName: "Alex Dupont",
      licenseeOrg: null,
      licenseeSiren: null,
      contactOk: false,
      promotionCode: null,
    } as Order;
    const { text } = renderOwnerSaleMail(order);
    expect(text).toContain("Utilisateur nommé : Alex Dupont");
    expect(text).toContain("Accepte d'être recontacté·e : non");
    expect(text).not.toContain("Organisation");
  });

  it("aucune ligne vide au milieu de la liste quand une information manque", () => {
    const order = { ...ORDER, licence: null, cgvAcceptedAt: null } as unknown as Order;
    const text = renderOwnerSaleMail(order).text;
    const list = text.slice(text.indexOf("Produit"), text.indexOf("Commande :"));
    expect(list).not.toContain("\n\n");
    expect(list).toContain("Montant : 89,00 €");
  });
});
