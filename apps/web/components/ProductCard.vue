<script setup lang="ts">
// Carte produit (boutique) — docs/02-content-model.md §5 (`products`), docs/06-boutique.md.
// Éditorial depuis Directus ; le PRIX vient de Stripe (jamais de Directus). Si le prix
// est absent / le produit indisponible, on l'indique sans casser la carte.
import type { ProductSummary } from "~/types/content";

const props = defineProps<{ product: ProductSummary }>();

const to = computed(() => `/laboratoire/${props.product.slug}`);
const unavailable = computed(() => props.product.available === false);
const frame = computed(() => (props.product.image ? imageFrame(props.product.image) : null));
const size = computed(() => (props.product.image ? naturalSize(props.product.image, 640) : null));
</script>

<template>
  <article class="group relative flex h-full flex-col overflow-hidden rounded-3xl border border-ink/5 bg-white shadow-soft transition-all hover:-translate-y-0.5 hover:shadow-lift">
    <div class="relative overflow-hidden" :class="{ 'bg-paper': frame !== 'banner' }">
      <!-- NuxtImg → provider Directus (srcset + webp). width/height = CLS. Visuel
           toujours ENTIER (un `cover` coupait le titre des bandeaux d'Éléonore) :
           un bandeau prend la largeur à son ratio, le reste se pose dans le
           cadre 4:3 qui garde la grille alignée. -->
      <NuxtImg
        v-if="product.image && size"
        :src="product.image.url"
        :alt="product.imageAlt ?? product.name"
        :width="size.width"
        :height="size.height"
        fit="inside"
        format="webp"
        sizes="100vw sm:50vw lg:400px"
        loading="lazy"
        decoding="async"
        class="w-full transition-transform duration-500 group-hover:scale-105"
        :class="frame === 'banner' ? 'h-auto' : 'aspect-[4/3] object-contain p-4'"
      />
      <span
        v-if="unavailable"
        class="absolute right-3 top-3 rounded-full bg-ink/85 px-2.5 py-1 text-xs font-medium text-paper"
      >
        Bientôt disponible
      </span>
    </div>
    <div class="flex flex-1 flex-col p-6">
      <p
        v-if="product.familyTitle"
        class="mb-1.5 text-xs font-semibold uppercase tracking-wide text-brand-accent"
      >
        {{ product.familyTitle }}
      </p>
      <h3 class="font-display text-lg font-semibold text-ink group-hover:text-teal-700">
        <NuxtLink :to="to" class="after:absolute after:inset-0">{{ product.name }}</NuxtLink>
      </h3>
      <p v-if="product.tagline" class="mt-1.5 flex-1 text-sm leading-relaxed text-ink/65">
        <AccentText :text="product.tagline" />
      </p>
      <p class="mt-4 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span class="font-display text-lg font-bold text-teal-700">
          <span v-if="product.free">Gratuit</span>
          <span v-else-if="product.priceLabel">{{ product.priceLabel }}</span>
          <span v-else class="text-sm font-normal text-ink/45">Prix à venir</span>
        </span>
        <span v-if="product.fileLabel" class="text-xs text-ink/55">{{ product.fileLabel }}</span>
      </p>
    </div>
  </article>
</template>
