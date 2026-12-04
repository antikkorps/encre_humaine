// Nom, note, icône et gabarit d'affichage des COLLECTIONS déjà créées,
// resynchronisés depuis schema.ts.
// Le bootstrap est additif : une collection existante garde indéfiniment le nom
// que Directus a dérivé de sa clé technique (« Products », « Resources »), et sa
// note d'origine. Seules les collections qui déclarent un `label` ou un
// `displayTemplate` sont touchées.
import { get, patch } from "./api.ts";
import { type CollectionMetaState, collectionMetaPatch } from "./meta-patch.ts";
import { allCollections } from "./schema.ts";

type CollectionMeta = { meta: CollectionMetaState };

export async function reconcileCollectionLabels(): Promise<void> {
  let changed = 0;
  for (const def of allCollections.filter((d) => d.label || d.displayTemplate)) {
    const current = await get<CollectionMeta>(`/collections/${def.collection}`);
    const meta = collectionMetaPatch(current.meta, def);
    if (!Object.keys(meta).length) continue;
    await patch(`/collections/${def.collection}`, { meta });
    console.log(`~ ${def.collection} : ${Object.keys(meta).join(" + ")} à jour`);
    changed++;
  }
  if (!changed) console.log("= collections : noms, notes et gabarits déjà alignés sur schema.ts");
}
