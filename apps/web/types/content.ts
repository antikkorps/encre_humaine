/**
 * Types de contenu consommés par les composants d'inventaire.
 * Vues « résumé » (cartes, listes) dérivées du modèle Directus — docs/02-content-model.md.
 *
 * NB : en phase 1, les types exacts seront dérivés du SDK Directus (DRY, jamais
 * ré-écrits). Ces interfaces sont la forme minimale dont les composants ont besoin
 * pour s'afficher ; les pages mappent le contenu Directus dessus.
 */
import type { Audience } from "@encre/shared/validation";

/** Audience élargie (les produits peuvent cibler les deux publics) — docs/02 §5. */
export type ProductAudience = Audience | "both";

/** Ligne de crédibilité (home_page.stats) — docs/02 §4. */
export interface Stat {
  value: string;
  label: string;
}

/** Image résolue côté page (URL d'asset Directus). `alt` vide = décoratif. */
export interface ContentPhoto {
  url: string;
  alt: string;
  width: number | null;
  height: number | null;
}

/** Fiche autrice (E-E-A-T) — `site_settings`, affichée sur l'accueil et les ressources. */
export interface AuthorInfo {
  name: string;
  title: string | null;
  photo: ContentPhoto | null;
  linkedinUrl: string | null;
}

/** Témoignage réutilisable — `testimonials` (docs/02 §5). */
export interface TestimonialItem {
  quote: string;
  authorName: string;
  authorTitle?: string;
  company?: string;
  /** Secteur / enjeu, optionnel. */
  context?: string;
  audience?: Audience;
  /** Photo de la personne (bulle ronde) ; absente → le poulpe s'affiche. */
  photo?: ContentPhoto;
  /** Satisfaction globale 1–5 ; absente → aucune étoile. */
  rating?: number;
  /** Slugs d'offres où le témoignage est épinglé ; vide = toutes celles de son public. */
  offers: string[];
}

/**
 * Interrupteurs globaux du site (`site_settings`) exposés par `/api/site-flags` :
 * ouverture au public (porte « bientôt disponible ») et affichage des CGV.
 * Éditables par l'éditrice sans redéploiement ni redémarrage.
 */
export interface SiteFlags {
  siteOpen: boolean;
  showCgv: boolean;
}

/** Carte d'offre pour les hubs — sous-ensemble de `offers` (docs/02 §5). */
export interface OfferSummary {
  title: string;
  slug: string;
  audience: Audience;
  /** Clé d'icône éditoriale (optionnelle). */
  icon?: string;
  shortDescription: string;
  durationLabel?: string;
  /** Texte libre — ex. « 1 500 – 2 500 € HT ». Jamais un montant calculé. */
  priceLabel?: string;
}

/**
 * Cas concret « preuve par l'exemple » — collection `case_studies`. Une image
 * possible par cas : c'est ce qui permettra d'y verser le portfolio.
 */
export interface CaseStudyItem {
  title: string;
  summary: string;
  situation: string;
  actions: string;
  result: string;
  image?: string;
  imageAlt?: string;
  sector?: string;
  periodLabel?: string;
  /** Slugs d'offre où le cas est épinglé ; vide = il ne vit que sur l'accueil. */
  offers: string[];
  /** Ancre du cas sur sa page d'offre (`cas-<id>`), cible du « Lire le cas ». */
  anchor?: string;
  /** Accueil seulement : page d'offre + ancre où lire le cas complet. */
  readMoreUrl?: string;
  /** Le cas figure aussi dans le carrousel de l'accueil (case cochée par défaut). */
  showOnHome: boolean;
  /** Carte résumée de l'accueil ; absente, la carte retombe sur le résumé. */
  teaser?: CaseStudyTeaser;
}

/** Carte résumée d'un cas sur l'accueil — champs vides = "" (repli champ par champ). */
export interface CaseStudyTeaser {
  label: string;
  situation: string;
  result: string;
  button: string;
}

/** Carte d'article de blog — sous-ensemble de `articles` (docs/02 §5). */
export interface ArticleSummary {
  title: string;
  slug: string;
  excerpt?: string;
  coverImage?: string;
  coverAlt?: string;
  categoryName?: string;
  /** Slug de la catégorie (lien/filtre). */
  categorySlug?: string;
  /** Groupe de catégorie (Organisations / Particuliers / Terrain) — filtre index. */
  categoryGroup?: string;
  /** Minutes de lecture. */
  readingTime?: number;
  /** ISO date (string) — formatée à l'affichage. */
  publishedAt?: string;
}

/**
 * Carte produit (boutique). Éditorial depuis `products` (Directus) + prix depuis
 * Stripe — docs/02 §5, docs/06-boutique.md. Aucun prix n'est stocké côté Directus.
 */
export interface ProductSummary {
  name: string;
  slug: string;
  tagline?: string;
  /** Premier visuel, avec son ratio natif (cadrage : utils/image-frame.ts). */
  image?: ContentPhoto;
  imageAlt?: string;
  audience?: ProductAudience;
  /** Libellé prix déjà formaté (source : Stripe). Absent = prix indisponible. */
  priceLabel?: string;
  /** Disponibilité issue de Stripe (stock / produit actif). */
  available?: boolean;
  /** Ressource gratuite (contre un formulaire) : « Gratuit » remplace le prix. */
  free?: boolean;
  /** Famille du Laboratoire où l'outil est rangé. */
  familyTitle?: string;
  /** Format et poids du fichier (« PDF · 812 Ko »), lus sur le fichier. */
  fileLabel?: string;
}

/** Entrée de FAQ — `faq_items` (docs/02 §5). `answer` = HTML (rich text). */
export interface FaqItem {
  question: string;
  answer: string;
}

/** Lien éditorial « titre + phrase + URL » (bloc « Pour aller plus loin »). */
export interface LinkItem {
  title: string;
  body: string;
  url: string;
}

/** Section « Pour aller plus loin » — n'existe que si elle porte un lien. */
export interface FurtherSection {
  title: string;
  intro: string | null;
  links: LinkItem[];
}

/** Item de navigation (en-tête / menu mobile) — docs/00-global.md §Layout. */
export interface NavItem {
  label: string;
  to: string;
  /**
   * Sous-liens (menu déroulant desktop / sous-liste mobile). Alimentés par les
   * offres publiées dans Directus — jamais écrits en dur, cf. `nav-offers`.
   */
  children?: { label: string; to: string; description?: string; icon?: string }[];
  /** Diagnostic du public du hub, mis en avant sous ses offres (libellé Directus). */
  diagnostic?: { label: string; to: string };
}

/** Diagnostic B2B (organisations) ou B2C (particuliers) — docs/11-diagnostics.md. */
export type DiagnosticKind = "b2b" | "b2c";

/** Textes fusionnés d'un diagnostic + agenda du public (`/api/content/diagnostic/:kind`). */
export interface DiagnosticContent {
  kind: DiagnosticKind;
  texts: import("@encre/shared/diagnostics").DiagnosticTexts;
  /** Agenda du public, repli sur le lien par défaut ; "" si aucun agenda. */
  bookingUrl: string;
}

/** Invitation au diagnostic d'un public (bas des offres, hubs) + adresse de sa page. */
export type DiagnosticPromo = import("@encre/shared/diagnostics").DiagnosticTexts["promo"] & {
  path: string;
};
