// @vitest-environment node
//
// Cadrage d'un visuel selon son ratio natif : aucun visuel n'est rogné, mais un
// bandeau, une photo et une couverture portrait ne se posent pas de la même façon.
import { describe, expect, it } from "vitest";
import { imageFrame } from "../utils/image-frame";

describe("imageFrame", () => {
  it("classe un visuel très large en bandeau", () => {
    expect(imageFrame({ width: 2400, height: 800 })).toBe("banner");
    expect(imageFrame({ width: 1600, height: 1000 })).toBe("banner");
  });

  it("classe une photo paysage ou carrée en paysage", () => {
    expect(imageFrame({ width: 1200, height: 900 })).toBe("landscape");
    expect(imageFrame({ width: 1000, height: 1000 })).toBe("landscape");
  });

  it("classe une couverture plus haute que large en portrait", () => {
    expect(imageFrame({ width: 1240, height: 1754 })).toBe("portrait");
  });

  it("retombe sur paysage quand les dimensions sont inconnues", () => {
    expect(imageFrame({ width: null, height: null })).toBe("landscape");
    expect(imageFrame({ width: 0, height: 500 })).toBe("landscape");
  });
});
