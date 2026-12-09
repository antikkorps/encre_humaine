// Import EXPLICITE (pas d'auto-import `utils/` côté Nitro) : même convention
// `**gras**` / `[texte](/lien)` que les champs texte du site.
import { type AccentSegment, parseAccent } from "~/utils/accent";

/**
 * Briques des mails dont Éléonore écrit le texte dans l'admin (ressource
 * gratuite, achat) — docs/05-shop.md §7 et §13.6. Tout texte (admin, acheteur,
 * Stripe) est échappé ; seuls `**gras**` et `[texte](/lien)` sont interprétés.
 */

/** {prénom}, {Prénom}, {prenom}, { prénom } : toutes les saisies plausibles. */
const FIRST_NAME_RE = /\{\s*pr[ée]nom\s*\}/gi;

export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Prénom saisi par un inconnu (qui peut viser la boîte d'un tiers) : retire
 * tout ce qui formerait un lien ou du gras, parenthèses comprises.
 */
export const plain = (s: string | null | undefined) => (s ?? "").replace(/[*[\]()]/g, "").trim();

/**
 * Données d'une commande (produit, raison sociale…) : sans crochets, pas de
 * lien possible ; les parenthèses restent (« ACME (France) »).
 */
export const noMarkup = (s: string | null | undefined) => (s ?? "").replace(/[*[\]]/g, "").trim();

/**
 * Remplace {prénom} et les repères de `values` (`{ document: "…" }` → {document}).
 * Sans prénom, le repère disparaît avec l'espace qui le précède (« Bonjour
 * {prénom}, » → « Bonjour, ») ; placé en tête de phrase, il emporte la virgule
 * qui le suit. Une valeur venue d'un tiers passe d'abord par `plain`.
 */
export function fillMailTemplate(
  template: string,
  firstName: string | null,
  values: Record<string, string>,
): string {
  const name = plain(firstName);
  // Fonctions de remplacement : un « $& » saisi reste du texte.
  let filled = name
    ? template.replace(FIRST_NAME_RE, () => name)
    : template
        .replace(/^\{\s*pr[ée]nom\s*\}[\s,]*(.)/gim, (_, next: string) => next.toUpperCase())
        .replace(/[ \t]*\{\s*pr[ée]nom\s*\}/gi, "");
  for (const [key, value] of Object.entries(values)) {
    filled = filled.replace(new RegExp(`\\{\\s*${key}\\s*\\}`, "gi"), () => value);
  }
  return filled;
}

export const esc = (s: string) =>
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

export const button = (href: string, label: string, background: string, color: string) =>
  `<p style="margin:24px 0"><a href="${esc(href)}" style="background:${background};color:${color};padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:bold">${esc(label)}</a></p>`;

/** Paragraphes HTML d'un texte balisé (blocs séparés par une ligne vide). */
export function markupHtml(body: string, origin: string, style = "margin:0 0 12px"): string[] {
  return body
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const html = parseAccent(block)
        .map((segment) => segmentHtml(segment, origin))
        .join("")
        .replace(/\n/g, "<br>");
      return `<p style="${style};line-height:1.55">${html}</p>`;
    });
}

/** Version texte du même balisage (liens écrits en clair). */
export function markupText(body: string, origin: string): string {
  return parseAccent(body)
    .map((segment) => segmentText(segment, origin))
    .join("")
    .trim();
}

/** Enveloppe commune des mails HTML (largeur, police, couleur du site). */
export const mailFrame = (parts: string[]) =>
  [
    `<div style="font-family:Arial,sans-serif;color:#1c2b4a;max-width:560px;margin:0 auto">`,
    ...parts,
    "</div>",
  ].join("\n");
