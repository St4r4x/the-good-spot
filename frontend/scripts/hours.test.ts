import { describe, expect, it } from "vitest";
import { openingHours } from "./hours.mjs";

// Without the spaces that do not break, to read easily.
const shown = (text: string) =>
  openingHours(text)?.map(([days, times]) => `${days} : ${times}`.replace(/\u00a0/g, " ")) ?? null;

describe("openingHours", () => {
  it("puts together the days that are the same", () => {
    expect(shown("Mo-Sa 08:30-20:00; Su 09:00-13:00")).toEqual([
      "Lun – sam : 8 h 30 – 20 h",
      "Dim : 9 h – 13 h",
    ]);
    expect(shown("Mo-Th,Sa 09:00-19:00; Fr 09:00-18:00")).toEqual([
      "Lun – jeu, sam : 9 h – 19 h",
      "Ven : 9 h – 18 h",
      "Dim : fermé",
    ]);
    expect(shown("Mo-Su 07:00-21:00")).toEqual(["Tous les jours : 7 h – 21 h"]);
    expect(shown("07:00-21:00")).toEqual(["Tous les jours : 7 h – 21 h"]);
  });

  it("says when it is closed, last", () => {
    expect(shown("We,Sa 08:00-13:00")).toEqual([
      "Mer, sam : 8 h – 13 h",
      "Lun – mar, jeu – ven, dim : fermé",
    ]);
    expect(shown("Mo off; Tu-Su 10:00-18:00")).toEqual(["Mar – dim : 10 h – 18 h", "Lun : fermé"]);
  });

  it("knows several times in a day, midnight and the whole day", () => {
    expect(shown("Mo-Su 12:00-14:30,19:00-24:00")).toEqual([
      "Tous les jours : 12 h – 14 h 30, 19 h – minuit",
    ]);
    expect(shown("Mo-Su 18:00-02:00")).toEqual(["Tous les jours : 18 h – 2 h"]);
    expect(shown("24/7")).toEqual(["Tous les jours : 24 h sur 24"]);
    expect(shown("Mo-Su 00:00-24:00")).toEqual(["Tous les jours : 24 h sur 24"]);
  });

  it("replaces a day after a semicolon, and adds to it after a comma", () => {
    expect(shown("Mo-Su 10:00-20:00; Su 10:00-13:00")).toEqual([
      "Lun – sam : 10 h – 20 h",
      "Dim : 10 h – 13 h",
    ]);
    expect(shown("Mo-Su 19:00-23:00, Sa,Su 12:00-15:00")).toEqual([
      "Lun – ven : 19 h – 23 h",
      "Sam – dim : 12 h – 15 h, 19 h – 23 h",
    ]);
    expect(shown("Mo-Su 10:00-20:00, Fr 18:00-22:00")).toEqual([
      "Lun – jeu, sam – dim : 10 h – 20 h",
      "Ven : 10 h – 22 h",
    ]);
  });

  it("adds up lunch and dinner when each has its rule", () => {
    expect(shown("Mo-Sa 12:00-14:30; Tu-Sa 19:00-22:00")).toEqual([
      "Lun : 12 h – 14 h 30",
      "Mar – sam : 12 h – 14 h 30, 19 h – 22 h",
      "Dim : fermé",
    ]);
  });

  it("keeps each time on one line", () => {
    expect(openingHours("Mo-Su 08:30-20:00")).toEqual([
      ["Tous les jours", "8\u00a0h\u00a030\u00a0–\u00a020\u00a0h"],
    ]);
  });

  it("goes from Sunday to Monday", () => {
    expect(shown("Sa-Mo 10:00-12:00")).toEqual(["Lun, sam – dim : 10 h – 12 h", "Mar – ven : fermé"]);
  });

  it("leaves out the days that are exceptions", () => {
    const usual = ["Lun – sam : 9 h – 19 h", "Dim : fermé"];
    expect(shown("Mo-Sa 09:00-19:00; PH off")).toEqual(usual);
    expect(shown("Mo-Sa 09:00-19:00; Su,PH closed")).toEqual(usual);
    expect(shown("Mo-Sa 09:00-19:00; SH Mo-Fr 10:00-12:00")).toBeNull();
    expect(shown("Mo-Sa 09:00-19:00; Jan 01 off; 2026 Dec 24 09:00-17:00; Aug closed")).toEqual(usual);
  });

  it("tolerates how people write", () => {
    expect(shown("Mo-Sa  9:00 - 19:00 ;")).toEqual(["Lun – sam : 9 h – 19 h", "Dim : fermé"]);
    expect(shown("Mo - Sa: 09:00-19:00")).toEqual(["Lun – sam : 9 h – 19 h", "Dim : fermé"]);
  });

  it("says nothing rather than something wrong", () => {
    for (const text of [
      "Apr-Sep 08:00-20:00; Oct-Mar 08:00-18:00",
      "sunrise-sunset",
      "Mo-Fr 08:00-12:00 \"sur rendez-vous\"",
      "Mo-Su 08:00,22:00",
      "Mo-Sa 09:00-19:00; Su",
      "Mo-Fr 25:00-27:00",
      "week 13-44 We-Su 10:30-18:30",
      "11:30-23:00; Mo-Th 15:00-18:30 closed",
      "closed",
      "",
    ]) {
      expect(shown(text), text).toBeNull();
    }
  });
});
