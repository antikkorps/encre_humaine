/**
 * Helpers partagés des loaders de contenu (DRY — CLAUDE.md §Principes).
 * Coercion des champs Directus (`unknown` pour les répéteurs JSON, `string |
 * DirectusFile` pour les fichiers) et résolution SEO commune à toutes les pages.
 * Tout est **pur** (testable sans réseau).
 */
import type { Audience } from "@encre/shared/validation";
import type {
  CaseStudyItem,
  ContentPhoto,
  FaqItem,
  FurtherSection,
  LinkItem,
  OfferSummary,
  TestimonialItem,
} from "~/types/content";
// Import EXPLICITE (pas d'auto-import `utils/` côté Nitro) : la carte de partage
// par défaut doit être la même valeur ici et dans `app.vue`.
import { DEFAULT_OG_IMAGE } from "~/utils/seo";
import { mapCaseTeaser, type RawCaseTeaser } from "./case-teaser";

// Ré-exporté : les loaders importent toutes leurs formes depuis `_shared`, mais la
// définition vit dans `~/types/content` (partagée avec les composants). DRY.
export type { ContentPhoto, FurtherSection, LinkItem };

export interface RawFileRef {
  id?: string;
  title?: string | null;
  description?: string | null;
  width?: number | null;
  height?: number | null;
}

/**
 * Champ fichier Directus tel que sélectionné par les loaders : **ID brut**
 * (string), car `directus_files` n'est pas dans le `Schema` typé généré
 * (cf. shop.ts). La forme objet reste tolérée (tests, évolution future).
 */
export type FileField = string | RawFileRef | null | undefined;

export interface ContentSeo {
  title: string;
  description: string | null;
  ogImage: string | null;
  noIndex: boolean;
}

/** Bloc SEO commun aux singletons indexables (docs/02 §3). */
export interface RawSeo {
  meta_title?: string | null;
  meta_description?: string | null;
  og_image?: FileField;
  no_index?: boolean | null;
}

/** Défauts SEO globaux (`site_settings`, docs/02 §4). */
export interface RawSiteDefaults {
  brand_name?: string | null;
  default_meta_description?: string | null;
  default_og_image?: FileField;
}

/** Chaîne nettoyée, ou "" si absente/non-chaîne. */
export function str(val: unknown): string {
  return typeof val === "string" ? val.trim() : "";
}

/** Schémas d'URL autorisés dans un `href` rendu par le site. */
const ALLOWED_HREF_PROTOCOLS = new Set(["http:", "https:", "mailto:", "tel:"]);

/** Base fictive servant à résoudre les chemins relatifs sans les altérer. */
const RELATIVE_BASE = "https://relative.invalid/";

/**
 * Lien saisi dans l'admin, **validé avant d'atterrir dans un `href`** : seuls
 * `http(s)`, `mailto:`, `tel:` et les chemins relatifs (`/…`, `#…`, `?…`)
 * passent. Un `javascript:` ou un `data:` retombe sur "" → le bouton se masque.
 *
 * Même défense en profondeur que l'assainissement du rich text (docs/06 §1) :
 * l'éditrice est de confiance et il faut un compte pour saisir ces champs, mais
 * on ne rend jamais une URL sans en vérifier le schéma. Les URL protocol-relative
 * (`//ailleurs.tld`) sont refusées : externes déguisées en chemin relatif.
 */
export function safeHref(val: unknown): string {
  const raw = str(val);
  // `/\` vaut `//` pour un navigateur : externe déguisée en chemin, elle aussi.
  if (!raw || raw.startsWith("//") || raw.startsWith("/\\")) return "";
  if (raw.startsWith("/") || raw.startsWith("#") || raw.startsWith("?")) return raw;
  try {
    // Résolu contre une base https : un relatif (`contact`) hérite du schéma et
    // passe ; un `javascript:…` garde le sien et se fait refuser. Le WHATWG URL
    // retire au passage les tabulations/retours ligne d'un `java\tscript:`.
    const url = new URL(raw, RELATIVE_BASE);
    return ALLOWED_HREF_PROTOCOLS.has(url.protocol) ? raw : "";
  } catch {
    return "";
  }
}

/** Sous-ensemble objet d'un tableau (répéteur JSON Directus). */
export function records(val: unknown): Record<string, unknown>[] {
  return Array.isArray(val)
    ? val.filter((x): x is Record<string, unknown> => typeof x === "object" && x !== null)
    : [];
}

export function fileId(ref: FileField): string | null {
  if (!ref) return null;
  return typeof ref === "string" ? ref : (ref.id ?? null);
}

export function fileUrl(ref: FileField, assetBase: string): string | null {
  const id = fileId(ref);
  return id ? `${assetBase}/assets/${id}` : null;
}

/** Alt depuis le titre/description du fichier (vide si ID brut ou non renseigné). */
export function fileAlt(ref: FileField): string {
  if (!ref || typeof ref === "string") return "";
  return str(ref.title) || str(ref.description);
}

/** Champs d'un fichier image à lire pour `mapPhoto` (ratio natif + texte alternatif). */
export const PHOTO_FIELDS = ["id", "width", "height", "title", "description"] as const;

export function mapPhoto(ref: FileField, assetBase: string): ContentPhoto | null {
  const url = fileUrl(ref, assetBase);
  if (!url) return null;
  const meta = ref && typeof ref === "object" ? ref : {};
  return { url, alt: fileAlt(ref), width: meta.width ?? null, height: meta.height ?? null };
}

/** Liste de chaînes depuis un répéteur (`["x"]` ou `[{ text|value }]`), vide filtré. */
export function mapStringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((t) => {
      if (typeof t === "string") return t.trim();
      if (t && typeof t === "object")
        return (
          str((t as Record<string, unknown>).text) || str((t as Record<string, unknown>).value)
        );
      return "";
    })
    .filter((t): t is string => t !== "");
}

/**
 * Résout le SEO d'une page : champs de la page, fallback `site_settings`,
 * puis carte embarquée ; OG image → URL d'asset (docs/00-global §SEO).
 */
export function mapSeo(page: RawSeo, defaults: RawSiteDefaults, assetBase: string): ContentSeo {
  return {
    title: str(page.meta_title) || str(defaults.brand_name) || "L'Encre Humaine",
    description: str(page.meta_description) || str(defaults.default_meta_description) || null,
    ogImage:
      fileUrl(page.og_image, assetBase) ??
      fileUrl(defaults.default_og_image, assetBase) ??
      DEFAULT_OG_IMAGE,
    noIndex: page.no_index === true,
  };
}

/** Audience valide (`organisation`|`particulier`) ou `undefined`. */
export function asAudience(val: unknown): Audience | undefined {
  return val === "organisation" || val === "particulier" ? val : undefined;
}

/** Note de satisfaction bornée à 1–5 (entier) ; toute autre valeur → `undefined`. */
export function asRating(val: unknown): number | undefined {
  const n = typeof val === "number" ? val : Number.parseInt(str(val), 10);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : undefined;
}

/**
 * Témoignage réutilisable (home featured, hubs, pages offres). Requiert une
 * citation ; renvoie `null` si absent ou relation M2O non résolue (string).
 * `assetBase` sert à résoudre la photo (bulle ronde) ; sans lui, pas de photo —
 * l'affichage retombe sur le poulpe.
 */
export function mapTestimonialItem(raw: unknown, assetBase = ""): TestimonialItem | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const quote = str(r.quote);
  if (!quote) return null;
  const photo = assetBase ? mapPhoto(r.photo as FileField, assetBase) : null;
  return {
    quote,
    authorName: str(r.author_name),
    authorTitle: str(r.author_title) || undefined,
    company: str(r.company) || undefined,
    context: str(r.context) || undefined,
    audience: asAudience(r.audience),
    ...(photo ? { photo } : {}),
    rating: asRating(r.rating),
    offers: mapStringList(r.offer_scopes),
  };
}

/**
 * Champs `testimonials` consommés à l'affichage (DRY — home + hubs + offres). Les
 * témoignages sont **centralisés** : chaque surface filtre par `audience`
 * (+ tri `-featured, sort`) plutôt que de pinner un M2O. `offer_scopes` épingle
 * en plus un témoignage sur des pages d'offre précises (cf. `testimonialsForOffer`).
 *
 * `*` (et non la liste nominative) **découple le déploiement du bootstrap CMS** :
 * demander nommément un champ que l'instance n'a pas encore (image web déployée
 * avant `bootstrap`, cf. docs/07) fait échouer la requête Directus — donc un 500
 * sur les hubs et les offres pendant toute la fenêtre. Avec `*`, le champ manquant
 * est simplement absent et le mapper retombe sur son défaut. La collection est
 * minuscule et 100 % publique, et rien de ce brut ne part au navigateur : les
 * endpoints ne renvoient que l'objet mappé.
 */
export const TESTIMONIAL_FIELDS = ["*"] as const;

/** Tri des témoignages : vedettes d'abord, puis ordre manuel. */
export const TESTIMONIAL_SORT = ["-featured", "sort"] as const;

/** Liste de témoignages publiés (filtrée en amont par audience) ; vides exclus. */
export function mapTestimonials(raws: unknown, assetBase = ""): TestimonialItem[] {
  return (Array.isArray(raws) ? raws : [])
    .map((raw) => mapTestimonialItem(raw, assetBase))
    .filter((t): t is TestimonialItem => t !== null);
}

/**
 * Témoignages d'une PAGE D'OFFRE (retour Éléonore 2026-08-18). Deux règles, une
 * seule phrase à retenir côté admin :
 *  - des offres cochées → le témoignage ne sort que sur celles-là ;
 *  - aucune case cochée → il sort sur toutes les offres de son public.
 * Les hubs, eux, continuent de n'écouter que le public (`audience`) : cocher une
 * offre AJOUTE une page, ça n'en retire jamais au hub.
 */
export function testimonialsForOffer(
  items: TestimonialItem[],
  slug: string,
  audience: string | null,
): TestimonialItem[] {
  return items.filter((t) =>
    t.offers.length ? t.offers.includes(slug) : Boolean(audience) && t.audience === audience,
  );
}

/**
 * Champs `case_studies` consommés à l'affichage. Même `*` et même raison que
 * `TESTIMONIAL_FIELDS` : la collection est minuscule, 100 % publique, et demander
 * nommément un champ que l'instance n'a pas encore (image web déployée avant le
 * `bootstrap`) ferait échouer la requête — donc un 500 sur l'accueil ET sur les
 * pages d'offre pendant toute la fenêtre.
 */
export const CASE_STUDY_FIELDS = ["*"] as const;

/** Sous-ensemble `case_studies` consommé à l'affichage (docs/01 §Preuve). */
export interface RawCaseStudy extends RawCaseTeaser {
  id?: number | string | null;
  title?: string | null;
  summary?: string | null;
  situation?: string | null;
  actions?: string | null;
  result?: string | null;
  image?: FileField;
  sector?: string | null;
  period_label?: string | null;
  offer_scopes?: unknown;
  show_on_home?: boolean | null;
}

/** Cas concrets publiés ; une ligne sans titre ni situation est une ligne vide de l'admin. */
export function mapCaseStudies(raws: unknown, assetBase: string): CaseStudyItem[] {
  return (Array.isArray(raws) ? (raws as RawCaseStudy[]) : [])
    .map((raw) => ({
      title: str(raw.title),
      // L'id Directus donne une ancre stable, que le titre soit retouché ou non.
      anchor: raw.id != null && raw.id !== "" ? `cas-${raw.id}` : undefined,
      summary: str(raw.summary),
      situation: str(raw.situation),
      actions: str(raw.actions),
      result: str(raw.result),
      image: fileUrl(raw.image, assetBase) ?? undefined,
      imageAlt: fileAlt(raw.image) || undefined,
      sector: str(raw.sector) || undefined,
      periodLabel: str(raw.period_label) || undefined,
      offers: mapStringList(raw.offer_scopes),
      // Faux seulement si la case a été décochée : un cas créé avant le champ (ou
      // lu par un web déployé avant le `bootstrap`) reste sur l'accueil.
      showOnHome: raw.show_on_home !== false,
      teaser: mapCaseTeaser(raw),
    }))
    .filter((c) => c.title !== "" || c.situation !== "");
}

/**
 * Cas concrets d'une PAGE D'OFFRE : uniquement ceux qui cochent cette offre
 * (`offer_scopes`). Volontairement l'inverse du défaut des témoignages : un cas
 * raconte une mission précise, il ne s'invite pas sur les cinq offres parce que
 * personne n'a coché de case.
 */
export function caseStudiesForOffer(items: CaseStudyItem[], slug: string): CaseStudyItem[] {
  return slug ? items.filter((c) => c.offers.includes(slug)) : [];
}

/**
 * Cas concrets de l'ACCUEIL : ceux dont la case « afficher sur l'accueil » est
 * cochée. Sans ce filtre, chaque cas écrit pour une page d'offre s'empilait aussi
 * dans le carrousel de l'accueil (run 17 : 4 + 3 nouveaux cas d'un coup).
 */
export function caseStudiesForHome(items: CaseStudyItem[]): CaseStudyItem[] {
  return items.filter((c) => c.showOnHome);
}

/**
 * Accueil : chaque cas renvoie vers sa version complète, sur la première page
 * d'offre où il est épinglé (audit SEO 2026-10-22 : résumé sur l'accueil, cas
 * complet sur l'offre, pas de contenu dupliqué). Le hub se déduit de l'audience
 * de l'offre publiée ; un cas sans offre connue reste sans lien.
 */
export function caseStudiesWithOfferLinks(
  items: CaseStudyItem[],
  offersRaw: unknown,
): CaseStudyItem[] {
  const hubBySlug = new Map(
    records(offersRaw).map((o) => [
      str(o.slug),
      asAudience(o.audience) === "particulier" ? "particuliers" : "organisations",
    ]),
  );
  return items.map((item) => {
    const slug = item.offers.find((s) => hubBySlug.has(s));
    if (!slug || !item.anchor) return item;
    return { ...item, readMoreUrl: `/${hubBySlug.get(slug)}/${slug}#${item.anchor}` };
  });
}

/** Section « Preuve par l'exemple » : habillage de la page + cas à afficher. */
export interface ProofSection {
  eyebrow: string;
  title: string;
  intro: string | null;
  cases: CaseStudyItem[];
}

/** Habillage `proof_*` d'une page (accueil ou offre). */
export interface RawProof {
  proof_eyebrow?: string | null;
  proof_title?: string | null;
  proof_intro?: string | null;
}

/**
 * Compose la section : sans aucun cas, elle n'a rien à prouver → masquée. Les
 * défauts sont les mêmes partout (l'accueil et les offres montrent le même bloc).
 */
export function mapProofSection(raw: RawProof, cases: CaseStudyItem[]): ProofSection | null {
  if (!cases.length) return null;
  return {
    eyebrow: str(raw.proof_eyebrow) || "Preuve par l'exemple",
    title: str(raw.proof_title) || "Ce que ça donne, **concrètement**.",
    intro: str(raw.proof_intro) || null,
    cases,
  };
}

/** Sous-ensemble `offers` consommé en carte de hub (docs/02 §5). */
export interface RawOffer {
  title?: string | null;
  slug?: string | null;
  audience?: string | null;
  icon?: string | null;
  short_description?: string | null;
  duration_label?: string | null;
  price_label?: string | null;
}

/** Carte d'offre (résumé) ; `null` si titre ou slug manquant. `fallback` = audience du hub. */
export function mapOfferSummary(raw: RawOffer, fallback: Audience): OfferSummary | null {
  const title = str(raw.title);
  const slug = str(raw.slug);
  if (!title || !slug) return null;
  return {
    title,
    slug,
    audience: asAudience(raw.audience) ?? fallback,
    icon: str(raw.icon) || undefined,
    shortDescription: str(raw.short_description),
    durationLabel: str(raw.duration_label) || undefined,
    priceLabel: str(raw.price_label) || undefined,
  };
}

export function mapOffers(raws: unknown, fallback: Audience): OfferSummary[] {
  return (Array.isArray(raws) ? (raws as RawOffer[]) : [])
    .map((r) => mapOfferSummary(r, fallback))
    .filter((o): o is OfferSummary => o !== null);
}

/** Item « titre + corps (+ icône) » (convictions À propos, `outcomes` des offres…). */
export interface TitledItem {
  title: string;
  body: string;
  /** Clé d'icône Material Symbols (optionnelle, ex. « visibility »). */
  icon?: string;
}

/** Répéteur `[{ title, body, icon? }]` ; entrées sans titre ni corps exclues. */
export function mapTitledItems(raw: unknown): TitledItem[] {
  return records(raw)
    .map((c) => ({ title: str(c.title), body: str(c.body), icon: str(c.icon) || undefined }))
    .filter((c) => c.title !== "" || c.body !== "");
}

/** Répéteur `[{ title, body?, url }]` ; sans titre ou sans URL sûre → exclu. */
export function mapLinkItems(raw: unknown): LinkItem[] {
  return records(raw)
    .map((l) => ({ title: str(l.title), body: str(l.body), url: safeHref(l.url) }))
    .filter((l) => l.title !== "" && l.url !== "");
}

export interface RawFurther {
  further_title?: string | null;
  further_intro?: string | null;
  further_links?: unknown;
}

/**
 * Bloc « Pour aller plus loin » (maillage interne, audit SEO 2026-10-22) : il
 * n'existe que s'il porte au moins un lien, quel que soit le titre saisi.
 */
export function mapFurtherSection(raw: RawFurther): FurtherSection | null {
  const links = mapLinkItems(raw.further_links);
  if (!links.length) return null;
  return {
    title: str(raw.further_title) || "Pour aller plus loin",
    intro: str(raw.further_intro) || null,
    links,
  };
}

/** Étape numérotée (méthode B2B, étapes contact). `number` tolère number|string. */
export interface NumberedStep {
  number: string;
  title: string;
  description: string;
}

export function mapNumberedSteps(raw: unknown): NumberedStep[] {
  return records(raw)
    .map((s) => ({
      number: typeof s.number === "number" ? String(s.number) : str(s.number),
      title: str(s.title),
      description: str(s.description),
    }))
    .filter((s) => s.title !== "" || s.description !== "");
}

/**
 * FAQ (`faq_items`, filtrée par scope en amont) — hubs B2C, page Contact.
 * `answer` est du `input-rich-text-html` → **assaini** via le `sanitize` injecté
 * (docs/06 §1). Entrées sans question ni réponse exclues.
 */
export function mapFaqItems(raw: unknown, sanitize: (html?: string | null) => string): FaqItem[] {
  return records(raw)
    .map((f) => ({ question: str(f.question), answer: sanitize(f.answer as string | null) }))
    .filter((f) => f.question !== "" || f.answer !== "");
}
