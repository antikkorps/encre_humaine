<script setup lang="ts">
// Choix de la licence — docs/06-boutique.md §Achat : une option par licence
// proposée, avec son prix et qui elle couvre (CGV art. 7.2).
import { type LabLicence, LICENCE_COVERAGE, LICENCE_NAME } from "@encre/shared/validation";

defineProps<{
  prices: Array<{ priceId: string; licence: LabLicence; unitAmount: number; currency: string }>;
}>();
const licence = defineModel<LabLicence>({ required: true });
</script>

<template>
  <fieldset>
    <legend class="font-display text-lg font-semibold text-ink">Licence</legend>
    <div class="mt-3 space-y-2">
      <label
        v-for="price in prices"
        :key="price.priceId"
        class="flex cursor-pointer items-start gap-3 rounded-2xl border px-4 py-3 transition-colors"
        :class="licence === price.licence ? 'border-teal-600 bg-teal-50/60' : 'border-ink/10 hover:border-teal-200'"
      >
        <input
          v-model="licence"
          type="radio"
          name="licence"
          :value="price.licence"
          class="mt-1 h-4 w-4 shrink-0 text-teal-700"
        />
        <span class="flex-1">
          <span class="flex flex-wrap items-baseline justify-between gap-x-3">
            <span class="font-semibold text-ink">{{ LICENCE_NAME[price.licence] }}</span>
            <span class="font-display text-lg font-bold text-teal-700">
              {{ formatPrice(price.unitAmount, price.currency) }}
            </span>
          </span>
          <span class="block text-sm text-ink/60">{{ LICENCE_COVERAGE[price.licence] }}</span>
        </span>
      </label>
    </div>
  </fieldset>
</template>
