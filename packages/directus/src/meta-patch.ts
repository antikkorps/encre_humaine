// Calcul de ce que `reconcile` doit réécrire, sans appel réseau : testable seul
// (api.ts exige les variables d'environnement dès l'import).
import type { CollectionDef } from "./schema.ts";

type Label = NonNullable<CollectionDef["label"]>;
type Translation = { language: string; translation: string; singular: string; plural: string };

export type CollectionMetaState = {
  note?: string | null;
  icon?: string | null;
  translations?: Translation[] | null;
  display_template?: string | null;
};

/** Forme attendue par Directus pour le nom affiché d'une collection. */
export function collectionTranslations(label: Label): Translation[] {
  return [
    { language: "fr-FR", translation: label.name, singular: label.singular, plural: label.plural },
  ];
}

/**
 * Ce qui diffère entre l'instance et schema.ts (vide = déjà à jour). Note et
 * icône ne sont réalignées que pour une collection qui déclare un `label` : une
 * collection traitée pour son seul gabarit garde celles réglées dans l'admin.
 */
export function collectionMetaPatch(
  current: CollectionMetaState,
  def: Pick<CollectionDef, "label" | "note" | "icon" | "displayTemplate">,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (def.label) {
    const want = collectionTranslations(def.label);
    if (JSON.stringify(current.translations ?? []) !== JSON.stringify(want)) {
      out.translations = want;
    }
    if (def.note !== undefined && (current.note ?? null) !== def.note) out.note = def.note;
    if (def.icon !== undefined && (current.icon ?? null) !== def.icon) out.icon = def.icon;
  }
  if (def.displayTemplate && (current.display_template ?? null) !== def.displayTemplate) {
    out.display_template = def.displayTemplate;
  }
  return out;
}

export type DisplayState = {
  display?: string | null;
  display_options?: Record<string, unknown> | null;
};

/**
 * Affichage d'un champ fichier (vide = déjà à jour). Seules les options que
 * schema.ts déclare sont comparées et posées : `null` et `{}` renvoyés par
 * Directus valent « rien », et une option réglée à la main est conservée.
 */
export function fileDisplayPatch(current: DisplayState, want: DisplayState): DisplayState {
  const currentOptions = current.display_options ?? {};
  const wantOptions = want.display_options ?? {};
  const sameDisplay = (current.display ?? null) === (want.display ?? null);
  const sameOptions = Object.entries(wantOptions).every(
    ([key, value]) => JSON.stringify(currentOptions[key]) === JSON.stringify(value),
  );
  if (sameDisplay && sameOptions) return {};
  return {
    display: want.display ?? null,
    ...(sameOptions ? {} : { display_options: { ...currentOptions, ...wantOptions } }),
  };
}
