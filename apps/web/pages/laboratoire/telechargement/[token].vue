<script setup lang="ts">
// Page de téléchargement d'une ressource gratuite — docs/05-shop.md §13.5.
// On y arrive après le formulaire ou par le bouton du mail. L'afficher ne
// compte rien (les scanners de liens des messageries ne consomment rien) : le
// fichier ne part qu'au clic, par un formulaire POST natif (aucun JavaScript
// requis). Le jeton est secret : page ni indexée ni dans le sitemap.
const route = useRoute();
const token = String(route.params.token);
const { data: download, error } = await useFetch(`/api/lab/download/${token}`);
const expired = computed(() => !!error.value || !download.value);
const track = useTrack();

const downloadFileLabel = computed(() => fileLabel(download.value?.file));
// Le fichier n'a pas pu être lu (retour du bouton en cas de panne).
const failed = computed(() => route.query.erreur !== undefined);
const expiresLabel = computed(() =>
  download.value
    ? new Date(download.value.expiresAt).toLocaleDateString("fr-FR", { dateStyle: "long" })
    : "",
);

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

        <template v-if="download.file">
          <p
            v-if="failed"
            role="alert"
            class="mt-4 rounded-lg bg-orange-50 px-4 py-3 text-sm text-orange-700"
          >
            Le fichier n'a pas pu être remis. Réessayez dans un instant.
          </p>
          <p class="mt-4 leading-relaxed text-ink/70">
            Votre ressource est prête.
            <template v-if="download.emailSent">
              Nous vous l'avons aussi envoyée par e-mail : pensez à regarder dans vos indésirables
              si vous ne la voyez pas.
            </template>
          </p>
          <form
            :action="`/api/lab/download/${token}`"
            method="post"
            class="mt-8"
            @submit="track('lab-download', { slug: download.slug })"
          >
            <button
              type="submit"
              class="inline-flex items-center gap-2 rounded-full bg-orange-400 px-7 py-3.5 font-semibold text-ink shadow-soft transition-transform hover:-translate-y-0.5"
            >
              <Icon name="material-symbols:download" class="h-5 w-5" aria-hidden="true" />
              Télécharger
              <span v-if="downloadFileLabel" class="font-normal text-ink/70">
                ({{ downloadFileLabel }})
              </span>
            </button>
          </form>
          <p class="mt-4 text-sm text-ink/55">Lien valable jusqu'au {{ expiresLabel }}.</p>
          <p
            v-if="download.newsletterRequested"
            class="mt-6 rounded-2xl bg-teal-50 px-5 py-4 text-sm leading-relaxed text-ink/80"
          >
            <template v-if="download.emailSent">
              Vous avez demandé à recevoir Les Tentacules : confirmez votre inscription avec le
              second bouton du mail que nous venons de vous envoyer.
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

      <template v-else>
        <OctopusMark class="mx-auto h-14 w-14 text-teal-300" />
        <h1 class="mt-6 text-center font-display text-3xl font-bold text-ink">Ce lien a expiré</h1>
        <p class="mt-4 text-center leading-relaxed text-ink/70">
          Un lien de téléchargement reste valable 30 jours. Vous pouvez redemander la ressource
          depuis le Laboratoire, c'est immédiat.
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
