import { expect, test } from "@playwright/test";
import {
  endGrace,
  findSellableProduct,
  LOCAL_STACK,
  loadLocalEnv,
  removePurchase,
  type SeededPurchase,
  seedPurchase,
} from "./support/local-stack";

/**
 * Après le paiement d'un fichier — docs/05-shop.md §6, docs/06-boutique.md :
 * page de téléchargement (lien du mail) et page de confirmation, sur la stack
 * locale. Le paiement Stripe lui-même se teste à part, en mode test.
 * Lancer : `E2E_LOCAL_STACK=1 pnpm test:e2e` (base et Directus démarrés).
 */
test.describe("achat d'un fichier, après le paiement", () => {
  test.skip(!LOCAL_STACK, "stack locale requise (E2E_LOCAL_STACK=1)");
  test.describe.configure({ mode: "serial" });

  let purchase: SeededPurchase;
  let productName: string;

  test.beforeAll(async () => {
    loadLocalEnv();
    const product = await findSellableProduct();
    productName = product.name;
    purchase = await seedPurchase(product);
  });

  test.afterAll(async () => {
    if (purchase) await removePurchase(purchase.orderId);
  });

  test("le lien du mail : afficher la page ne consomme rien, le bouton remet le fichier", async ({
    page,
  }) => {
    await page.goto(`/laboratoire/telechargement/${purchase.token}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(productName);
    await expect(page.getByText("Un seul téléchargement :")).toBeVisible();
    await page.reload(); // deux affichages : toujours disponible

    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: /Télécharger/ }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toMatch(/\.(pdf|zip)$/i);
    expect(await download.failure()).toBeNull();
  });

  test("15 minutes pour relancer, puis le lien est grillé", async ({ page }) => {
    await page.goto(`/laboratoire/telechargement/${purchase.token}`);
    await expect(page.getByRole("button", { name: /Télécharger/ })).toBeVisible();
    await endGrace(purchase.orderId);
    await page.reload();
    await expect(page.getByText(/Ce fichier a déjà été téléchargé le/)).toBeVisible();
    await expect(page.getByRole("link", { name: "Écrivez à Éléonore" })).toHaveAttribute(
      "href",
      "/contact",
    );
  });

  test("la page de confirmation récapitule l'achat", async ({ page }) => {
    await page.goto(`/laboratoire/confirmation?session_id=${purchase.sessionId}`);
    await expect(page.getByRole("heading", { name: "Merci pour votre achat !" })).toBeVisible();
    await expect(page.getByText(`${productName} · Licence équipe`)).toBeVisible();
  });

  test("commande pas encore enregistrée : le lien arrive par e-mail", async ({ page }) => {
    await page.goto("/laboratoire/confirmation?session_id=cs_test_e2epasencorearrivee0001");
    await expect(page.getByText(/Votre lien de téléchargement arrive par e-mail/)).toBeVisible();
  });
});
