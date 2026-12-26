import { describe, expect, it } from "vitest";
import { streetKey, townKey } from "./street";

describe("streetKey", () => {
  it("is the same for every way to write a street", () => {
    for (const [one, other] of [
      ["Rue de l’Église", "R DE L EGLISE"],
      ["Avenue du Général Leclerc", "AV GAL LECLERC"],
      ["Rue du Sacré-Cœur", "RUE DU SACRE COEUR"],
      ["Rue Mare à l'Âne", "RUE DE LA MARE A L ANE"],
      ["Saint-Rémy", "ST REMY"],
    ]) {
      expect(streetKey(one), one).toBe(streetKey(other));
    }
  });

  it("is not for another street of the same person", () => {
    expect(streetKey("Rue Victor Hugo")).not.toBe(streetKey("Place Victor Hugo"));
  });
});

describe("townKey", () => {
  it("takes each arrondissement of Paris as a town", () => {
    expect(townKey("PARIS 1ER ARRONDISSEMENT")).toBe("paris 1");
    expect(townKey("Paris  4e  Arrondissement")).toBe(townKey("Paris 4e"));
    expect(townKey("L'Haÿ-les-Roses")).toBe("hay roses");
  });
});
