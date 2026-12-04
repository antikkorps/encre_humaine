// @vitest-environment node
//
// Une collection choisie depuis une autre (liste déroulante « Famille » d'un
// outil, témoignage d'une offre…) doit dire comment s'afficher. Sans gabarit,
// l'admin montre l'identifiant technique de l'élément : Éléonore choisissait
// la famille d'un outil parmi des suites de chiffres et de lettres (2026-12-04).
import { allCollections } from "@encre/directus/schema-def";
import { describe, expect, it } from "vitest";

const byName = new Map(allCollections.map((def) => [def.collection, def]));

/** Collections visées par une relation « un parmi plusieurs », fichiers exclus. */
const relatedCollections = new Set(
  allCollections.flatMap((def) =>
    def.fields.flatMap((spec) => {
      const related = spec.relation?.(def.collection).related_collection;
      return typeof related === "string" && byName.has(related) ? [related] : [];
    }),
  ),
);

describe("gabarit d'affichage des collections liées", () => {
  it("les familles du Laboratoire s'affichent par leur titre", () => {
    expect(relatedCollections).toContain("lab_families");
    expect(byName.get("lab_families")?.displayTemplate).toBe("{{title}}");
  });

  it.each([...relatedCollections])("%s déclare un gabarit fait de ses propres champs", (name) => {
    const def = byName.get(name);
    const fields = new Set(def?.fields.map((spec) => spec.field));
    const used = [...(def?.displayTemplate ?? "").matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map(
      (m) => m[1],
    );
    expect(used.length).toBeGreaterThan(0);
    for (const field of used) expect(fields).toContain(field);
  });
});

// Même symptôme dans les listes : la colonne d'un champ fichier (« download
// file » d'un outil) montrait l'identifiant du fichier au lieu de son nom.
describe("affichage des champs fichier dans les listes", () => {
  const fileFields = allCollections.flatMap((def) =>
    def.fields
      .filter((spec) => (spec.meta.special as string[] | undefined)?.includes("file"))
      .map((spec) => ({ id: `${def.collection}.${spec.field}`, meta: spec.meta })),
  );

  it("le fichier d'un outil s'affiche par son nom", () => {
    const meta = fileFields.find((f) => f.id === "products.download_file")?.meta;
    expect(meta?.display).toBe("related-values");
    expect(meta?.display_options).toEqual({ template: "{{filename_download}}" });
  });

  it("aucun champ fichier ou image ne reste sans affichage", () => {
    expect(fileFields.length).toBeGreaterThan(0);
    for (const field of fileFields) {
      expect(field.meta.display, field.id).toBeTruthy();
    }
  });
});
