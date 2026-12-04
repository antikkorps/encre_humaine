// @vitest-environment node
//
// Ce que `reconcile` réécrit sur une instance existante (relecture du
// 2026-12-04) : rien d'autre que ce qui diffère, et rien du tout au second
// passage, quelle que soit la forme « vide » que Directus renvoie.
import { collectionMetaPatch, fileDisplayPatch } from "@encre/directus/meta-patch";
import { describe, expect, it } from "vitest";

describe("collectionMetaPatch", () => {
  const families = { note: "Note du code", icon: "category", displayTemplate: "{{title}}" };

  it("pose le gabarit d'affichage manquant", () => {
    expect(collectionMetaPatch({ display_template: null }, families)).toEqual({
      display_template: "{{title}}",
    });
  });

  it("sans `label`, ne touche ni à la note ni à l'icône réglées dans l'admin", () => {
    const current = { note: "Note de l'éditrice", icon: "star", display_template: "{{title}}" };
    expect(collectionMetaPatch(current, families)).toEqual({});
  });

  it("avec un `label`, réaligne toujours la note", () => {
    const def = {
      ...families,
      label: { name: "Familles", singular: "famille", plural: "familles" },
    };
    const patch = collectionMetaPatch({ note: "Autre", display_template: "{{title}}" }, def);
    expect(patch.note).toBe("Note du code");
  });
});

describe("fileDisplayPatch", () => {
  const fileWant = {
    display: "related-values",
    display_options: { template: "{{filename_download}}" },
  };

  it("pose l'affichage du nom de fichier", () => {
    expect(fileDisplayPatch({ display: null, display_options: null }, fileWant)).toEqual(fileWant);
  });

  it("ne repatche pas une image dont Directus renvoie des options vides", () => {
    const want = { display: "image" };
    expect(fileDisplayPatch({ display: "image", display_options: {} }, want)).toEqual({});
    expect(fileDisplayPatch({ display: "image", display_options: null }, want)).toEqual({});
  });

  it("garde les options posées à la main en ajoutant le gabarit", () => {
    const current = { display: "related-values", display_options: { other: 1 } };
    expect(fileDisplayPatch(current, fileWant)).toEqual({
      display: "related-values",
      display_options: { other: 1, template: "{{filename_download}}" },
    });
  });

  it("ne repatche pas quand tout est déjà en place", () => {
    const current = {
      display: "related-values",
      display_options: { other: 1, template: "{{filename_download}}" },
    };
    expect(fileDisplayPatch(current, fileWant)).toEqual({});
  });
});
