<script setup lang="ts">
// Fiche d'un outil du Laboratoire — docs/06-boutique.md. Éditorial Directus
// (published, description assainie serveur) + prix Stripe pour un payant, via
// `/api/shop/products/:slug`. Une ressource GRATUITE affiche un formulaire à la
// place de l'achat (docs/05 §13) et reste visible vente fermée. L'API répond 404
// pour tout ce qui n'est pas disponible (dépublié, sans fichier, payant sans
// vente ouverte ou sans prix actif) : la règle ne vit qu'à un endroit.
const route = useRoute();

const { data: product, error } = await useFetch(() => `/api/shop/products/${route.params.slug}`);

if (error.value) {
  throw createError({
    statusCode: error.value.statusCode ?? 500,
    statusMessage: error.value.statusMessage || "Contenu momentanément indisponible",
    fatal: true,
  });
}
if (!product.value) {
  throw createError({ statusCode: 404, statusMessage: "Produit introuvable", fatal: true });
}

const siteName = "L'Encre Humaine";
const isFree = computed(() => product.value?.access === "free");
const priceLabel = computed(() => {
  const p = product.value;
  return p && p.unitAmount !== null && p.currency ? formatPrice(p.unitAmount, p.currency) : "";
});
const productFileLabel = computed(() => fileLabel(product.value?.file));

// Galerie : visuel principal sélectionnable au clavier (boutons) ; pas de lightbox (phase 2).
const activeImage = ref(0);
const mainImage = computed(() => product.value?.images[activeImage.value] ?? null);
// Visuel servi ENTIER à son ratio natif (jamais de cadre qui rogne), place
// réservée par width/height (CLS). Une couverture portrait est plafonnée en
// hauteur sur un fond clair pour ne pas repousser la description hors écran.
const mainImageSize = computed(() =>
  naturalSize(mainImage.value ?? { width: null, height: null }, 800),
);
const mainIsPortrait = computed(
  () => !!mainImage.value && imageFrame(mainImage.value) === "portrait",
);

// Achat direct (panier minimal mono-produit, docs/05 §3). Aucun prix transporté.
const quantity = ref(1);
const buying = ref(false);
const buyError = ref(false);

async function buy() {
  if (!product.value?.priceId) return;
  buying.value = true;
  buyError.value = false;
  try {
    const { url } = await $fetch("/api/shop/checkout", {
      method: "POST",
      body: { items: [{ priceId: product.value.priceId, quantity: quantity.value }] },
    });
    await navigateTo(url, { external: true });
  } catch {
    buyError.value = true;
    buying.value = false;
  }
}

useSeoMeta({
  title: () => `${product.value?.name ?? "Produit"} — ${siteName}`,
  description: () => product.value?.seo.description ?? product.value?.tagline ?? undefined,
  ogTitle: () => product.value?.name ?? siteName,
  ogDescription: () => product.value?.seo.description ?? product.value?.tagline ?? undefined,
  ogImage: () => product.value?.images[0]?.url ?? product.value?.seo.ogImage ?? undefined,
  ogType: "website",
  robots: () => (product.value?.seo.noIndex ? "noindex, nofollow" : undefined),
});

// Données structurées Product (docs/06 §SEO) : prix/dispo issus de Stripe.
if (product.value) {
  const p = product.value;
  useHead({
    script: [
      {
        type: "application/ld+json",
        innerHTML: serializeJsonLd({
          "@context": "https://schema.org",
          "@type": "Product",
          name: p.name,
          ...(p.images.length ? { image: p.images.map((img) => img.url) } : {}),
          ...(p.tagline ? { description: p.tagline } : {}),
          offers: {
            "@type": "Offer",
            // Gratuit : prix 0 en euros (forme attendue par schema.org).
            price: ((p.unitAmount ?? 0) / 100).toFixed(2),
            priceCurrency: (p.currency ?? "eur").toUpperCase(),
            availability: "https://schema.org/InStock",
          },
        }),
      },
    ],
  });

  // Fil d'Ariane structuré (Accueil > Le Laboratoire > produit).
  useSchemaOrg([
    defineBreadcrumb({
      itemListElement: [
        { name: "Accueil", item: "/" },
        { name: "Le Laboratoire", item: "/laboratoire" },
        { name: p.name },
      ],
    }),
  ]);
}
</script>

<template>
  <div v-if="product" class="relative isolate mx-auto max-w-6xl overflow-x-clip px-4 py-12 sm:py-16">
    <!-- Filigrane tentacule (ADN encre) — discret, derrière la colonne infos. -->
    <TentacleAccent
      side="right"
      name="tentacule-1-trait"
      class="absolute -right-16 bottom-8 -z-10 hidden w-96 text-teal-600/[0.06] lg:block"
    />
    <nav class="mb-6 text-sm font-medium text-teal-700" aria-label="Fil d'Ariane">
      <NuxtLink to="/laboratoire" class="underline-offset-2 hover:underline">← Le Laboratoire</NuxtLink>
    </nav>

    <div class="grid items-start gap-x-10 gap-y-6 md:grid-cols-2 md:grid-rows-[auto_1fr]">
      <!-- Ordre du document = ordre de lecture : titre, visuel et description,
           puis formulaire ou achat. La description se lit donc AVANT de saisir
           son e-mail (retour d'Éléonore, 2026-12-04). Sur grand écran, la grille
           replace le visuel et la description à gauche, sur les deux rangées. -->
      <div data-part="titre" class="md:col-start-2 md:row-start-1">
        <p
          v-if="product.family"
          class="mb-2 text-sm font-semibold uppercase tracking-wide text-brand-accent"
        >
          {{ product.family.title }}
        </p>
        <h1 class="font-display text-4xl font-bold text-ink">{{ product.name }}</h1>
        <p v-if="product.tagline" class="mt-3 text-lg leading-relaxed text-ink/70">
          <AccentText :text="product.tagline" />
        </p>

        <p class="mt-5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <span class="font-display text-3xl font-bold text-teal-700">
            {{ isFree ? "Gratuit" : priceLabel }}
          </span>
          <span v-if="productFileLabel" class="text-sm text-ink/55">{{ productFileLabel }}</span>
        </p>
        <!-- Franchise en base de TVA (docs/06 §4, ADR #4) — près du prix. -->
        <p v-if="!isFree" class="mt-1 text-xs text-ink/45">
          TVA non applicable, art. 293 B du CGI.
        </p>
      </div>

      <!-- Galerie, puis description -->
      <div data-part="visuel" class="md:col-start-1 md:row-span-2 md:row-start-1">
        <NuxtImg
          v-if="mainImage"
          :src="mainImage.url"
          :alt="mainImage.alt || product.name"
          :width="mainImageSize.width"
          :height="mainImageSize.height"
          fit="inside"
          format="webp"
          sizes="100vw md:50vw lg:560px"
          preload
          fetchpriority="high"
          class="rounded-3xl border border-ink/5 shadow-soft"
          :class="mainIsPortrait ? 'mx-auto h-auto max-h-[36rem] w-auto bg-white p-6' : 'h-auto w-full'"
        />
        <div
          v-else
          class="flex aspect-[4/3] w-full items-center justify-center rounded-3xl border border-ink/5 bg-teal-50 text-teal-300"
          aria-hidden="true"
        >
          <OctopusLogo class="h-24 w-24" />
        </div>
        <ul v-if="product.images.length > 1" class="mt-3 flex flex-wrap gap-2">
          <li v-for="(img, i) in product.images" :key="img.url">
            <button
              type="button"
              class="overflow-hidden rounded-xl border-2 transition-colors"
              :class="i === activeImage ? 'border-teal-600' : 'border-transparent hover:border-teal-200'"
              :aria-label="`Voir le visuel ${i + 1}`"
              :aria-pressed="i === activeImage"
              @click="activeImage = i"
            >
              <NuxtImg :src="img.url" :alt="`${product.name} — visuel ${i + 1}`" width="72" height="72" fit="inside" format="webp" sizes="72px" class="h-16 w-16 bg-white object-contain" />
            </button>
          </li>
        </ul>

        <!-- Description (rich text assaini) -->
        <RichText
          v-if="product.descriptionHtml"
          :html="product.descriptionHtml"
          data-part="description"
          class="mt-8"
        />
      </div>

      <div data-part="action" class="md:col-start-2 md:row-start-2">
        <!-- Ressource gratuite : le formulaire remplace l'achat (docs/05 §13.2). -->
        <div
          v-if="isFree"
          class="rounded-3xl border border-ink/5 bg-white p-6 shadow-soft sm:p-7"
        >
          <h2 class="font-display text-lg font-semibold text-ink">Recevoir cette ressource</h2>
          <p class="mt-1 text-sm text-ink/65">
            Téléchargement immédiat, et une copie dans votre boîte mail.
          </p>
          <FreeDownloadForm :slug="product.slug" class="mt-5" />
        </div>

        <template v-else>
          <!-- Achat direct -->
          <div class="flex flex-wrap items-end gap-4">
            <div>
              <label for="qty" class="block text-sm text-ink/60">Quantité</label>
              <input
                id="qty"
                v-model.number="quantity"
                type="number"
                min="1"
                max="20"
                class="mt-1 w-20 rounded-xl border border-ink/15 bg-paper/40 px-3 py-2 text-ink transition-colors focus:border-teal-500 focus:bg-white"
              />
            </div>
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-full bg-teal-700 px-7 py-3 font-semibold text-white shadow-soft transition-colors hover:bg-teal-800 disabled:opacity-60"
              :disabled="buying"
              @click="buy"
            >
              {{ buying ? "Redirection…" : "Acheter" }}
              <span v-if="!buying" aria-hidden="true">→</span>
            </button>
          </div>
          <p v-if="buyError" class="mt-3 text-sm text-orange-700" role="alert">
            Le paiement n'a pas pu démarrer. Merci de réessayer dans un instant.
          </p>
        </template>

        <!-- Caractéristiques du jeu -->
        <dl
          v-if="product.gameDetails.length"
          class="mt-8 divide-y divide-ink/5 overflow-hidden rounded-2xl border border-ink/5 bg-white shadow-soft"
        >
          <div
            v-for="(detail, i) in product.gameDetails"
            :key="i"
            class="flex justify-between gap-4 px-5 py-3 text-sm"
          >
            <dt class="text-ink/50">{{ detail.label }}</dt>
            <dd class="text-right font-medium text-ink">{{ detail.value }}</dd>
          </div>
        </dl>
      </div>
    </div>
  </div>
</template>
