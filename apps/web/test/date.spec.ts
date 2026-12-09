// Date longue à la française, commune aux pages (articles, mentions, téléchargements).
import { describe, expect, it } from "vitest";
import { longDate } from "../utils/date";

describe("longDate", () => {
  it("écrit le jour, le mois en lettres et l'année", () => {
    expect(longDate("2026-12-09T10:00:00Z")).toBe("9 décembre 2026");
  });

  it("renvoie null pour une date absente ou illisible", () => {
    expect(longDate(null)).toBeNull();
    expect(longDate("pas une date")).toBeNull();
  });
});
