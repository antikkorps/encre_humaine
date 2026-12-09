// Formulaire d'achat de la fiche — docs/06-boutique.md §Achat (CGV v1.1).
import { mountSuspended, registerEndpoint } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import PurchaseForm from "~/components/lab/PurchaseForm.vue";

const PRICES = [
  { priceId: "price_ind", licence: "individuelle", unitAmount: 3900, currency: "eur" },
  { priceId: "price_eq", licence: "equipe", unitAmount: 8900, currency: "eur" },
] as const;

let lastBody: Record<string, unknown> | null = null;
registerEndpoint("/api/shop/checkout", {
  method: "POST",
  handler: async (event) => {
    const { readBody } = await import("h3");
    lastBody = await readBody(event);
    return { url: "https://checkout.stripe.test/s" };
  },
});

const mount = () => mountSuspended(PurchaseForm, { props: { prices: [...PRICES] } });

describe("formulaire d'achat", () => {
  it("une option par licence, la première choisie, cases décochées, bouton inactif", async () => {
    const wrapper = await mount();
    const radios = wrapper.findAll('input[type="radio"]');
    expect(radios).toHaveLength(2);
    expect((radios[0]?.element as HTMLInputElement | undefined)?.checked).toBe(true);
    expect(wrapper.find("legend").text()).toBe("Licence");
    for (const box of wrapper.findAll('input[type="checkbox"]')) {
      expect((box.element as HTMLInputElement).checked).toBe(false);
    }
    expect(wrapper.find('button[type="submit"]').attributes("aria-disabled")).toBe("true");
  });

  it("licence individuelle : champ utilisateur facultatif ; équipe : SIREN", async () => {
    const wrapper = await mount();
    expect(wrapper.find("#lab-licensee").exists()).toBe(true);
    expect(wrapper.find("#lab-siren").exists()).toBe(false);
    await wrapper.findAll('input[type="radio"]')[1]?.setValue(true);
    expect(wrapper.find("#lab-siren").exists()).toBe(true);
    expect(wrapper.find("#lab-licensee").exists()).toBe(false);
    expect(wrapper.text()).toContain("La raison sociale vous sera demandée à l'étape suivante.");
  });

  it("changer de licence décoche la case licence et change son texte", async () => {
    const wrapper = await mount();
    const licenceBox = () => wrapper.find('[data-box="licence"]');
    await licenceBox().setValue(true);
    expect(wrapper.text()).toContain("licence individuelle est réservée");
    await wrapper.findAll('input[type="radio"]')[1]?.setValue(true);
    expect((licenceBox().element as HTMLInputElement).checked).toBe(false);
    expect(wrapper.text()).toContain("licence équipe couvre au plus 10 personnes");
  });

  it("clic sans les cases : message annoncé, rien n'est envoyé", async () => {
    lastBody = null;
    const wrapper = await mount();
    await wrapper.find("form").trigger("submit");
    expect(wrapper.find('[role="alert"]').text()).toMatch(/cochez/i);
    expect(lastBody).toBeNull();
  });

  it("SIREN invalide : erreur reliée au champ, rien n'est envoyé", async () => {
    lastBody = null;
    const wrapper = await mount();
    await wrapper.findAll('input[type="radio"]')[1]?.setValue(true);
    await wrapper.find("#lab-siren").setValue("123456788");
    for (const box of wrapper.findAll('input[type="checkbox"][aria-required="true"]'))
      await box.setValue(true);
    await wrapper.find("form").trigger("submit");
    expect(wrapper.find("#lab-siren").attributes("aria-invalid")).toBe("true");
    expect(wrapper.find("#lab-siren").attributes("aria-describedby")).toContain("lab-siren-err");
    expect(lastBody).toBeNull();
  });
});
