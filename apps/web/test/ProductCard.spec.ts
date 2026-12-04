// Carte d'un outil du Laboratoire — le visuel n'est jamais rogné (souvent un
// bandeau à texte) ; son cadrage suit son ratio natif (utils/image-frame.ts).
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import ProductCard from "~/components/ProductCard.vue";

const mountCard = (width: number, height: number) =>
  mountSuspended(ProductCard, {
    props: {
      product: {
        name: "GEPP",
        slug: "gepp",
        image: { url: "https://cms.example.fr/assets/b", alt: "", width, height },
      },
    },
  });

describe("ProductCard", () => {
  it("pose un bandeau en pleine largeur, à son ratio, sans cadre", async () => {
    const img = (await mountCard(2400, 800)).find("img");
    expect(img.attributes("src")).not.toContain("fit=cover");
    expect(img.attributes("class")).not.toMatch(/aspect-|object-cover/);
    expect(Number(img.attributes("height")) / Number(img.attributes("width"))).toBeCloseTo(
      1 / 3,
      2,
    );
  });

  it("pose une couverture portrait entière dans le cadre 4:3", async () => {
    const img = (await mountCard(1240, 1754)).find("img");
    expect(img.attributes("src")).not.toContain("fit=cover");
    expect(img.classes()).toContain("object-contain");
    expect(img.classes()).toContain("aspect-[4/3]");
  });
});
