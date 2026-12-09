import type { Order } from "@encre/db";
import {
  CGV_ACCEPT_TEXT,
  type LabLicence,
  LICENCE_ACK_TEXT,
  LICENCE_NAME,
  PURCHASE_CONTACT_TEXT,
  WITHDRAWAL_TEXT,
} from "@encre/shared/validation";
import {
  button,
  capitalize,
  esc,
  fillMailTemplate,
  mailFrame,
  markupHtml,
  markupText,
  noMarkup,
} from "./mail-markup";
import { type Recap, recapHtml, recapText, saleRecap } from "./paid-mail-recap";
import { EMAIL_SIGNATURE, formatSiren, parisDate, parisDateTime } from "./transactional-email-text";

/**
 * Mail de l'acheteur d'un fichier — docs/05-shop.md §7, support durable (CGV
 * art. 3). Le texte d'accueil vient de l'admin (`shop_page.paid_mail_*`) ; tout
 * le reste est ajouté par le code, toujours, dans l'ordre de la spec.
 */
export interface PaidMailInput {
  order: Order;
  subjectTemplate: string | null;
  bodyTemplate: string | null;
  downloadUrl: string;
  expiresAt: Date;
  /** Le PDF des CGV a pu être joint ; sinon on renvoie vers la page des CGV. */
  cgvAttached: boolean;
  origin: string;
}

const DEFAULT_SUBJECT = "Votre commande : {document}";
const DEFAULT_BODY = [
  "Bonjour {prénom},",
  "",
  "Merci pour votre achat. Voici **{document}**, à télécharger avec le bouton ci-dessous.",
].join("\n");

/** Texte balisé (`**gras**`) de chaque paragraphe imposé, du bouton à la fin. */
interface Mandatory {
  paidAt: string;
  recap: Recap;
  vat: string | null;
  linkRule: string;
  licence: string;
  afterRecap: string[];
}

const sentence = (text: string) => `« ${/[.!?]$/.test(text) ? text : `${text}.`} »`;

/** Ce que couvre la licence, en une phrase (CGV art. 7.2). */
function licenceSentence(order: Order, licence: LabLicence): string {
  const org = noMarkup(order.licenseeOrg);
  const siren = order.licenseeSiren ? ` (SIREN ${formatSiren(order.licenseeSiren)})` : "";
  const coverage = {
    individuelle: `est réservée à ${noMarkup(order.licenseeName ?? order.name) || "une seule personne"}, et ne peut être ni partagée, ni transmise`,
    equipe: `couvre jusqu'à 10 personnes de ${org}${siren}, pour un usage interne`,
    entreprise: `couvre les membres de ${org}${siren}, pour un usage interne, hors filiales`,
  }[licence];
  return `Votre **${LICENCE_NAME[licence].toLowerCase()}** ${coverage}. Le détail de ce qui est permis figure à l'article 7 des conditions générales de vente.`;
}

/** Les phrases cochées, mot pour mot, avec leur heure (CGV art. 3). */
function checkedBoxes(order: Order, licence: LabLicence): string {
  const at = order.cgvAcceptedAt ? `, le ${parisDateTime(order.cgvAcceptedAt)}` : "";
  const boxes = [CGV_ACCEPT_TEXT, LICENCE_ACK_TEXT[licence], WITHDRAWAL_TEXT];
  if (order.contactOk) boxes.push(PURCHASE_CONTACT_TEXT);
  return [`Lors de votre commande${at}, vous avez coché les cases suivantes :`]
    .concat(boxes.map(sentence))
    .join("\n");
}

function mandatory(input: PaidMailInput, licence: LabLicence): Mandatory {
  const { order } = input;
  const cgv = input.cgvAttached
    ? `Les conditions générales de vente (version ${order.cgvVersion}) applicables à votre commande sont jointes à ce mail.`
    : `Les conditions générales de vente (version ${order.cgvVersion}) applicables à votre commande sont consultables sur [${input.origin}/cgv](/cgv).`;
  return {
    paidAt: `Commande du ${parisDateTime(order.createdAt)}`,
    recap: saleRecap(order),
    vat: order.vatApplied ? null : "TVA non applicable, art. 293 B du CGI.",
    linkRule: `Ce lien permet **un seul téléchargement**, jusqu'au ${parisDate(input.expiresAt)}. Enregistrez le fichier sur votre ordinateur. Si le téléchargement échoue, vous pouvez le relancer pendant 15 minutes. Si vous l'avez déjà téléchargé depuis la page de confirmation, ce lien est utilisé.`,
    licence: licenceSentence(order, licence),
    afterRecap: [
      "Votre facture vous parvient dans un mail séparé, envoyé par Stripe, notre prestataire de paiement.",
      checkedBoxes(order, licence),
      cgv,
      "Un souci pour télécharger ? Répondez simplement à ce mail.",
    ],
  };
}

const SMALL = "margin:0 0 12px;font-size:13px;color:#5a6680";
const DOWNLOAD_LABEL = "Télécharger mon fichier";

function renderHtml(body: string, m: Mandatory, input: PaidMailInput): string {
  const para = (text: string, style?: string) => markupHtml(text, input.origin, style);
  return mailFrame([
    ...para(body),
    ...para(m.paidAt, SMALL),
    recapHtml(m.recap),
    ...(m.vat ? para(m.vat, SMALL) : []),
    button(input.downloadUrl, DOWNLOAD_LABEL, "#d4a843", "#1c2b4a"),
    ...para(m.linkRule),
    ...para(m.licence),
    ...m.afterRecap.flatMap((text) => para(text)),
    `<p style="margin:24px 0 0;line-height:1.55">${esc(EMAIL_SIGNATURE)}</p>`,
  ]);
}

function renderText(body: string, m: Mandatory, input: PaidMailInput): string {
  const text = (s: string) => markupText(s, input.origin);
  return [
    text(body),
    m.paidAt,
    recapText(m.recap),
    ...(m.vat ? [m.vat] : []),
    `${DOWNLOAD_LABEL} : ${input.downloadUrl}`,
    text(m.linkRule),
    text(m.licence),
    ...m.afterRecap.map(text),
    EMAIL_SIGNATURE,
  ].join("\n\n");
}

export function renderPaidMail(input: PaidMailInput) {
  const licence = input.order.licence ?? "individuelle";
  const values = {
    document: noMarkup(input.order.items[0]?.name),
    licence: LICENCE_NAME[licence].toLowerCase(),
  };
  const fill = (template: string | null, fallback: string) =>
    fillMailTemplate(
      template?.trim() || fallback,
      (input.order.name ?? "").trim().split(/\s+/)[0] || null,
      values,
    );
  const body = fill(input.bodyTemplate, DEFAULT_BODY);
  const m = mandatory(input, licence);
  return {
    subject: capitalize(fill(input.subjectTemplate, DEFAULT_SUBJECT)),
    html: renderHtml(body, m, input),
    text: renderText(body, m, input),
  };
}
