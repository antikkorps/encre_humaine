// Import EXPLICITE (pas d'auto-import `utils/` côté Nitro) : même convention
// `**gras**` / `[texte](/lien)` que les champs texte du site.
import { type AccentSegment, parseAccent } from "~/utils/accent";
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

/** {prénom}, {Prénom}, {prenom}, { prénom } : toutes les saisies plausibles. */
const FIRST_NAME_RE = /\{\s*pr[ée]nom\s*\}/gi;
const DOCUMENT_RE = /\{\s*document\s*\}/gi;

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Remplace les repères. Sans prénom, le repère disparaît avec l'espace qui le
 * précède (« Bonjour {prénom}, » → « Bonjour, ») ; placé en tête de phrase, il
 * emporte la virgule qui le suit.
 */
export function fillFreeMailTemplate(
  template: string,
  firstName: string | null,
  productName: string,
): string {
  // Le prénom vient d'un inconnu : on lui retire ce qui formerait un lien ou du
  // gras une fois le texte interprété (`[texte](lien)`, `**gras**`).
  const name = (firstName ?? "").replace(/[*[\]()]/g, "").trim();
  // Fonctions de remplacement : un « $& » saisi reste du texte.
  const withName = name
    ? template.replace(FIRST_NAME_RE, () => name)
    : template
        .replace(/^\{\s*pr[ée]nom\s*\}[\s,]*(.)/gim, (_, next: string) => next.toUpperCase())
        .replace(/[ \t]*\{\s*pr[ée]nom\s*\}/gi, "");
  return withName.replace(DOCUMENT_RE, () => productName);
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const absolute = (href: string, origin: string) =>
  href.startsWith("/") ? `${origin}${href}` : href;

function segmentHtml(segment: AccentSegment, origin: string): string {
  const text = esc(segment.text);
  if (segment.href) {
    return `<a href="${esc(absolute(segment.href, origin))}" style="color:#283c5e">${text}</a>`;
  }
  return segment.accent ? `<strong>${text}</strong>` : text;
}

function segmentText(segment: AccentSegment, origin: string): string {
  return segment.href ? `${segment.text} (${absolute(segment.href, origin)})` : segment.text;
}

const button = (href: string, label: string, background: string, color: string) =>
  `<p style="margin:24px 0"><a href="${esc(href)}" style="background:${background};color:${color};padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:bold">${esc(label)}</a></p>`;

function renderHtml(body: string, input: FreeDownloadEmailInput): string {
  const paragraphs = body
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const html = parseAccent(block)
        .map((segment) => segmentHtml(segment, input.origin))
        .join("")
        .replace(/\n/g, "<br>");
      return `<p style="margin:0 0 12px;line-height:1.55">${html}</p>`;
    });
  return [
    `<div style="font-family:Arial,sans-serif;color:#1c2b4a;max-width:560px;margin:0 auto">`,
    ...paragraphs,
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
    "</div>",
  ].join("\n");
}

function renderText(body: string, input: FreeDownloadEmailInput): string {
  const text = parseAccent(body)
    .map((segment) => segmentText(segment, input.origin))
    .join("");
  return [
    text.trim(),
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
  const fill = (template: string | null, fallback: string) =>
    fillFreeMailTemplate(template?.trim() || fallback, input.firstName, input.productName);
  const body = fill(input.bodyTemplate, DEFAULT_BODY);
  return {
    subject: capitalize(fill(input.subjectTemplate, DEFAULT_SUBJECT)),
    html: renderHtml(body, input),
    text: renderText(body, input),
  };
}
