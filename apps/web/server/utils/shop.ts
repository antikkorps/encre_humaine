import { readItems, readSingleton } from "@directus/sdk";
import { type ContentPhoto, type FileField, mapPhoto, PHOTO_FIELDS } from "./content/_shared";
import {
  LAB_PRODUCT_FIELDS,
  mapAccess,
  mapFamily,
  mapProductFile,
  type ProductAccess,
  type ProductFamily,
  type ProductFileInfo,
} from "./lab-product";
import { buildPriceMap, cheapest, type LicencePrice } from "./shop-prices";

/**
 * Catalogue du Laboratoire — docs/05-shop.md §4, §13. Directus = éditorial et
 * fichier, Stripe = prix. Un outil GRATUIT se montre dès qu'il est publié et
 * doté d'un fichier, sans Stripe et même vente fermée ; un outil PAYANT exige en
 * plus la vente ouverte (avec CGV prêtes), une édition et au moins un prix de
 * licence actif. Jamais de prix en dur. Les fonctions
 * de merge sont pures (testables) ; `loadCatalog` orchestre les appels réseau.
 */

/** Sous-ensemble des champs Directus nécessaires au merge (cf. schema.gen Products). */
export interface CatalogProductInput {
  id: string;
  slug: string;
  name: string | null;
  tagline: string | null;
  description: string | null;
  audience: string | null;
  featured: boolean;
  stripe_product_id: string | null;
  status: string;
  access?: string | null;
  edition?: string | null;
  family?: unknown; // M2O `lab_families` expansé { slug, title }
  download_file?: unknown; // fichier expansé { id, type, filesize, filename_download }
  images?: Array<{ directus_files_id: FileField }> | string[] | null;
}

/**
 * Produit exposé au front. `prices` : une entrée par licence (vide pour un
 * gratuit) ; `priceId`/`unitAmount`/`currency` : le moins cher, pour la carte.
 */
export interface ShopProduct {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  description: string | null;
  images: ContentPhoto[];
  audience: string | null;
  featured: boolean;
  access: ProductAccess;
  family: ProductFamily | null;
  file: ProductFileInfo;
  stripeProductId: string | null;
  edition: string | null;
  prices: LicencePrice[];
  priceId: string | null;
  unitAmount: number | null; // centimes
  currency: string | null;
}

/** `shopEnabled` : la vente est-elle ouverte, CGV prêtes (`isSaleOpen`) ? */
export interface CatalogOptions {
  shopEnabled: boolean;
}

/**
 * Galerie d'images (jonction) → visuels avec leur ratio natif : la fiche les
 * montre entiers, ce sont souvent des bandeaux à texte qu'un cadre rognerait.
 */
export function productImages(
  images: CatalogProductInput["images"],
  assetBase: string,
): ContentPhoto[] {
  if (!Array.isArray(images)) return [];
  return images
    .map((img) => (typeof img === "string" ? null : mapPhoto(img.directus_files_id, assetBase)))
    .filter((photo): photo is ContentPhoto => photo !== null);
}

/** Champs Directus de la galerie, partagés par le catalogue et la fiche. */
export const PRODUCT_IMAGE_FIELDS = { images: [{ directus_files_id: [...PHOTO_FIELDS] }] };

/**
 * Prix à retenir pour un outil : `[]` pour un gratuit, ses prix de licence pour
 * un payant achetable, `undefined` si l'outil ne doit pas être montré (payant
 * sans vente ouverte, sans identifiant Stripe, sans édition ou sans prix).
 */
export function resolvePrices(
  product: Pick<CatalogProductInput, "access" | "stripe_product_id" | "edition">,
  priceMap: Map<string, LicencePrice[]>,
  { shopEnabled }: CatalogOptions,
): LicencePrice[] | undefined {
  if (mapAccess(product.access) === "free") return [];
  if (!shopEnabled || !product.stripe_product_id || !product.edition?.trim()) return undefined;
  const prices = priceMap.get(product.stripe_product_id);
  return prices?.length ? prices : undefined;
}

/**
 * Merge Directus + Stripe : ne garde que les outils publiés, dotés d'un fichier
 * et disponibles (gratuits, ou payants achetables). L'ordre Directus est préservé.
 */
export function mergeCatalog(
  products: CatalogProductInput[],
  priceMap: Map<string, LicencePrice[]>,
  assetBase: string,
  options: CatalogOptions,
): ShopProduct[] {
  const catalog: ShopProduct[] = [];
  for (const p of products) {
    if (p.status !== "published") continue; // défense (le token ne voit que published)
    const file = mapProductFile(p.download_file);
    if (!file) continue; // rien à remettre → rien à montrer
    const prices = resolvePrices(p, priceMap, options);
    if (prices === undefined) continue;
    const price = cheapest(prices);
    catalog.push({
      id: p.id,
      slug: p.slug,
      name: p.name ?? "",
      tagline: p.tagline,
      description: p.description,
      images: productImages(p.images, assetBase),
      audience: p.audience,
      featured: p.featured,
      access: mapAccess(p.access),
      family: mapFamily(p.family),
      // Format et poids seulement : l'identifiant du fichier reste au serveur.
      file: { format: file.format, size: file.size },
      stripeProductId: price ? p.stripe_product_id : null,
      edition: price ? (p.edition?.trim() ?? null) : null,
      prices,
      priceId: price?.priceId ?? null,
      unitAmount: price?.unitAmount ?? null,
      currency: price?.currency ?? null,
    });
  }
  return catalog;
}

interface SaleSettings {
  shop_enabled?: boolean | null;
  cgv_pdf?: unknown;
  cgv_version?: string | null;
}

/**
 * Vente ouverte = interrupteur coché ET CGV prêtes (PDF + version) : on ne vend
 * pas sans pouvoir prouver quelles CGV ont été acceptées (docs/05 §3).
 */
export function isSaleOpen(page: SaleSettings | null | undefined): boolean {
  return page?.shop_enabled === true && Boolean(page.cgv_pdf) && Boolean(page.cgv_version?.trim());
}

/** Version des CGV en vigueur, recopiée dans chaque commande (docs/05 §3). */
export async function readCgvVersion(): Promise<string | null> {
  const page = (await directusServer().request(
    readSingleton("shop_page", { fields: ["cgv_version"] }),
  )) as SaleSettings | null;
  return page?.cgv_version?.trim() || null;
}

/** La vente est-elle ouverte ? (`shop_page`, cf. `isSaleOpen`) */
export async function readShopEnabled(): Promise<boolean> {
  const page = await directusServer().request(
    readSingleton("shop_page", { fields: ["shop_enabled", "cgv_pdf", "cgv_version"] }),
  );
  return isSaleOpen(page as SaleSettings);
}

/**
 * Prix Stripe actifs, demandés SEULEMENT s'il y a quelque chose à vendre : les
 * ressources gratuites doivent s'afficher sans clé Stripe, et une panne Stripe
 * ne doit pas les faire disparaître (les payants, eux, sont alors masqués).
 */
export async function activePricesIfNeeded(
  products: Pick<CatalogProductInput, "access" | "stripe_product_id">[],
  shopEnabled: boolean,
): Promise<Map<string, LicencePrice[]>> {
  const sells = products.some((p) => mapAccess(p.access) === "paid" && p.stripe_product_id);
  if (!shopEnabled || !sells) return new Map();
  try {
    const prices = await stripe().prices.list({
      active: true,
      limit: 100,
      expand: ["data.product"],
    });
    return buildPriceMap(prices.data);
  } catch (err) {
    console.error("[laboratoire] prix Stripe indisponibles, produits payants masqués :", err);
    return new Map();
  }
}

/** Charge et merge le catalogue (Directus published + prix Stripe si vente ouverte). */
export async function loadCatalog(): Promise<ShopProduct[]> {
  const [raw, shopEnabled] = await Promise.all([
    directusServer().request(
      readItems("products", {
        filter: { status: { _eq: "published" } },
        fields: [
          "id",
          "slug",
          "name",
          "tagline",
          "description",
          "audience",
          "featured",
          "stripe_product_id",
          "status",
          "edition",
          PRODUCT_IMAGE_FIELDS,
          ...LAB_PRODUCT_FIELDS,
        ],
        sort: ["sort"],
        limit: -1,
      }),
    ),
    readShopEnabled(),
  ]);
  const products = raw as unknown as CatalogProductInput[];
  const priceMap = await activePricesIfNeeded(products, shopEnabled);
  const assetBase = useRuntimeConfig().public.directusPublicUrl;
  return mergeCatalog(products, priceMap, assetBase, { shopEnabled });
}
