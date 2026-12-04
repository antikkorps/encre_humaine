import { readItems, readSingleton } from "@directus/sdk";
import {
  type ContentPhoto,
  type ContentSeo,
  type FileField,
  mapSeo,
  type RawSiteDefaults,
  records,
  str,
} from "./content/_shared";
import {
  LAB_PRODUCT_FIELDS,
  mapAccess,
  mapFamily,
  mapProductFile,
  type ProductAccess,
  type ProductFamily,
  type ProductFileInfo,
  type ProductFileRef,
} from "./lab-product";
import {
  type ActivePrice,
  activePricesIfNeeded,
  type CatalogProductInput,
  PRODUCT_IMAGE_FIELDS,
  productImages,
  readShopEnabled,
  resolvePrice,
} from "./shop";

/**
 * Fiche d'un outil du Laboratoire — docs/06-boutique.md §`/laboratoire/{slug}`.
 * Mêmes règles de disponibilité que le catalogue (`resolvePrice`) : un gratuit
 * s'affiche sans Stripe, un payant seulement vente ouverte et prix actif.
 */

/** Caractéristique de l'outil (`game_details`, répéteur label/value). */
export interface ProductGameDetail {
  label: string;
  value: string;
}

/** Champs Directus de la fiche (catalogue + éditorial détaillé + SEO). */
export interface ProductDetailInput extends CatalogProductInput {
  game_details?: unknown; // répéteur { label, value }
  meta_title?: string | null;
  meta_description?: string | null;
  og_image?: FileField;
  no_index?: boolean | null;
}

/** Outil détaillé exposé à la fiche. Les champs de prix sont `null` pour un gratuit. */
export interface ProductDetail {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  /** `description` (rich text Directus) assainie côté serveur (docs/06 §1). */
  descriptionHtml: string;
  gameDetails: ProductGameDetail[];
  images: ContentPhoto[];
  audience: string | null;
  featured: boolean;
  access: ProductAccess;
  family: ProductFamily | null;
  file: ProductFileInfo;
  priceId: string | null;
  unitAmount: number | null; // centimes (Stripe)
  currency: string | null;
  seo: ContentSeo;
}

/** Signature du sanitizer injecté (cf. `sanitizeRichText`). */
type Sanitize = (html?: string | null) => string;

/** Répéteur `game_details` → liste label/value ; entrées vides exclues. */
export function mapGameDetails(raw: unknown): ProductGameDetail[] {
  return records(raw)
    .map((d) => ({ label: str(d.label), value: str(d.value) }))
    .filter((d) => d.label !== "" || d.value !== "");
}

/** Compose la fiche (pur ; `sanitize` injecté). `price` = `null` pour un gratuit. */
export function mapProductDetail(
  raw: ProductDetailInput,
  price: ActivePrice | null,
  file: ProductFileInfo,
  settings: RawSiteDefaults,
  assetBase: string,
  sanitize: Sanitize,
): ProductDetail {
  return {
    id: raw.id,
    slug: raw.slug,
    name: raw.name ?? "",
    tagline: raw.tagline,
    descriptionHtml: sanitize(raw.description),
    gameDetails: mapGameDetails(raw.game_details),
    images: productImages(raw.images, assetBase),
    audience: raw.audience,
    featured: raw.featured,
    access: mapAccess(raw.access),
    family: mapFamily(raw.family),
    // Format et poids seulement : l'identifiant du fichier reste au serveur.
    file: { format: file.format, size: file.size },
    priceId: price?.priceId ?? null,
    unitAmount: price?.unitAmount ?? null,
    currency: price?.currency ?? null,
    seo: mapSeo(raw, settings, assetBase),
  };
}

const DETAIL_FIELDS = [
  "id",
  "slug",
  "name",
  "tagline",
  "description",
  "game_details",
  "audience",
  "featured",
  "stripe_product_id",
  "status",
  PRODUCT_IMAGE_FIELDS,
  ...LAB_PRODUCT_FIELDS,
  "meta_title",
  "meta_description",
  "og_image",
  "no_index",
] as const;

async function readPublishedProduct(slug: string): Promise<ProductDetailInput | undefined> {
  const [product] = (await directusServer().request(
    readItems("products", {
      filter: { status: { _eq: "published" }, slug: { _eq: slug } },
      limit: 1,
      fields: [...DETAIL_FIELDS],
    }),
  )) as unknown as ProductDetailInput[];
  return product;
}

/**
 * Charge une fiche par slug. `null` si l'outil est dépublié, sans fichier, ou
 * payant et non achetable (docs/06 : « dépublié, inactif ou sans fichier → absent »).
 */
export async function loadProductDetail(slug: string): Promise<ProductDetail | null> {
  const product = await readPublishedProduct(slug);
  const file = mapProductFile(product?.download_file);
  if (!product || !file) return null;

  const shopEnabled = mapAccess(product.access) === "paid" ? await readShopEnabled() : false;
  const priceMap = await activePricesIfNeeded([product], shopEnabled);
  const price = resolvePrice(product, priceMap, { shopEnabled });
  if (price === undefined) return null;

  const settings = (await directusServer().request(
    readSingleton("site_settings", {
      fields: ["brand_name", "default_meta_description", "default_og_image"],
    }),
  )) as unknown as RawSiteDefaults;
  const assetBase = useRuntimeConfig().public.directusPublicUrl;
  return mapProductDetail(product, price, file, settings, assetBase, sanitizeRichText);
}

/** Ressource gratuite prête à être remise : nom affiché + fichier (serveur seulement). */
export interface FreeProduct {
  slug: string;
  name: string;
  file: ProductFileRef;
}

/**
 * Ressource GRATUITE par slug, pour la demande et le téléchargement (docs/05
 * §13.4-13.5). `null` si l'outil est payant, dépublié ou sans fichier : un
 * payant ne se télécharge jamais par ce chemin. Lu à chaque téléchargement, de
 * sorte qu'un fichier corrigé par Éléonore profite aux liens déjà envoyés.
 */
export async function loadFreeProduct(slug: string): Promise<FreeProduct | null> {
  const [product] = (await directusServer().request(
    readItems("products", {
      filter: { status: { _eq: "published" }, slug: { _eq: slug }, access: { _eq: "free" } },
      limit: 1,
      fields: ["slug", "name", ...LAB_PRODUCT_FIELDS],
    }),
  )) as unknown as CatalogProductInput[];
  const file = mapProductFile(product?.download_file);
  if (!product || !file || mapAccess(product.access) !== "free") return null;
  return { slug: product.slug, name: product.name ?? product.slug, file };
}
