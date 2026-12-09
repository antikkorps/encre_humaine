import { readSingleton } from "@directus/sdk";
import type { Order } from "@encre/db";
import { fetchProductFile } from "./lab-file-stream";
import { mapProductFile } from "./lab-product";
import type { OrderDownload, OrderEmailer } from "./orders";
import { renderPaidMail } from "./paid-mail";
import { renderOwnerSaleMail } from "./paid-mail-owner";
import { type EmailPayload, sendEmail } from "./resend";

/**
 * Mails d'un achat de fichier branchés sur Resend — docs/05-shop.md §7.
 * Remplace le mail prévu pour les colis. Lus à l'envoi : le texte d'Éléonore
 * (`shop_page.paid_mail_*`) et le PDF des CGV, joint comme support durable.
 */
interface PaidMailSettings {
  paid_mail_subject: string | null;
  paid_mail_body: string | null;
  cgv_pdf: unknown; // fichier expansé { id, type, filesize, filename_download }
}

async function readPaidMailSettings(): Promise<PaidMailSettings | null> {
  return (await directusServer().request(
    readSingleton("shop_page", {
      fields: [
        "paid_mail_subject",
        "paid_mail_body",
        { cgv_pdf: ["id", "type", "filesize", "filename_download"] },
      ],
    }),
  )) as unknown as PaidMailSettings | null;
}

type Attachment = NonNullable<EmailPayload["attachments"]>[number];

/** Le PDF des CGV, lu par le compte serveur (jamais public) ; `null` si illisible. */
async function cgvAttachment(raw: unknown, version: string | null): Promise<Attachment | null> {
  const file = mapProductFile(raw);
  const body = file ? await fetchProductFile({ slug: "cgv", file }) : null;
  if (!body) return null;
  const content = Buffer.from(await new Response(body).arrayBuffer());
  return { filename: `CGV-L-Encre-Humaine-v${version ?? ""}.pdf`, content };
}

async function sendBuyerMail(order: Order, download: OrderDownload | null): Promise<void> {
  if (!download) {
    console.warn(`[commande] ${order.id} sans fichier à remettre : pas de mail d'achat`);
    return;
  }
  const config = useRuntimeConfig();
  const settings = await readPaidMailSettings();
  const cgv = await cgvAttachment(settings?.cgv_pdf, order.cgvVersion);
  if (!cgv) console.error(`[commande] ${order.id} : CGV non jointes (PDF illisible)`);
  const origin = config.public.baseUrl;
  const mail = renderPaidMail({
    order,
    subjectTemplate: settings?.paid_mail_subject ?? null,
    bodyTemplate: settings?.paid_mail_body ?? null,
    downloadUrl: `${origin}/laboratoire/telechargement/${download.token}`,
    expiresAt: download.expiresAt,
    cgvAttached: cgv !== null,
    origin,
  });
  await sendEmail({
    from: config.newsletterFrom,
    to: order.email,
    // « Un souci pour télécharger ? Répondez simplement à ce mail. »
    replyTo: config.contactNotifyTo,
    ...mail,
    ...(cgv ? { attachments: [cgv] } : {}),
  });
}

export function resendOrderEmailer(): OrderEmailer {
  return {
    sendCustomerConfirmation: sendBuyerMail,
    async sendOwnerNotification(order) {
      const config = useRuntimeConfig();
      await sendEmail({
        from: config.newsletterFrom,
        to: config.contactNotifyTo,
        ...renderOwnerSaleMail(order),
      });
    },
  };
}
