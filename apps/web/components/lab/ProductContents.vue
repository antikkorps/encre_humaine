<script setup lang="ts">
// Sommaire d'un outil (`products.table_of_contents`, une ligne par entrée) —
// docs/06-boutique.md §Fiche, CGV art. 2. Replié quand il est long, pour ne
// pas repousser l'achat loin sous le titre.
const props = defineProps<{ text: string }>();
const LONG = 8;
const entries = computed(() =>
  props.text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean),
);
</script>

<template>
  <details v-if="entries.length > LONG" data-part="sommaire" class="group">
    <summary class="cursor-pointer font-display text-lg font-semibold text-ink">
      Sommaire <span class="text-sm font-normal text-ink/55">({{ entries.length }} parties)</span>
    </summary>
    <ul class="mt-3 space-y-1 text-sm text-ink/75">
      <li v-for="(entry, i) in entries" :key="i">{{ entry }}</li>
    </ul>
  </details>
  <div v-else data-part="sommaire">
    <h2 class="font-display text-lg font-semibold text-ink">Sommaire</h2>
    <ul class="mt-3 space-y-1 text-sm text-ink/75">
      <li v-for="(entry, i) in entries" :key="i">{{ entry }}</li>
    </ul>
  </div>
</template>
