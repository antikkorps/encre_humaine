import type { Order } from "@encre/db";
import { LICENCE_NAME } from "@encre/shared/validation";
import { esc, noMarkup } from "./mail-markup";
import { formatAmount } from "./transactional-email-text";

/**
 * Récapitulatif chiffré d'un achat de fichier (docs/05-shop.md §7) : produit,
 * édition, licence, prix, code promo, total payé. Commun au mail de l'acheteur
 * (tableau) et à celui d'Éléonore (montant et remise).
 */
export interface Recap {
  product: string;
  details: string;
  rows: Array<{ label: string; amount: string }>;
  total: string;
}

/** Remise = prix catalogue − total payé (Stripe ne la détaille pas sur la session). */
export function discountOf(order: Order): number {
  const unit = order.items[0]?.unitAmount ?? order.amountTotal;
  return Math.max(0, unit - order.amountTotal);
}

export function saleRecap(order: Order): Recap {
  const item = order.items[0];
  const amount = (cents: number) => formatAmount(cents, order.currency);
  const rows = [{ label: "Prix", amount: amount(item?.unitAmount ?? order.amountTotal) }];
  const discount = discountOf(order);
  if (order.promotionCode && discount > 0) {
    rows.push({ label: `Code ${noMarkup(order.promotionCode)}`, amount: `-${amount(discount)}` });
  }
  const details = [order.licence ? LICENCE_NAME[order.licence] : "", noMarkup(order.edition)];
  return {
    product: noMarkup(item?.name) || "Votre fichier",
    details: details.filter(Boolean).join(" · "),
    rows,
    total: amount(order.amountTotal),
  };
}

const CELL = "padding:6px 0;border-bottom:1px solid #e4e8f0";

export function recapHtml(recap: Recap): string {
  const row = (label: string, amount: string, bold = false) =>
    `<tr${bold ? ' style="font-weight:bold"' : ""}><td style="${CELL}">${label}</td><td style="${CELL};text-align:right;white-space:nowrap">${esc(amount)}</td></tr>`;
  const head = `<strong>${esc(recap.product)}</strong>${recap.details ? `<br><span style="font-size:13px;color:#5a6680">${esc(recap.details)}</span>` : ""}`;
  return [
    `<table style="border-collapse:collapse;width:100%;margin:4px 0 16px;font-size:15px">`,
    `<tr><td colspan="2" style="${CELL}">${head}</td></tr>`,
    ...recap.rows.map((r) => row(esc(r.label), r.amount)),
    row("Total payé", recap.total, true),
    "</table>",
  ].join("");
}

export function recapText(recap: Recap): string {
  return [
    recap.product,
    ...(recap.details ? [recap.details] : []),
    ...recap.rows.map((r) => `${r.label} : ${r.amount}`),
    `Total payé : ${recap.total}`,
  ].join("\n");
}
