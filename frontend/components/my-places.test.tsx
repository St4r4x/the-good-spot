// @vitest-environment jsdom
import { searchMyPlaces } from "@/lib/my-place-search";
import type { MyPlace } from "@/lib/my-places";
import type { Suggestion } from "@/lib/suggestions";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MyPlaces, type MyPlacesProps } from "./my-places";

vi.mock("@/lib/my-place-search", () => ({ searchMyPlaces: vi.fn() }));

const CLUB = {
  name: "4PADEL Rive",
  detail: "Padel · 7 Rue du Lac, Ville-sur-Lac",
  text: "7 Rue du Lac, 92999 Ville-sur-Lac",
  lat: 48.88,
  lon: 2.33,
  label: "4PADEL Rive",
};
const HOUSE = {
  name: "5 Rue du Lac",
  detail: "92999 Ville-sur-Lac",
  text: "5 Rue du Lac, 92999 Ville-sur-Lac",
  lat: 48.87,
  lon: 2.33,
};
const SAVED: MyPlace = { id: "p1", name: "Piscine", address: "1 Rue du Bassin, 92999 Ville-sur-Lac", lat: 48.9, lon: 2.35 };
const NEAR = { lat: 48.86, lon: 2.34 };

const onSave = vi.fn<MyPlacesProps["onSave"]>();
beforeEach(() => {
  onSave.mockReset().mockResolvedValue(null);
  vi.mocked(searchMyPlaces).mockReset().mockResolvedValue([CLUB, HOUSE]);
  vi.stubGlobal("fetch", async () =>
    Response.json({
      features: [
        { geometry: { coordinates: [2.33, 48.87] }, properties: { type: "street", name: "Rue du Lac", postcode: "92999", city: "Ville-sur-Lac" } },
      ],
    })
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function Places({ places = [] }: { places?: MyPlace[] }) {
  const [editing, setEditing] = useState<string | null>(null);
  const props = { places, editing, onSave, near: NEAR, error: null, onRemove: () => {} };
  return <MyPlaces {...props} onEditingChange={setEditing} />;
}
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const field = () => screen.getByRole<HTMLInputElement>("combobox", { name: "Lieu ou adresse" });
const nameField = () => screen.getByLabelText<HTMLInputElement>("Nom");
const add = () => {
  render(<Places />);
  press("Ajouter un lieu");
};
const type = (value: string) => {
  fireEvent.focus(field());
  fireEvent.change(field(), { target: { value } });
};
const choose = async (name: RegExp) => fireEvent.click(await screen.findByRole("option", { name }));
const saved = () => onSave.mock.calls.map(([draft]) => draft);

it("fills everything from a place that is chosen by its name", async () => {
  add();
  expect(document.activeElement).toBe(field());
  type("4 padel");
  const option = await screen.findByRole("option", { name: /^4PADEL/ });
  expect(option.textContent).toBe("4PADEL RivePadel · 7 Rue du Lac, Ville-sur-Lac");
  expect(vi.mocked(searchMyPlaces)).toHaveBeenLastCalledWith("4 padel", NEAR);
  fireEvent.click(option);
  expect(field().value).toBe(CLUB.text);
  expect(nameField().value).toBe("4PADEL Rive");
  // There is only this left to do, without the keyboard of the phone.
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Ajouter ce lieu" }));
  press("Ajouter ce lieu");
  await waitFor(() => expect(saved()).toEqual([{ name: "4PADEL Rive", address: CLUB.text, at: { lat: 48.88, lon: 2.33 } }]));
});

it("asks how to call an address", async () => {
  add();
  type("5 rue du lac");
  await choose(/^5 Rue/);
  expect(nameField().value).toBe("");
  expect(document.activeElement).toBe(nameField());
  fireEvent.change(nameField(), { target: { value: " Chez Léa " } });
  press("Ajouter ce lieu");
  await waitFor(() => expect(saved()).toEqual([{ name: "Chez Léa", address: HOUSE.text, at: { lat: 48.87, lon: 2.33 } }]));
});

it("keeps a name that was typed, not one that came with another place", async () => {
  add();
  type("4 padel");
  await choose(/^4PADEL/);
  type("5 rue du lac");
  await choose(/^5 Rue/);
  expect(nameField().value).toBe("");
  fireEvent.change(nameField(), { target: { value: "Chez Léa" } });
  type("4 padel");
  await choose(/^4PADEL/);
  expect(nameField().value).toBe("Chez Léa");
});

it("takes an address that is typed, once it is known where", async () => {
  add();
  fireEvent.change(nameField(), { target: { value: "Club" } });
  type("rue du lac");
  press("Ajouter ce lieu");
  expect((await screen.findByRole("alert")).textContent).toMatch(/^Choisissez dans la liste/);
  expect(field().getAttribute("aria-invalid")).toBe("true");
  expect(document.activeElement).toBe(field());
  expect(onSave).not.toHaveBeenCalled();
  type("rue du lac, 92999 Ville-sur-Lac");
  expect(screen.queryByRole("alert")).toBeNull();
  press("Ajouter ce lieu");
  await waitFor(() => expect(saved()).toEqual([{ name: "Club", address: "rue du lac, 92999 Ville-sur-Lac", at: null }]));
});

it("says when there is nothing, or no answer", async () => {
  vi.mocked(searchMyPlaces).mockResolvedValue([]);
  add();
  expect(screen.queryByRole("status")).toBeNull();
  type("club inconnu");
  expect(screen.getByRole("status").textContent).toBe("Recherche…");
  await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/^Rien de ce nom/));
  vi.mocked(searchMyPlaces).mockRejectedValue(new Error());
  type("club inconn");
  await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/^La recherche ne répond pas/));
});

it("does not say that there is nothing before it knows", async () => {
  vi.mocked(searchMyPlaces).mockResolvedValue([]);
  add();
  type("");
  await waitFor(() => expect(searchMyPlaces).toHaveBeenCalled());
  await act(async () => {});
  let answer: (found: Suggestion[]) => void = () => {};
  vi.mocked(searchMyPlaces).mockReturnValue(new Promise((resolve) => (answer = resolve)));
  type("4 padel");
  expect(screen.getByRole("status").textContent).toBe("Recherche…");
  await waitFor(() => expect(searchMyPlaces).toHaveBeenLastCalledWith("4 padel", NEAR));
  expect(screen.getByRole("status").textContent).toBe("Recherche…");
  // Enter waits for the answer: the form is not ready to be sent.
  expect(fireEvent.keyDown(field(), { key: "Enter" })).toBe(false);
  await act(async () => answer([CLUB]));
  expect(screen.queryByRole("status")).toBeNull();
  fireEvent.keyDown(field(), { key: "Enter" });
  expect(field().value).toBe(CLUB.text);
});

it("only changes the name of a place that stays there", async () => {
  render(<Places places={[SAVED]} />);
  press("Modifier Piscine");
  expect(document.activeElement).toBe(nameField());
  expect(field().value).toBe(SAVED.address);
  fireEvent.change(nameField(), { target: { value: "Bassin" } });
  // Changed their mind.
  type("5 rue");
  type(SAVED.address);
  press("Enregistrer");
  await waitFor(() => expect(saved()).toEqual([{ name: "Bassin", address: SAVED.address, at: { lat: 48.9, lon: 2.35 } }]));
});
