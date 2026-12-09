<script setup lang="ts">
// Bouton « Télécharger » des pages de téléchargement et de confirmation (3 usages).
defineProps<{ fileLabel: string }>();
</script>

<template>
  <button
    type="submit"
    class="inline-flex items-center gap-2 rounded-full bg-orange-400 px-7 py-3.5 font-semibold text-ink shadow-soft transition-transform hover:-translate-y-0.5"
  >
    <Icon name="material-symbols:download" class="h-5 w-5" aria-hidden="true" />
    Télécharger
    <span v-if="fileLabel" class="font-normal text-ink/70">({{ fileLabel }})</span>
  </button>
</template>
