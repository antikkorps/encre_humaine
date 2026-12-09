<script setup lang="ts">
// Confirmation de commande — retour de Stripe Checkout (docs/06 §confirmation,
// docs/05-shop.md §6). La commande est enregistrée par le webhook : si elle l'est
// déjà, le fichier se télécharge ici (même compteur que le lien du mail) ; sinon
// on revérifie quelques fois, le lien arrivant de toute façon par e-mail.
import { LICENCE_NAME } from "@encre/shared/validation";

const route = useRoute();
const sessionId = typeof route.query.session_id === "string" ? route.query.session_id : "";
const { data: order, refresh } = await useFetch("/api/shop/order", {
  query: { session_id: sessionId },
  immediate: sessionId !== "",
});
const failure = typeof route.query.erreur === "string" ? route.query.erreur : "";
const licenceName = computed(() =>
  order.value?.status === "ready" && order.value.licence ? LICENCE_NAME[order.value.licence] : "",
);

// Le webhook arrive en général en quelques secondes : 5 essais, puis le mail fait foi.
const RETRIES = 5;
const RETRY_MS = 4000;
let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  let left = RETRIES;
  timer = setInterval(async () => {
    if (order.value?.status !== "pending" || left-- <= 0) return clearInterval(timer);
    await refresh();
  }, RETRY_MS);
});
onBeforeUnmount(() => clearInterval(timer));

useSeoMeta({ title: "Commande confirmée — L'Encre Humaine", robots: "noindex, nofollow" });
// L'identifiant de session est dans l'adresse : il ne doit pas fuiter.
useHead({ meta: [{ name: "referrer", content: "no-referrer" }] });
</script>

<template>
  <section class="relative isolate mx-auto max-w-2xl overflow-hidden px-4 py-24">
    <OctopusWatermark
      class="absolute -bottom-10 -right-10 -z-10 h-72 rotate-6 text-teal-700/[0.1]"
    />
    <div class="rounded-3xl border border-ink/5 bg-white p-8 shadow-soft sm:p-12">
      <template v-if="order">
        <h1 class="font-display text-3xl font-bold text-ink">Merci pour votre achat !</h1>
        <div aria-live="polite">
          <template v-if="order.status === 'ready'">
            <p class="mt-4 leading-relaxed text-ink/70">
              <strong class="text-ink">{{ order.name }}</strong>
              <template v-if="licenceName"> · {{ licenceName }}</template>
            </p>
            <LabPaidDownloadPanel
              :download="order"
              :action="`/api/shop/download?session_id=${encodeURIComponent(sessionId)}`"
              :error="failure"
              from-confirmation
            />
          </template>
          <p v-else class="mt-4 leading-relaxed text-ink/70" role="status">
            Paiement reçu. Votre lien de téléchargement arrive par e-mail (pensez à regarder dans
            vos indésirables).
          </p>
        </div>
        <p class="mt-6 text-sm text-ink/55">
          Le lien est valable 7 jours pour un seul téléchargement. Votre facture vous est envoyée
          par e-mail par Stripe, notre prestataire de paiement.
        </p>
      </template>
      <template v-else>
        <OctopusMark class="mx-auto h-14 w-14 text-teal-300" />
        <h1 class="mt-6 font-display text-3xl font-bold text-ink">Commande</h1>
        <p class="mt-4 leading-relaxed text-ink/70">
          Nous n'avons pas trouvé de commande à afficher. Si vous venez de payer, votre e-mail de
          confirmation reste la référence.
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
