import * as v from "valibot";

/**
 * Demande d'une ressource gratuite du Laboratoire — `POST /api/lab/free-download`
 * (docs/05-shop.md §13). Réutilisé client (formulaire) + serveur — DRY.
 * Seul l'e-mail est obligatoire : il sert à envoyer la ressource.
 */

/** « Vous êtes plutôt… » : miroir de l'enum Postgres `download_profile`. */
export const DOWNLOAD_PROFILES = ["leader_hr", "manager", "transition"] as const;
export type DownloadProfile = (typeof DOWNLOAD_PROFILES)[number];

/** Libellés partagés par le formulaire et la liste de l'admin. */
export const DOWNLOAD_PROFILE_LABELS: Record<DownloadProfile, string> = {
  leader_hr: "Dirigeant·e ou RH",
  manager: "Manager",
  transition: "En transition",
};

/** Un champ facultatif laissé vide par le formulaire vaut « non renseigné ». */
const blankToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

export const FreeDownloadSchema = v.object({
  slug: v.pipe(v.string(), v.regex(/^[a-z0-9][a-z0-9-]{0,119}$/)),
  email: v.pipe(
    v.string(),
    v.trim(),
    // Minuscules : une même boîte ne doit pas passer pour plusieurs adresses
    // (garde anti-inondation, liste de l'admin).
    v.toLowerCase(),
    v.email("Cette adresse e-mail semble invalide."),
    v.maxLength(254), // RFC 5321
  ),
  firstName: v.optional(
    v.pipe(
      v.unknown(),
      v.transform(blankToUndefined),
      v.optional(v.pipe(v.string(), v.trim(), v.maxLength(80, "Ce prénom est trop long."))),
    ),
  ),
  profile: v.optional(
    v.pipe(v.unknown(), v.transform(blankToUndefined), v.optional(v.picklist(DOWNLOAD_PROFILES))),
  ),
  newsletter: v.optional(v.boolean(), false),
  contactOk: v.optional(v.boolean(), false),
  sourcePage: v.optional(v.pipe(v.string(), v.maxLength(255))),
  turnstileToken: v.pipe(v.string(), v.nonEmpty()),
});
export type FreeDownloadPayload = v.InferOutput<typeof FreeDownloadSchema>;
