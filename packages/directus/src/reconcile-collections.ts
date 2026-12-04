// Nom, note, icône et gabarit d'affichage des COLLECTIONS déjà créées,
// resynchronisés depuis schema.ts.
// Le bootstrap est additif : une collection existante garde indéfiniment le nom
// que Directus a dérivé de sa clé technique (« Products », « Resources »), et sa
// note d'origine. Seules les collections qui déclarent un `label` ou un
// `displayTemplate` sont touchées.
import { get, patch } from "./api.ts";
import { allCollections, type CollectionDef } from "./schema.ts";

type Label = NonNullable<CollectionDef["label"]>;
type Translation = { language: string; translation: string; singular: string; plural: string };
type CollectionMeta = {
  meta: {
    note?: string | null;
    icon?: string | null;
    translations?: Translation[] | null;
    display_template?: string | null;
  };
};

/** Forme attendue par Directus pour le nom affiché d'une collection. */
export function collectionTranslations(label: Label): Translation[] {
  return [
    { language: "fr-FR", translation: label.name, singular: label.singular, plural: label.plural },
  ];
}

/** Ce qui diffère entre l'instance et schema.ts (vide = déjà à jour). */
export function collectionMetaPatch(
  current: CollectionMeta["meta"],
  def: Pick<CollectionDef, "label" | "note" | "icon" | "displayTemplate">,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (def.label) {
    const want = collectionTranslations(def.label);
    if (JSON.stringify(current.translations ?? []) !== JSON.stringify(want)) {
      out.translations = want;
    }
  }
  if (def.note !== undefined && (current.note ?? null) !== def.note) out.note = def.note;
  if (def.icon !== undefined && (current.icon ?? null) !== def.icon) out.icon = def.icon;
  if (def.displayTemplate && (current.display_template ?? null) !== def.displayTemplate) {
    out.display_template = def.displayTemplate;
  }
  return out;
}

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
