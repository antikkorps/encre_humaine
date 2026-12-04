import { serverDb } from "~~/server/utils/db";
import { anonymizeOldDownloads } from "~~/server/utils/free-download";

/**
 * Tâche planifiée — anonymisation RGPD des téléchargements gratuits : e-mail et
 * prénom effacés après 12 mois, 3 ans si la personne a accepté d'être
 * recontactée (docs/05-shop.md §13.8). Programmée via `nitro.scheduledTasks`.
 */
export default defineTask({
  meta: {
    name: "lab:anonymize",
    description: "Anonymisation des téléchargements gratuits au-delà de la rétention (RGPD).",
  },
  async run() {
    const anonymized = await anonymizeOldDownloads(serverDb());
    console.info(`[lab:anonymize] ${anonymized} téléchargement(s) anonymisé(s).`);
    return { result: { anonymized } };
  },
});
