// @vitest-environment node
//
// Ressources gratuites dans le catalogue du Laboratoire — docs/05-shop.md §4, §13.
// Un gratuit se montre sans Stripe et sans vente ouverte ; un payant jamais sans
// les deux ; l'identifiant du fichier ne sort jamais du serveur.
import { describe, expect, it } from "vitest";
import { mapProductFile } from "../server/utils/lab-product";
import { type CatalogProductInput, mergeCatalog } from "../server/utils/shop";
import { fileLabel, formatFileSize } from "../utils/file-size";

const ASSET_BASE = "https://cms.example.fr";
const FILE = {
  id: "file-uuid",
  type: "application/pdf",
  filesize: "831488",
  filename_download: "GEPP.pdf",
};
const PRICES = new Map([
  [
    "prod_1",
    [{ priceId: "p_ok", licence: "individuelle" as const, unitAmount: 2900, currency: "eur" }],
  ],
]);

function product(over: Partial<CatalogProductInput>): CatalogProductInput {
  return {
    id: "d1",
    slug: "gepp-en-une-page",
    name: "La GEPP en une page",
    tagline: null,
    description: null,
    audience: null,
    featured: false,
    stripe_product_id: null,
    status: "published",
    access: "free",
    family: { slug: "guides-methodes", title: "Guides & méthodes" },
    download_file: FILE,
    ...over,
  };
}

describe("mergeCatalog — ressources gratuites", () => {
  it("expose un gratuit sans Stripe, même vente fermée", () => {
    const out = mergeCatalog([product({})], new Map(), ASSET_BASE, { shopEnabled: false });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      access: "free",
      priceId: null,
      unitAmount: null,
      family: { slug: "guides-methodes", title: "Guides & méthodes" },
      file: { format: "PDF", size: 831488 },
    });
  });

  it("ne laisse jamais sortir l'identifiant du fichier", () => {
    const out = mergeCatalog([product({})], new Map(), ASSET_BASE, { shopEnabled: false });
    expect(JSON.stringify(out)).not.toContain("file-uuid");
  });

  it("masque un outil sans fichier, gratuit ou payant", () => {
    const paid = product({ access: "paid", stripe_product_id: "prod_1", download_file: null });
    const free = product({ download_file: null });
    expect(mergeCatalog([free, paid], PRICES, ASSET_BASE, { shopEnabled: true })).toEqual([]);
  });

  it("masque un payant tant que la vente est fermée, l'expose ensuite avec son prix", () => {
    const paid = product({
      slug: "jeu",
      access: "paid",
      stripe_product_id: "prod_1",
      edition: "2026",
    });
    expect(mergeCatalog([paid], PRICES, ASSET_BASE, { shopEnabled: false })).toEqual([]);
    const [open] = mergeCatalog([paid], PRICES, ASSET_BASE, { shopEnabled: true });
    expect(open).toMatchObject({ access: "paid", priceId: "p_ok", unitAmount: 2900 });
  });

  it("un payant sans identifiant Stripe ne devient jamais gratuit", () => {
    const orphan = product({ access: "paid", stripe_product_id: null });
    expect(mergeCatalog([orphan], PRICES, ASSET_BASE, { shopEnabled: true })).toEqual([]);
    // Valeur inattendue du champ (ancienne ligne, saisie hors menu) → traitée comme payante.
    const odd = product({ access: "gratis" });
    expect(mergeCatalog([odd], PRICES, ASSET_BASE, { shopEnabled: true })).toEqual([]);
  });
});

describe("mapProductFile / formatFileSize", () => {
  it("lit format et poids sur le fichier ; un identifiant seul ne suffit pas", () => {
    expect(mapProductFile(FILE)).toMatchObject({ id: "file-uuid", format: "PDF", size: 831488 });
    expect(mapProductFile({ ...FILE, type: "application/zip" })?.format).toBe("ZIP");
    expect(
      mapProductFile({ ...FILE, type: "application/octet-stream", filename_download: "kit.xlsx" })
        ?.format,
    ).toBe("XLSX");
    expect(mapProductFile("file-uuid")).toBeNull();
    expect(mapProductFile(null)).toBeNull();
  });

  it("affiche le poids en Ko puis en Mo, à la française", () => {
    expect(formatFileSize(831488)).toBe("812 Ko");
    expect(formatFileSize(1_572_864)).toBe("1,5 Mo");
    expect(formatFileSize(null)).toBe("");
  });

  it("compose le libellé « format · poids », sans point orphelin si le poids manque", () => {
    expect(fileLabel({ format: "PDF", size: 831488 })).toBe("PDF · 812 Ko");
    expect(fileLabel({ format: "ZIP", size: null })).toBe("ZIP");
    expect(fileLabel(null)).toBe("");
  });
});
