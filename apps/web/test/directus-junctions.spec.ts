// @vitest-environment node
//
// Tables de jonction (galeries de fichiers) : le nom qui reçoit les droits de
// l'éditrice doit être celui de la table réellement créée. Un écart ne casse
// rien au bootstrap, mais l'admin affiche « la relation n'est pas correctement
// configurée ou vous n'avez pas l'autorisation d'y accéder » dès qu'Éléonore
// ouvre le champ (galerie « images » des outils du Laboratoire, 2026-12-04).
import { allCollections, junctionCollections } from "@encre/directus/schema-def";
import { describe, expect, it } from "vitest";

describe("junctionCollections", () => {
  it("liste la table de la galerie des outils sous son vrai nom", () => {
    expect(junctionCollections).toContain("products_files");
    expect(junctionCollections).not.toContain("products_images");
  });

  it("couvre la table de chaque relation déclarée par un champ galerie", () => {
    for (const def of allCollections) {
      for (const spec of def.fields) {
        const relations = spec.junction?.(def.collection).relations ?? [];
        for (const relation of relations) {
          expect(junctionCollections).toContain(relation.collection);
        }
      }
    }
  });
});
