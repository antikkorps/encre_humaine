<script setup lang="ts">
// Fichier acheté — docs/05-shop.md §6, docs/06 §téléchargement. Un seul
// téléchargement, partagé entre le lien du mail et la page de confirmation.
// Afficher ce panneau ne consomme rien : seul le bouton (POST) prend l'essai.
// Le lien se relance 15 minutes après le premier téléchargement (§6, grâce).
const props = defineProps<{
  download: {
    expiresAt: string;
    usable: boolean;
    deliveredAt: string | null;
    file: { format: string; size: number | null } | null;
  };
  /** Adresse du formulaire (lien du mail ou session de la confirmation). */
  action: string;
  /** Raison renvoyée par le bouton (`unreadable`, `used`, `missing`), sinon vide. */
  error: string;
  /** Sur la confirmation, on prévient que le lien du mail sera utilisé. */
  fromConfirmation?: boolean;
}>();
const downloadFileLabel = computed(() => fileLabel(props.download.file));
</script>

<template>
  <div v-if="download.file && download.usable">
    <p
      v-if="error === 'unreadable'"
      role="alert"
      class="mt-4 rounded-lg bg-orange-50 px-4 py-3 text-sm text-orange-700"
    >
      Le fichier n'a pas pu être remis et votre téléchargement n'a pas été décompté. Réessayez dans
      un instant.
    </p>
    <p class="mt-4 rounded-2xl bg-teal-50 px-5 py-4 leading-relaxed text-ink/80">
      <strong>Un seul téléchargement :</strong> enregistrez le fichier sur votre ordinateur.
      <template v-if="fromConfirmation">
        Télécharger ici utilise le lien reçu par e-mail.
      </template>
      Si le téléchargement échoue, vous pouvez le relancer pendant 15 minutes.
    </p>
    <form :action="action" method="post" class="mt-8">
      <LabDownloadButton :file-label="downloadFileLabel" />
    </form>
    <p class="mt-4 text-sm text-ink/55">
      Lien valable jusqu'au {{ longDate(download.expiresAt) }}.
    </p>
  </div>
  <div v-else role="status" class="mt-4 leading-relaxed text-ink/70">
    <p v-if="!download.file">Ce document n'est plus proposé en ligne pour le moment.</p>
    <p v-else-if="download.deliveredAt">
      Ce fichier a déjà été téléchargé le {{ longDate(download.deliveredAt) }}.
    </p>
    <p v-else>Ce lien de téléchargement n'est plus valable.</p>
    <p class="mt-2">
      Besoin du fichier ?
      <NuxtLink to="/contact" class="font-medium text-teal-700 underline underline-offset-2">
        Écrivez à Éléonore
      </NuxtLink>
      : elle vous renverra un lien.
    </p>
  </div>
</template>
