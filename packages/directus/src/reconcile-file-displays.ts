// Affichage des champs fichier DÉJÀ créés (colonne des listes), resynchronisé
// depuis schema.ts. Le bootstrap est additif : un champ fichier existant garde
// l'affichage par défaut, c'est-à-dire l'identifiant technique du fichier.
import { get, patch } from "./api.ts";
import { type DisplayState, fileDisplayPatch } from "./meta-patch.ts";
import { allCollections } from "./schema.ts";

export async function reconcileFileDisplays(): Promise<void> {
  let changed = 0;
  for (const def of allCollections) {
    for (const spec of def.fields) {
      const want = spec.meta as DisplayState & { special?: string[] };
      if (!want.special?.includes("file") || !want.display) continue;
      const path = `/fields/${def.collection}/${spec.field}`;
      const current = await get<{ meta: DisplayState }>(path);
      const meta = fileDisplayPatch(current.meta, want);
      if (!Object.keys(meta).length) continue;
      await patch(path, { meta });
      console.log(`~ ${def.collection}.${spec.field} : affichage en liste à jour`);
      changed++;
    }
  }
  if (!changed) console.log("= champs fichier : affichage déjà aligné sur schema.ts");
}
