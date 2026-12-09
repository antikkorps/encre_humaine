// Fiche d'un outil du Laboratoire — docs/06-boutique.md. Retour d'Éléonore du
// 2026-12-04 : la description arrivait sous le formulaire, donc après la saisie
// de l'e-mail. Elle se lit désormais sous le visuel, à côté du formulaire, et
// AVANT lui dans l'ordre du document (lecteurs d'écran, mobile).
import { mountSuspended, registerEndpoint } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import ProductPage from "~/pages/laboratoire/[slug].vue";

const GEPP = {
  id: "1",
  slug: "gepp",
  name: "La GEPP en une page",
  tagline: "L'essentiel, sans jargon.",
  descriptionHtml: "<p>Ce que contient ce guide.</p>",
  gameDetails: [],
  images: [{ url: "https://cms.example.fr/assets/bandeau", alt: "", width: 2400, height: 800 }],
  audience: null,
  featured: false,
  access: "free",
  family: null,
  file: { format: "PDF", size: 1000 },
  priceId: null,
  unitAmount: null,
  currency: null,
  seo: { title: "GEPP", description: null, ogImage: null, noIndex: false },
};
registerEndpoint("/api/shop/products/gepp", () => GEPP);

const KIT = {
  ...GEPP,
  slug: "kit",
  name: "Le kit",
  access: "paid",
  edition: "Décembre 2026",
  tableOfContents: "1. Préparer\n2. Animer\n3. Conclure",
  prices: [
    { priceId: "price_ind", licence: "individuelle", unitAmount: 3900, currency: "eur" },
    { priceId: "price_eq", licence: "equipe", unitAmount: 8900, currency: "eur" },
  ],
  priceId: "price_ind",
  unitAmount: 3900,
  currency: "eur",
};
registerEndpoint("/api/shop/products/kit", () => KIT);

describe("fiche d'un outil du Laboratoire", () => {
  it("place la description sous le visuel, hors de la colonne du formulaire", async () => {
    const wrapper = await mountSuspended(ProductPage, { route: "/laboratoire/gepp" });
    const description = wrapper.find('[data-part="description"]');
    expect(description.text()).toContain("Ce que contient ce guide.");
    expect(wrapper.find('[data-part="visuel"] [data-part="description"]').exists()).toBe(true);
    expect(wrapper.find('[data-part="action"] [data-part="description"]').exists()).toBe(false);
  });

  it("fait lire le titre, puis la description, puis le formulaire", async () => {
    const wrapper = await mountSuspended(ProductPage, { route: "/laboratoire/gepp" });
    const html = wrapper.html();
    const title = html.indexOf("<h1");
    const description = html.indexOf("Ce que contient ce guide.");
    const form = html.indexOf("<form");
    expect(title).toBeGreaterThan(-1);
    expect(title).toBeLessThan(description);
    expect(description).toBeLessThan(form);
  });

  // Retour du 2026-12-04 : le cadre 4:3 en `cover` coupait titre et poulpe des
  // bandeaux d'Éléonore. Le visuel est servi entier, à son ratio natif.
  it("montre le visuel entier, sans le rogner", async () => {
    const wrapper = await mountSuspended(ProductPage, { route: "/laboratoire/gepp" });
    const img = wrapper.find('[data-part="visuel"] img');
    expect(img.attributes("src")).not.toContain("fit=cover");
    expect(img.classes()).not.toContain("object-cover");
    expect(img.attributes("class")).not.toMatch(/aspect-/);
    expect(Number(img.attributes("height")) / Number(img.attributes("width"))).toBeCloseTo(
      1 / 3,
      2,
    );
  });

  it("plafonne la hauteur d'une couverture portrait, entière", async () => {
    registerEndpoint("/api/shop/products/carnet", () => ({
      ...GEPP,
      slug: "carnet",
      images: [{ url: "https://cms.example.fr/assets/a4", alt: "", width: 1240, height: 1754 }],
    }));
    const wrapper = await mountSuspended(ProductPage, { route: "/laboratoire/carnet" });
    const img = wrapper.find('[data-part="visuel"] img');
    expect(img.attributes("src")).not.toContain("fit=cover");
    expect(img.attributes("class")).toMatch(/max-h-/);
    expect(img.classes()).not.toContain("object-cover");
  });

  it("outil payant : prix « à partir de », édition, sommaire et formulaire de licence", async () => {
    const wrapper = await mountSuspended(ProductPage, { route: "/laboratoire/kit" });
    const text = wrapper.text();
    expect(text).toContain("à partir de");
    expect(text).toContain("Édition : Décembre 2026");
    expect(wrapper.findAll('[data-part="sommaire"] li').map((li) => li.text())).toEqual([
      "1. Préparer",
      "2. Animer",
      "3. Conclure",
    ]);
    expect(wrapper.find('[data-part="action"] legend').text()).toBe("Licence");
    expect(text).not.toContain("Quantité");
  });
});
