import { expect, it } from "vitest";
import { peopleErrors, travelErrors } from "./search-errors";
import type { SavedWorkplaces } from "./sync";

const SEARCH: SavedWorkplaces = {
  name1: "Léa",
  address1: "1 rue A",
  address2: "2 rue B",
  minutes: "30",
  modes: ["transit"],
  arriveAt: "09:00",
};

it("asks for both addresses, and for a first name when it is needed", () => {
  expect(peopleErrors(SEARCH, true)).toEqual({});
  const empty = { ...SEARCH, name1: " ", address1: "", address2: " " };
  expect(Object.keys(peopleErrors(empty, true))).toEqual(["name1", "address1", "address2"]);
  expect(Object.keys(peopleErrors(empty, false))).toEqual(["address1", "address2"]);
});

it("asks for a way to go and a duration the zone can be computed for", () => {
  expect(travelErrors(SEARCH)).toEqual({});
  expect(travelErrors({ ...SEARCH, modes: [] })).toEqual({ modes1: expect.stringMatching(/au moins un/) });
  for (const minutes of ["", "0", "61", "12.5", "abc"]) {
    expect(travelErrors({ ...SEARCH, minutes }), minutes).toEqual({
      minutes1: "Indiquez une durée de 1 à 60 minutes.",
    });
  }
});

it("only asks when to arrive for public transport", () => {
  expect(travelErrors({ ...SEARCH, arriveAt: "" })).toEqual({ arrival1: expect.stringMatching(/heure/) });
  expect(travelErrors({ ...SEARCH, arriveAt: "", modes: ["walk"] })).toEqual({});
});

it("checks the settings of each when they are not the same", () => {
  const settings2 = { minutes: "0", modes: [], arriveAt: "09:00" };
  expect(Object.keys(travelErrors({ ...SEARCH, settings2 }))).toEqual(["minutes2", "modes2"]);
});
