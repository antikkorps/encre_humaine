<script setup lang="ts">
// Page de téléchargement — docs/05-shop.md §6 (achat) et §13.5 (gratuit). Une
// seule adresse pour les deux : l'API dit lequel (`kind`). L'afficher ne compte
// rien (les scanners de liens des messageries ne consomment rien) : le fichier
// ne part qu'au clic. Le jeton est secret : page ni indexée ni dans le sitemap.
const route = useRoute();
const token = String(route.params.token);
const { data: download, error } = await useFetch(`/api/lab/download/${token}`);
const expired = computed(() => !!error.value || !download.value);
// Retour du bouton quand le fichier n'a pas pu être remis (`?erreur=<raison>`).
const failure = computed(() => {
  const value = route.query.erreur;
  return value === undefined ? null : String(value ?? "");
});

useSeoMeta({ title: "Votre ressource — L'Encre Humaine", robots: "noindex, nofollow" });
// Le jeton est dans l'adresse : il ne doit pas fuiter vers un site tiers.
useHead({ meta: [{ name: "referrer", content: "no-referrer" }] });
</script>

<template>
  <section class="relative isolate mx-auto max-w-2xl overflow-hidden px-4 py-20 sm:py-24">
    <OctopusWatermark
      class="absolute -bottom-10 -right-10 -z-10 h-72 rotate-6 text-teal-700/[0.1]"
    />
    <div class="rounded-3xl border border-ink/5 bg-white p-8 shadow-soft sm:p-12">
      <template v-if="!expired && download">
        <p class="text-sm font-semibold uppercase tracking-wide text-brand-accent">Le Laboratoire</p>
        <h1 class="mt-2 font-display text-3xl font-bold text-ink">{{ download.name }}</h1>
        <LabPaidDownloadPanel
          v-if="download.kind === 'paid'"
          :download="download"
          :action="`/api/lab/download/${token}`"
          :error="failure ?? ''"
        />
        <LabFreeDownloadPanel
          v-else
          :token="token"
          :download="download"
          :failed="failure !== null"
        />
      </template>

      <template v-else>
        <OctopusMark class="mx-auto h-14 w-14 text-teal-300" />
        <h1 class="mt-6 text-center font-display text-3xl font-bold text-ink">Ce lien a expiré</h1>
        <p class="mt-4 text-center leading-relaxed text-ink/70">
          Un lien de ressource gratuite reste valable 30 jours : vous pouvez la redemander depuis
          le Laboratoire, c'est immédiat. Pour un document acheté,
          <NuxtLink to="/contact" class="font-medium text-teal-700 underline underline-offset-2">
            écrivez à Éléonore
          </NuxtLink>
          : elle vous renverra un lien.
        </p>
      </template>

      <NuxtLink
        to="/laboratoire"
        class="mt-10 inline-block text-sm font-medium text-ink/60 underline underline-offset-4 hover:text-teal-700"
      >
        ← Retour au Laboratoire
      </NuxtLink>
    </div>
  </section>
</template>
