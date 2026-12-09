<script setup lang="ts">
// Achat d'un fichier — docs/06-boutique.md §Achat (CGV v1.1, art. 3). Licence,
// champ propre à la licence, quatre cases jamais cochées d'avance, puis Stripe.
// Le bouton reste cliquable (aria-disabled) pour pouvoir annoncer ce qui manque.
import {
  CGV_ACCEPT_TEXT,
  type LabLicence,
  LICENCE_ACK_TEXT,
  PURCHASE_CONTACT_TEXT,
  WITHDRAWAL_TEXT,
} from "@encre/shared/validation";

const props = defineProps<{
  prices: Array<{ priceId: string; licence: LabLicence; unitAmount: number; currency: string }>;
}>();

const state = reactive(emptyPurchase(props.prices[0]?.licence ?? "individuelle"));
const fieldError = ref("");
const formError = ref("");
const submitting = ref(false);
const ready = computed(() => requiredBoxesChecked(state));
const priceId = computed(() => props.prices.find((p) => p.licence === state.licence)?.priceId);

// La case licence engage sur UNE licence : en changer la décoche (sa phrase change).
watch(
  () => state.licence,
  () => {
    state.licenceAck = false;
    fieldError.value = "";
  },
);

type BoxKey = "cgvAccepted" | "licenceAck" | "withdrawalWaiver" | "contactOk";
const boxes = computed<Array<{ key: BoxKey; id: string; text: string; required: boolean }>>(() => [
  { key: "cgvAccepted", id: "cgv", text: CGV_ACCEPT_TEXT, required: true },
  { key: "licenceAck", id: "licence", text: LICENCE_ACK_TEXT[state.licence], required: true },
  { key: "withdrawalWaiver", id: "acces", text: WITHDRAWAL_TEXT, required: true },
  { key: "contactOk", id: "recontact", text: PURCHASE_CONTACT_TEXT, required: false },
]);

/** Ce qui empêche l'envoi, annoncé dans le formulaire ; `true` si tout va bien. */
function checkBeforeSending(): boolean {
  fieldError.value = sirenError(state) ?? "";
  formError.value = ready.value ? "" : "Cochez les trois cases obligatoires pour continuer.";
  return !fieldError.value && !formError.value && !!priceId.value;
}

async function onSubmit() {
  // Une seule session de paiement, même si l'on clique deux fois.
  if (submitting.value || !checkBeforeSending() || !priceId.value) return;
  submitting.value = true;
  try {
    const { url } = await $fetch("/api/shop/checkout", {
      method: "POST",
      body: purchaseBody(state, priceId.value),
    });
    await navigateTo(url, { external: true });
  } catch (err: unknown) {
    const message = (err as { data?: { error?: { message?: string } } }).data?.error?.message;
    formError.value = message ?? "Le paiement n'a pas pu démarrer. Réessayez dans un instant.";
    submitting.value = false;
  }
}

const fieldClass =
  "mt-1 w-full rounded-xl border border-ink/15 bg-paper/40 px-3.5 py-2.5 text-ink transition-colors focus:border-teal-500 focus:bg-white";
</script>

<template>
  <form class="space-y-5" novalidate @submit.prevent="onSubmit">
    <LabLicenceChoice v-model="state.licence" :prices="prices" />

    <div v-if="needsSiren(state.licence)">
      <label for="lab-siren" class="text-sm font-medium text-ink">SIREN de votre structure (9 chiffres)</label>
      <input
        id="lab-siren"
        v-model="state.siren"
        type="text"
        inputmode="numeric"
        autocomplete="off"
        :aria-invalid="!!fieldError"
        :aria-describedby="fieldError ? 'lab-siren-err lab-siren-hint' : 'lab-siren-hint'"
        :class="fieldClass"
      />
      <p v-if="fieldError" id="lab-siren-err" role="alert" class="mt-1 text-sm text-orange-700">{{ fieldError }}</p>
      <p id="lab-siren-hint" class="mt-1 text-sm text-ink/55">La raison sociale vous sera demandée à l'étape suivante.</p>
    </div>
    <div v-else>
      <label for="lab-licensee" class="text-sm font-medium text-ink">
        Utilisateur de la licence, si ce n'est pas vous (prénom et nom)
      </label>
      <input id="lab-licensee" v-model="state.licenseeName" type="text" maxlength="120" autocomplete="name" :class="fieldClass" />
    </div>

    <fieldset class="space-y-3">
      <legend class="sr-only">Conditions de l'achat</legend>
      <label v-for="box in boxes" :key="box.id" class="flex items-start gap-3 text-sm text-ink/80">
        <input
          :id="`lab-box-${box.id}`"
          v-model="state[box.key]"
          type="checkbox"
          :data-box="box.id"
          :aria-required="box.required ? 'true' : undefined"
          class="mt-0.5 h-4 w-4 shrink-0 rounded border-ink/30 text-teal-700"
        />
        <span :id="`lab-box-${box.id}-text`">{{ box.text }}<span v-if="!box.required" class="text-ink/55"> (facultatif)</span></span>
      </label>
      <p class="text-sm">
        <NuxtLink to="/cgv" target="_blank" class="font-medium text-teal-700 underline underline-offset-2">
          Lire les conditions générales de vente
        </NuxtLink>
      </p>
    </fieldset>

    <p v-if="formError" id="lab-buy-err" role="alert" class="rounded-lg bg-orange-50 px-4 py-3 text-sm text-orange-700">
      {{ formError }}
    </p>
    <button
      type="submit"
      :aria-disabled="!ready || submitting ? 'true' : 'false'"
      aria-describedby="lab-box-cgv-text lab-box-licence-text lab-box-acces-text"
      class="inline-flex items-center gap-1.5 rounded-full bg-teal-700 px-7 py-3 font-semibold text-white shadow-soft transition-colors hover:bg-teal-800 aria-disabled:opacity-60"
    >
      {{ submitting ? "Redirection…" : "Acheter et télécharger" }}
      <span v-if="!submitting" aria-hidden="true">→</span>
    </button>
    <p class="text-sm text-ink/60">
      Paiement sécurisé par Stripe · facture envoyée par e-mail · code promo accepté à l'étape suivante.
    </p>
    <p class="text-sm text-ink/60">
      Filiales, plusieurs structures ?
      <NuxtLink to="/contact" class="font-medium text-teal-700 underline underline-offset-2">Demander un devis</NuxtLink>
    </p>
  </form>
</template>
