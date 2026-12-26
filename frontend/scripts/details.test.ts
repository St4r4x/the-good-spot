import { describe, expect, it } from "vitest";
import { phoneOf, webOf } from "./details.mjs";

describe("phoneOf", () => {
  it("writes French numbers the same way", () => {
    for (const text of [
      "01 02 03 04 05",
      "0102030405",
      "+33 1 02 03 04 05",
      "+33 (0)1.02.03.04.05",
      "0033102030405",
      "+33 01 02 03 04 05",
      "+33 1 02 03 04 05;+33 6 00 00 00 00",
      "01 02 03 04 05 / 06 00 00 00 00",
    ]) {
      expect(phoneOf(text), text).toBe("01 02 03 04 05");
    }
  });

  it("leaves out what is not one", () => {
    for (const text of [undefined, null, "", "3631", "+44 20 7946 0958", "sur demande"]) {
      expect(phoneOf(text), `${text}`).toBeUndefined();
    }
  });
});

describe("webOf", () => {
  it("gives an address that can be followed", () => {
    expect(webOf("https://lac.example/page?a=1")).toBe("https://lac.example/page?a=1");
    expect(webOf("www.lac.example")).toBe("https://www.lac.example/");
    expect(webOf("http://a.example; http://b.example")).toBe("http://a.example/");
  });

  it("leaves out what is not one", () => {
    for (const text of [undefined, null, "", "non", "javascript:alert(1)", "mailto:a@lac.example", "https://", "un site"]) {
      expect(webOf(text), `${text}`).toBeUndefined();
    }
  });
});
