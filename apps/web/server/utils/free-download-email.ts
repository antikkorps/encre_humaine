import {
  button,
  capitalize,
  esc,
  fillMailTemplate,
  mailFrame,
  markupHtml,
  markupText,
} from "./mail-markup";
import { EMAIL_SIGNATURE } from "./transactional-email-text";

/**
 * Mail d'une ressource gratuite — docs/05-shop.md §13.6. Objet et texte sont
 * écrits par Éléonore dans l'admin (`shop_page.free_mail_*`) avec les repères
 * {prénom} et {document}. Un seul mail : bouton de téléchargement et, si la
 * case Tentacules a été cochée, bouton de confirmation du double opt-in.
 * Tout texte (admin comme formulaire) est échappé.
 */
export interface FreeDownloadEmailInput {
  subjectTemplate: string | null;
  bodyTemplate: string | null;
  firstName: string | null;
  productName: string;
  downloadUrl: string;
  /** Lien de confirmation des Tentacules ; `null` = rien à confirmer. */
  confirmUrl: string | null;
  /** Origine du site, pour rendre absolus les liens `/…` saisis dans l'admin. */
  origin: string;
}

const DEFAULT_SUBJECT = "Votre ressource : {document}";
const DEFAULT_BODY = [
  "Bonjour {prénom},",
  "",
  "Merci pour votre intérêt. Voici **{document}**, à télécharger avec le bouton ci-dessous.",
  "",
  "Le lien reste valable 30 jours.",
].join("\n");

/** Repères du mail gratuit : {prénom} et {document}. */
const fill = (template: string, input: FreeDownloadEmailInput) =>
  fillMailTemplate(template, input.firstName, { document: input.productName });

function renderHtml(body: string, input: FreeDownloadEmailInput): string {
  return mailFrame([
    ...markupHtml(body, input.origin),
    button(input.downloadUrl, "Télécharger la ressource", "#d4a843", "#1c2b4a"),
    ...(input.confirmUrl
      ? [
          `<p style="margin:0 0 12px;line-height:1.55">Vous avez demandé à recevoir Les Tentacules, la lettre de L'Encre Humaine. Un dernier clic pour confirmer :</p>`,
          button(
            input.confirmUrl,
            "Confirmer mon inscription aux Tentacules",
            "#283c5e",
            "#ffffff",
          ),
        ]
      : []),
    `<p style="margin:24px 0 0;line-height:1.55">${esc(EMAIL_SIGNATURE)}</p>`,
  ]);
}

function renderText(body: string, input: FreeDownloadEmailInput): string {
  return [
    markupText(body, input.origin),
    "",
    `Télécharger la ressource : ${input.downloadUrl}`,
    ...(input.confirmUrl
      ? ["", `Confirmer mon inscription aux Tentacules : ${input.confirmUrl}`]
      : []),
    "",
    EMAIL_SIGNATURE,
  ].join("\n");
}

export function renderFreeDownloadEmail(input: FreeDownloadEmailInput) {
  const body = fill(input.bodyTemplate?.trim() || DEFAULT_BODY, input);
  return {
    subject: capitalize(fill(input.subjectTemplate?.trim() || DEFAULT_SUBJECT, input)),
    html: renderHtml(body, input),
    text: renderText(body, input),
  };
}
