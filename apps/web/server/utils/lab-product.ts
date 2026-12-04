/**
 * Briques communes aux outils du Laboratoire — docs/05-shop.md §3, §13.
 * Pures (testables hors Nitro). L'identifiant du fichier (`ProductFileRef.id`)
 * ne doit JAMAIS partir vers le navigateur : seuls format et poids sont publics.
 */

/** Gratuit = contre un formulaire, sans Stripe ; payant = Stripe. */
export type ProductAccess = "free" | "paid";

/** Carte du Laboratoire où l'outil est rangé (`lab_families`). */
export interface ProductFamily {
  slug: string;
  title: string;
}

/** Ce que le site affiche du fichier (« PDF · 812 Ko »). */
export interface ProductFileInfo {
  format: string;
  /** Octets ; `null` si Directus ne le connaît pas. */
  size: number | null;
}

/** Fichier résolu côté serveur, pour le servir après le formulaire ou l'achat. */
export interface ProductFileRef extends ProductFileInfo {
  id: string;
  filename: string;
  type: string;
}

/**
 * Tout ce qui n'est pas explicitement « free » est payant : une valeur vide ou
 * inattendue ne doit jamais offrir un produit (docs/05 §3).
 */
export function mapAccess(raw: unknown): ProductAccess {
  return raw === "free" ? "free" : "paid";
}

const FORMAT_BY_TYPE: Record<string, string> = {
  "application/pdf": "PDF",
  "application/zip": "ZIP",
  "application/x-zip-compressed": "ZIP",
};

function fileFormat(type: string, filename: string): string {
  const known = FORMAT_BY_TYPE[type];
  if (known) return known;
  const extension = filename.includes(".") ? (filename.split(".").pop() ?? "") : "";
  return extension ? extension.toUpperCase() : "Fichier";
}

/** Champ `download_file` expansé → fichier ; un simple identifiant ne suffit pas. */
export function mapProductFile(raw: unknown): ProductFileRef | null {
  if (!raw || typeof raw !== "object") return null;
  const file = raw as Record<string, unknown>;
  if (typeof file.id !== "string" || file.id === "") return null;
  const type = typeof file.type === "string" ? file.type : "";
  const filename = typeof file.filename_download === "string" ? file.filename_download : "";
  // Directus renvoie `filesize` en chaîne (bigint).
  const size = Number(file.filesize);
  return {
    id: file.id,
    type,
    filename,
    format: fileFormat(type, filename),
    size: Number.isFinite(size) && size > 0 ? size : null,
  };
}

/** Famille expansée → `{ slug, title }` ; `null` si absente ou non publiée. */
export function mapFamily(raw: unknown): ProductFamily | null {
  if (!raw || typeof raw !== "object") return null;
  const family = raw as Record<string, unknown>;
  if (typeof family.slug !== "string" || family.slug === "") return null;
  return { slug: family.slug, title: typeof family.title === "string" ? family.title : "" };
}

/** Sous-champs à demander à Directus pour un outil (catalogue comme fiche). */
export const LAB_PRODUCT_FIELDS = [
  "access",
  { family: ["slug", "title"] },
  { download_file: ["id", "type", "filesize", "filename_download"] },
] as const;
