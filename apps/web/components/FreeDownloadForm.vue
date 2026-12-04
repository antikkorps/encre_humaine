<script setup lang="ts">
// Formulaire d'une ressource gratuite du Laboratoire — docs/05-shop.md §13.2.
// Seul l'e-mail est obligatoire. Les deux cases (Tentacules, recontact) ne sont
// jamais cochées d'avance. À l'envoi : redirection vers la page de téléchargement ;
// le mail part en parallèle. Schéma valibot partagé + Turnstile + honeypot.
import type { ErrorCode } from "@encre/shared/errors";
import {
  DOWNLOAD_PROFILE_LABELS,
  DOWNLOAD_PROFILES,
  FreeDownloadSchema,
} from "@encre/shared/validation";
import * as v from "valibot";

const props = defineProps<{ slug: string }>();

const form = reactive({
  email: "",
  firstName: "",
  profile: "",
  newsletter: false,
  contactOk: false,
  website: "", // honeypot
});
const errors = reactive<Record<string, string>>({});
const status = ref<"idle" | "submitting" | "error">("idle");
const formError = ref("");
const turnstileEl = ref<HTMLElement | null>(null);
const { token, ready, failed, siteKey, reset: resetTurnstile } = useTurnstile(turnstileEl);
const route = useRoute();
const track = useTrack();

const ERROR_MESSAGES: Partial<Record<ErrorCode, string>> = {
  validation_error: "Vérifiez votre adresse e-mail.",
  turnstile_failed: "La vérification anti-robot a échoué. Réessayez.",
  rate_limited: "Trop de tentatives. Patientez une minute.",
  not_found: "Cette ressource n'est plus disponible.",
  internal_error: "Une erreur est survenue. Réessayez.",
};

function clearErrors() {
  for (const k of Object.keys(errors)) delete errors[k];
  formError.value = "";
}

function validate() {
  const result = v.safeParse(FreeDownloadSchema, {
    slug: props.slug,
    email: form.email,
    firstName: form.firstName,
    profile: form.profile,
    newsletter: form.newsletter,
    contactOk: form.contactOk,
    sourcePage: route.path,
    turnstileToken: token.value,
  });
  if (result.success) return result.output;
  for (const issue of result.issues) {
    const key = issue.path?.[0]?.key;
    if (typeof key === "string" && !errors[key]) errors[key] = issue.message;
  }
  if (errors.turnstileToken) formError.value = "Merci de valider la vérification anti-robot.";
  return null;
}

async function onSubmit() {
  clearErrors();
  const payload = validate();
  if (!payload) return;
  status.value = "submitting";
  try {
    const { downloadUrl } = await $fetch("/api/lab/free-download", {
      method: "POST",
      body: { ...payload, website: form.website },
    });
    track("lab-download-request", { slug: props.slug });
    await navigateTo(downloadUrl);
  } catch (err: unknown) {
    status.value = "error";
    const code = (err as { data?: { error?: { code?: ErrorCode } } }).data?.error?.code;
    formError.value = (code && ERROR_MESSAGES[code]) ?? "La demande a échoué. Réessayez.";
    resetTurnstile();
  }
}

const fieldClass =
  "mt-1 w-full rounded-xl border border-ink/15 bg-paper/40 px-3.5 py-2.5 text-ink transition-colors focus:border-teal-500 focus:bg-white";
</script>

<template>
  <form class="space-y-4" novalidate @submit.prevent="onSubmit">
    <p v-if="formError" role="alert" class="rounded-lg bg-orange-50 px-4 py-3 text-sm text-orange-700">
      {{ formError }}
    </p>

    <div>
      <label for="fd-email" class="block text-sm font-medium text-ink">E-mail</label>
      <input
        id="fd-email"
        v-model="form.email"
        type="email"
        autocomplete="email"
        required
        placeholder="vous@exemple.com"
        :aria-invalid="!!errors.email"
        :aria-describedby="errors.email ? 'fd-email-err' : 'fd-email-hint'"
        :class="fieldClass"
      />
      <p v-if="errors.email" id="fd-email-err" role="alert" class="mt-1 text-sm text-orange-700">
        {{ errors.email }}
      </p>
      <p v-else id="fd-email-hint" class="mt-1 text-xs text-ink/55">
        La ressource vous y est aussi envoyée.
      </p>
    </div>

    <div class="grid gap-4 sm:grid-cols-2">
      <div>
        <label for="fd-firstName" class="block text-sm font-medium text-ink">
          Prénom <span class="font-normal text-ink/45">(optionnel)</span>
        </label>
        <input
          id="fd-firstName"
          v-model="form.firstName"
          type="text"
          autocomplete="given-name"
          :aria-invalid="!!errors.firstName"
          :class="fieldClass"
        />
      </div>
      <div>
        <label for="fd-profile" class="block text-sm font-medium text-ink">
          Vous êtes plutôt… <span class="font-normal text-ink/45">(optionnel)</span>
        </label>
        <select id="fd-profile" v-model="form.profile" :class="fieldClass">
          <option value="">Je préfère ne pas dire</option>
          <option v-for="profile in DOWNLOAD_PROFILES" :key="profile" :value="profile">
            {{ DOWNLOAD_PROFILE_LABELS[profile] }}
          </option>
        </select>
      </div>
    </div>

    <fieldset class="space-y-3">
      <legend class="sr-only">Vos choix</legend>
      <label class="flex items-start gap-3 text-sm text-ink/80">
        <input v-model="form.newsletter" type="checkbox" class="mt-0.5 h-4 w-4 shrink-0 rounded border-ink/30 text-teal-700" />
        <span>
          Je m'inscris aux Tentacules, la lettre de L'Encre Humaine
          <span class="text-ink/55">(un clic de confirmation vous sera demandé par e-mail).</span>
        </span>
      </label>
      <label class="flex items-start gap-3 text-sm text-ink/80">
        <input v-model="form.contactOk" type="checkbox" class="mt-0.5 h-4 w-4 shrink-0 rounded border-ink/30 text-teal-700" />
        <span>J'accepte qu'Éléonore me recontacte au sujet de cette ressource.</span>
      </label>
    </fieldset>

    <!-- Honeypot -->
    <div class="absolute -left-[9999px]" aria-hidden="true">
      <label>Ne pas remplir<input v-model="form.website" type="text" tabindex="-1" autocomplete="off" /></label>
    </div>

    <div ref="turnstileEl" class="min-h-[65px]" />
    <p v-if="!siteKey || failed" class="text-sm text-orange-700">
      Vérification anti-robot indisponible pour le moment.
    </p>

    <button
      type="submit"
      :disabled="status === 'submitting' || (!!siteKey && !ready)"
      class="inline-flex items-center gap-1.5 rounded-full bg-orange-400 px-7 py-3 font-semibold text-ink shadow-soft transition-colors hover:bg-sand-500 disabled:opacity-60"
    >
      {{ status === "submitting" ? "Un instant…" : "Recevoir la ressource" }}
      <span v-if="status !== 'submitting'" aria-hidden="true">→</span>
    </button>

    <p class="text-xs leading-relaxed text-ink/55">
      Votre e-mail sert à vous envoyer cette ressource, et à rien d'autre sans votre accord. Il est
      effacé au bout de 12 mois.
      <NuxtLink to="/confidentialite" class="underline underline-offset-2 hover:text-teal-700">
        Politique de confidentialité
      </NuxtLink>
    </p>
  </form>
</template>
