// @vitest-environment node
//
// Merge catalogue boutique — docs/05-shop.md §2, §8.1-8.2.
// Vérifie qu'on n'expose QUE les produits présents et actifs des deux côtés
// (Directus published + prix Stripe actif), sans jamais de prix en dur.
import type Stripe from "stripe";
import { describe, expect, it } from "vitest";
import { type CatalogProductInput, isSaleOpen, mergeCatalog } from "../server/utils/shop";
import {
  mapGameDetails,
  mapProductDetail,
  type ProductDetailInput,
} from "../server/utils/shop-detail";
import { buildPriceMap } from "../server/utils/shop-prices";

const ASSET_BASE = "https://cms.example.fr";
// Ces cas portent sur la VENTE : vente ouverte, outils payants dotés d'un fichier.
// Les ressources gratuites ont leur suite (lab-product.spec.ts).
const OPEN = { shopEnabled: true };
const FILE = {
  id: "f-zip",
  type: "application/zip",
  filesize: "812000",
  filename_download: "jeu.zip",
};
const FILE_INFO = { format: "ZIP", size: 812000 };

function price(p: {
  id?: string;
  active?: boolean;
  unit_amount?: number;
  metadata?: Record<string, string>;
  product: unknown;
}): Stripe.Price {
  return {
    active: true,
    unit_amount: 2900,
    currency: "eur",
    id: "price_x",
    metadata: { licence: "individuelle" },
    ...p,
  } as unknown as Stripe.Price;
}

function product(over: Partial<CatalogProductInput>): CatalogProductInput {
  return {
    id: "d1",
    slug: "jeu",
    name: "Jeu",
    tagline: null,
    description: null,
    audience: null,
    featured: false,
    stripe_product_id: "prod_1",
    status: "published",
    access: "paid",
    download_file: FILE,
    edition: "Décembre 2026",
    ...over,
  };
}

describe("buildPriceMap", () => {
  it("ignore prix inactifs, produits archivés/supprimés et prix non étendus", () => {
    const map = buildPriceMap([
      price({ id: "p_ok", product: { id: "prod_1", active: true } }),
      price({ id: "p_inactive", active: false, product: { id: "prod_2", active: true } }),
      price({ id: "p_archived", product: { id: "prod_3", active: false } }),
      price({ id: "p_deleted", product: { id: "prod_4", deleted: true } }),
      price({ id: "p_string", product: "prod_5" }),
    ]);
    expect([...map.keys()]).toEqual(["prod_1"]);
    expect(map.get("prod_1")).toEqual([
      { priceId: "p_ok", licence: "individuelle", unitAmount: 2900, currency: "eur" },
    ]);
  });

  it("un prix par licence, dans l'ordre individuelle → équipe → entreprise (docs/05 §2)", () => {
    const prod = { id: "prod_1", active: true };
    const map = buildPriceMap([
      price({
        id: "p_ent",
        unit_amount: 19900,
        metadata: { licence: "entreprise" },
        product: prod,
      }),
      price({
        id: "p_ind",
        unit_amount: 3900,
        metadata: { licence: "individuelle" },
        product: prod,
      }),
      price({ id: "p_eq", unit_amount: 8900, metadata: { licence: "equipe" }, product: prod }),
    ]);
    expect(map.get("prod_1")?.map((p) => p.priceId)).toEqual(["p_ind", "p_eq", "p_ent"]);
  });

  it("ignore un prix sans licence valide et une licence en double (ambiguë)", () => {
    const prod = { id: "prod_1", active: true };
    const map = buildPriceMap([
      price({ id: "p_none", metadata: {}, product: prod }),
      price({ id: "p_odd", metadata: { licence: "famille" }, product: prod }),
      price({ id: "p_eq1", metadata: { licence: "equipe" }, product: prod }),
      price({ id: "p_eq2", metadata: { licence: "equipe" }, product: prod }),
      price({ id: "p_ind", metadata: { licence: "individuelle" }, product: prod }),
    ]);
    expect(map.get("prod_1")?.map((p) => p.priceId)).toEqual(["p_ind"]);
  });
});

describe("isSaleOpen", () => {
  it("vente ouverte seulement avec le PDF et la version des CGV (docs/05 §3)", () => {
    const ready = { shop_enabled: true, cgv_pdf: "f-cgv", cgv_version: "1.1" };
    expect(isSaleOpen(ready)).toBe(true);
    expect(isSaleOpen({ ...ready, shop_enabled: false })).toBe(false);
    expect(isSaleOpen({ ...ready, cgv_pdf: null })).toBe(false);
    expect(isSaleOpen({ ...ready, cgv_version: "  " })).toBe(false);
    expect(isSaleOpen(null)).toBe(false);
  });
});

describe("mergeCatalog", () => {
  const priceMap = buildPriceMap([price({ id: "p_ok", product: { id: "prod_1", active: true } })]);

  it("expose un produit published avec prix actif (prix résolu depuis Stripe)", () => {
    const out = mergeCatalog([product({})], priceMap, ASSET_BASE, OPEN);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ slug: "jeu", priceId: "p_ok", unitAmount: 2900 });
  });

  it("expose toutes les licences et, pour la carte, le prix le plus bas", () => {
    const prod = { id: "prod_1", active: true };
    const map = buildPriceMap([
      price({ id: "p_eq", unit_amount: 8900, metadata: { licence: "equipe" }, product: prod }),
      price({
        id: "p_ind",
        unit_amount: 3900,
        metadata: { licence: "individuelle" },
        product: prod,
      }),
    ]);
    const [out] = mergeCatalog([product({})], map, ASSET_BASE, OPEN);
    expect(out?.prices.map((p) => p.licence)).toEqual(["individuelle", "equipe"]);
    expect(out).toMatchObject({ priceId: "p_ind", unitAmount: 3900, edition: "Décembre 2026" });
  });

  it("exclut un payant sans édition : la licence porte sur l'édition achetée", () => {
    expect(mergeCatalog([product({ edition: " " })], priceMap, ASSET_BASE, OPEN)).toEqual([]);
  });

  it("exclut un produit sans prix Stripe actif (non achetable)", () => {
    const out = mergeCatalog(
      [product({ stripe_product_id: "prod_absent" })],
      priceMap,
      ASSET_BASE,
      OPEN,
    );
    expect(out).toEqual([]);
  });

  it("exclut un produit non published (défense en profondeur)", () => {
    const out = mergeCatalog([product({ status: "draft" })], priceMap, ASSET_BASE, OPEN);
    expect(out).toEqual([]);
  });

  it("résout les images de la galerie en URLs d'assets", () => {
    const out = mergeCatalog(
      [product({ images: [{ directus_files_id: "file-abc" }, { directus_files_id: null }] })],
      priceMap,
      ASSET_BASE,
      OPEN,
    );
    expect(out[0]?.images.map((i) => i.url)).toEqual([`${ASSET_BASE}/assets/file-abc`]);
  });

  it("garde un visuel sans dimensions connues (id brut), ratio laissé à null", () => {
    const out = mergeCatalog(
      [product({ images: [{ directus_files_id: "file-raw" }] })],
      priceMap,
      ASSET_BASE,
      OPEN,
    );
    expect(out[0]?.images).toEqual([
      { url: `${ASSET_BASE}/assets/file-raw`, alt: "", width: null, height: null },
    ]);
  });

  // Les visuels d'Éléonore sont des bandeaux (≈ 3:1) : la fiche les montre ENTIERS,
  // il lui faut donc le ratio natif pour réserver la place sans rogner.
  it("expose les dimensions natives de chaque visuel", () => {
    const out = mergeCatalog(
      [product({ images: [{ directus_files_id: { id: "f1", width: 2400, height: 800 } }] })],
      priceMap,
      ASSET_BASE,
      OPEN,
    );
    expect(out[0]?.images[0]).toMatchObject({
      url: `${ASSET_BASE}/assets/f1`,
      width: 2400,
      height: 800,
    });
  });
});

// Sanitizer factice : marque le passage (et "" sur entrée vide, comme le vrai).
const wrap = (h?: string | null) => (h ? `clean(${h})` : "");

describe("mapGameDetails", () => {
  it("mappe label/value, filtre les entrées vides et le bruit", () => {
    expect(
      mapGameDetails([
        { label: "Joueurs", value: "3 à 6" },
        { label: "", value: "" },
        { label: "Durée" },
        "bruit",
      ]),
    ).toEqual([
      { label: "Joueurs", value: "3 à 6" },
      { label: "Durée", value: "" },
    ]);
  });

  it("renvoie [] hors tableau", () => {
    expect(mapGameDetails(null)).toEqual([]);
  });
});

describe("mapProductDetail", () => {
  const activePrice = [
    { priceId: "price_1", licence: "individuelle" as const, unitAmount: 2900, currency: "eur" },
  ];
  function detail(over: Partial<ProductDetailInput>): ProductDetailInput {
    return { ...product({}), ...over };
  }

  it("assainit la description, mappe game_details/images/prix et le SEO", () => {
    const d = mapProductDetail(
      detail({
        name: "Octopus Quest",
        tagline: "Un jeu coopératif.",
        description: "<p>Règles</p>",
        game_details: [{ label: "Joueurs", value: "3 à 6" }],
        images: [{ directus_files_id: "f1" }],
        table_of_contents: "1. Cadrer\n2. Agir",
        meta_title: "",
      }),
      activePrice,
      FILE_INFO,
      { brand_name: "L'Encre Humaine", default_meta_description: "Jeux." },
      ASSET_BASE,
      wrap,
    );
    expect(d).toMatchObject({
      name: "Octopus Quest",
      tagline: "Un jeu coopératif.",
      descriptionHtml: "clean(<p>Règles</p>)",
      gameDetails: [{ label: "Joueurs", value: "3 à 6" }],
      images: [{ url: `${ASSET_BASE}/assets/f1` }],
      priceId: "price_1",
      unitAmount: 2900,
      currency: "eur",
      prices: activePrice,
      edition: "Décembre 2026",
      tableOfContents: "1. Cadrer\n2. Agir",
    });
    expect(d.seo.title).toBe("L'Encre Humaine");
    expect(d.seo.description).toBe("Jeux.");
  });

  it("description vide → chaîne vide (section masquée côté page)", () => {
    expect(
      mapProductDetail(detail({}), activePrice, FILE_INFO, {}, ASSET_BASE, wrap).descriptionHtml,
    ).toBe("");
  });
});
