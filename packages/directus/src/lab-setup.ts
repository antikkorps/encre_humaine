// Mise en place du Laboratoire « ressources gratuites » (docs/05-shop.md §13).
//
//   pnpm --filter @encre/directus lab:setup            (aperçu, n'écrit rien)
//   pnpm --filter @encre/directus lab:setup -- --apply (applique)
//
// À lancer APRÈS `bootstrap` (qui crée la collection `lab_families` et les champs
// des produits). Deux rattrapages que le bootstrap, additif, ne sait pas faire :
//   1. `products.stripe_product_id` devient facultatif (un gratuit n'en a pas) ;
//   2. les cartes du répéteur `shop_page.catalog_items` sont recopiées dans
//      `lab_families`, où un produit peut enfin s'y rattacher.
// Idempotent : rien n'est recopié si la collection contient déjà des familles,
// et le répéteur d'origine n'est jamais modifié (il reste le repli du site).

import { pathToFileURL } from "node:url";
import { get, patch, post } from "./api.ts";

type Options = { apply: boolean; act: (msg: string) => void };
type CatalogItem = { icon?: string; title?: string; body?: string; status?: string };
type FieldInfo = { meta: { required?: boolean } | null; schema: { is_nullable?: boolean } | null };

/** « Guides & méthodes » → « guides-methodes » (accents retirés, tirets). */
export function slugify(title: string): string {
  return title
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Répéteur → lignes de `lab_families`, dans l'ordre des cartes ; cartes sans titre ignorées. */
export function familiesFromCatalog(items: CatalogItem[]): Record<string, unknown>[] {
  return items
    .filter((item) => (item.title ?? "").trim() !== "")
    .map((item, i) => ({
      title: (item.title ?? "").trim(),
      slug: slugify(item.title ?? ""),
      icon: item.icon || null,
      body: item.body ?? null,
      availability: item.status ?? null,
      status: "published",
      sort: i + 1,
    }));
}

async function relaxStripeId({ apply, act }: Options): Promise<void> {
  const field = await get<FieldInfo>("/fields/products/stripe_product_id");
  if (!field.meta?.required && field.schema?.is_nullable !== false) {
    return console.log("= products.stripe_product_id : déjà facultatif");
  }
  act("products.stripe_product_id → facultatif");
  if (apply) {
    await patch("/fields/products/stripe_product_id", {
      meta: { required: false },
      schema: { is_nullable: true },
    });
  }
}

async function copyFamilies({ apply, act }: Options): Promise<void> {
  const existing = await get<{ id: string }[]>("/items/lab_families?limit=1&fields=id");
  if (existing.length) return console.log("= lab_families : déjà remplie, rien à recopier");
  const page = await get<{ catalog_items: CatalogItem[] | null }>(
    "/items/shop_page?fields=catalog_items",
  );
  const families = familiesFromCatalog(page.catalog_items ?? []);
  if (!families.length) return console.log("= shop_page.catalog_items : aucune carte à recopier");
  for (const family of families) {
    act(`lab_families + « ${family.title} » (${family.slug})`);
    if (apply) await post("/items/lab_families", family);
  }
}

async function main(): Promise<void> {
  const apply = process.argv.includes("--apply");
  const options: Options = {
    apply,
    act: (msg) => console.log(`${apply ? "+" : "(aperçu) +"} ${msg}`),
  };
  await relaxStripeId(options);
  await copyFamilies(options);
  console.log(
    apply ? "✓ Laboratoire prêt." : "Aperçu terminé — relancer avec `-- --apply` pour écrire.",
  );
}

// Exécuté seulement en ligne de commande : les fonctions pures restent importables.
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((err) => {
    console.error("\n✗ lab:setup échoué :\n", err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
