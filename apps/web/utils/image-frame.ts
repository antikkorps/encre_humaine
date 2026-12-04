/**
 * Cadrage d'un visuel selon son ratio natif. Aucun visuel n'est jamais rogné
 * (ce sont souvent des bandeaux ou des couvertures à texte) ; seul change la
 * façon de le poser : un bandeau prend toute la largeur, une couverture portrait
 * se pose sur un fond, hauteur plafonnée, pour ne pas manger la page.
 */
export type ImageFrame = "banner" | "landscape" | "portrait";

/** Au-delà de ce ratio largeur/hauteur, un cadre 4:3 laisserait surtout du vide. */
const BANNER_RATIO = 1.6;
/** Tolérance : une image « presque carrée » se pose comme une photo. */
const PORTRAIT_RATIO = 0.95;

export function imageFrame(size: { width: number | null; height: number | null }): ImageFrame {
  const { width, height } = size;
  if (!width || !height) return "landscape";
  const ratio = width / height;
  if (ratio >= BANNER_RATIO) return "banner";
  return ratio < PORTRAIT_RATIO ? "portrait" : "landscape";
}

/** width/height à passer à l'image (place réservée, zéro CLS), au ratio natif. */
export function naturalSize(
  size: { width: number | null; height: number | null },
  width: number,
): { width: number; height: number } {
  const ratio = size.width && size.height ? size.height / size.width : 0.75;
  return { width, height: Math.round(width * ratio) };
}
