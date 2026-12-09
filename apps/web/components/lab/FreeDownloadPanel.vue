<script setup lang="ts">
// Ressource gratuite prête à télécharger — docs/05-shop.md §13.5. Le fichier ne
// part qu'au clic, par un formulaire POST natif (aucun JavaScript requis).
const props = defineProps<{
  token: string;
  download: {
    slug: string;
    expiresAt: string;
    emailSent: boolean;
    newsletterRequested: boolean;
    file: { format: string; size: number | null } | null;
  };
  /** Retour du bouton quand le fichier n'a pas pu être lu. */
  failed: boolean;
}>();
const track = useTrack();
const downloadFileLabel = computed(() => fileLabel(props.download.file));
const expiresLabel = computed(() => longDate(props.download.expiresAt) ?? "");
</script>

<template>
  <template v-if="download.file">
    <p v-if="failed" role="alert" class="mt-4 rounded-lg bg-orange-50 px-4 py-3 text-sm text-orange-700">
      Le fichier n'a pas pu être remis. Réessayez dans un instant.
    </p>
    <p class="mt-4 leading-relaxed text-ink/70">
      Votre ressource est prête.
      <template v-if="download.emailSent">
        Nous vous l'avons aussi envoyée par e-mail : pensez à regarder dans vos indésirables si
        vous ne la voyez pas.
      </template>
    </p>
    <form
      :action="`/api/lab/download/${token}`"
      method="post"
      class="mt-8"
      @submit="track('lab-download', { slug: download.slug })"
    >
      <LabDownloadButton :file-label="downloadFileLabel" />
    </form>
    <p class="mt-4 text-sm text-ink/55">Lien valable jusqu'au {{ expiresLabel }}.</p>
    <p
      v-if="download.newsletterRequested"
      class="mt-6 rounded-2xl bg-teal-50 px-5 py-4 text-sm leading-relaxed text-ink/80"
    >
      <template v-if="download.emailSent">
        Vous avez demandé à recevoir Les Tentacules : confirmez votre inscription avec le second
        bouton du mail que nous venons de vous envoyer.
      </template>
      <template v-else>
        Pour recevoir Les Tentacules,
        <NuxtLink to="/ressources#newsletter" class="font-medium underline underline-offset-2">
          inscrivez-vous ici
        </NuxtLink>
        : votre demande n'a pas pu être envoyée par e-mail cette fois.
      </template>
    </p>
  </template>
  <p v-else class="mt-4 leading-relaxed text-ink/70">
    Cette ressource n'est plus proposée pour le moment.
  </p>
</template>
