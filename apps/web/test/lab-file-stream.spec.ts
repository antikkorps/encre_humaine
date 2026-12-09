// @vitest-environment node
//
// Remise d'un fichier du Laboratoire — docs/05-shop.md §6 et §13.5 : nom
// proposé à l'enregistrement, et détection d'un envoi interrompu (un seul
// téléchargement payant : une coupure ne doit pas griller le lien).
import { EventEmitter } from "node:events";
import { describe, expect, it } from "vitest";
import { attachmentHeader, whenResponseClosed } from "../server/utils/lab-file-stream";

const file = { id: "f1", type: "application/pdf", format: "PDF", size: 1 };

describe("attachmentHeader", () => {
  it("garde les accents en RFC 5987, avec un repli ASCII", () => {
    expect(attachmentHeader({ ...file, filename: "Kit équipe.pdf" }, "kit")).toBe(
      "attachment; filename=\"Kit equipe.pdf\"; filename*=UTF-8''Kit%20%C3%A9quipe.pdf",
    );
  });

  it("sans nom de fichier, propose le slug", () => {
    expect(attachmentHeader({ ...file, filename: "" }, "kit")).toBe(
      "attachment; filename=\"kit\"; filename*=UTF-8''kit",
    );
  });
});

describe("whenResponseClosed", () => {
  function fakeResponse(writableFinished: boolean) {
    return Object.assign(new EventEmitter(), { writableFinished });
  }

  it("envoi terminé → settle(true), une seule fois", () => {
    const res = fakeResponse(true);
    const calls: boolean[] = [];
    whenResponseClosed(res, (finished) => calls.push(finished));
    res.emit("close");
    res.emit("close");
    expect(calls).toEqual([true]);
  });

  it("connexion fermée avant la fin → settle(false)", () => {
    const res = fakeResponse(false);
    const calls: boolean[] = [];
    whenResponseClosed(res, (finished) => calls.push(finished));
    res.emit("close");
    expect(calls).toEqual([false]);
  });
});
