// @vitest-environment jsdom
import type { Suggestion } from "@/lib/suggestions";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AddressInput } from "./address-input";

const found = (name: string, city: string) => ({
  geometry: { coordinates: [2.33, 48.87] },
  properties: { type: "street", name, postcode: "92999", city },
});

const fetchMock = vi.fn<(url: string) => Promise<unknown>>();
const answer = (...features: object[]) => ({ ok: true, json: async () => ({ features }) });

beforeEach(() => {
  fetchMock
    .mockReset()
    .mockResolvedValue(answer(found("Rue du Lac", "Ville-sur-Lac"), found("Rue du Lac", "Lac-le-Vieux")));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
function Field({ start = "" }: { start?: string }) {
  const [text, setText] = useState(start);
  const [chosen, setChosen] = useState<Suggestion | null>(null);
  return (
    <form onSubmit={onSubmit}>
      <label htmlFor="a">Adresse</label>
      <AddressInput
        id="a"
        value={text}
        onChange={(value, suggestion) => {
          setText(value);
          setChosen(suggestion);
        }}
        isChosen={chosen !== null}
      />
    </form>
  );
}

const input = () => screen.getByRole<HTMLInputElement>("combobox", { name: "Adresse" });
const type = (value: string) => {
  fireEvent.focus(input());
  fireEvent.change(input(), { target: { value } });
};
const options = () => screen.queryAllByRole("option").map((option) => option.textContent);

it("offers addresses, and writes the chosen one with its town", async () => {
  render(<Field />);
  type("5 rue du l");
  await waitFor(() => expect(options()).toEqual(["5 Rue du Lac92999 Ville-sur-Lac", "5 Rue du Lac92999 Lac-le-Vieux"]));
  expect(input().getAttribute("aria-expanded")).toBe("true");
  fireEvent.click(screen.getAllByRole("option")[1]);
  expect(input().value).toBe("5 Rue du Lac, 92999 Lac-le-Vieux");
  expect(screen.getByRole("img", { name: "Adresse trouvée" })).toBeTruthy();
  expect(options()).toEqual([]);
  type("6 rue du lac");
  expect(screen.queryByRole("img", { name: "Adresse trouvée" })).toBeNull();
});

it("can be used with the keyboard alone", async () => {
  render(<Field />);
  type("rue du l");
  await waitFor(() => expect(options()).toHaveLength(2));
  const press = (key: string) => fireEvent.keyDown(input(), { key });
  press("ArrowUp");
  expect(screen.getAllByRole("option")[1].getAttribute("aria-selected")).toBe("true");
  press("ArrowDown");
  expect(input().getAttribute("aria-activedescendant")).toBe(screen.getAllByRole("option")[0].id);
  // Not sent: this one chooses.
  expect(press("Enter")).toBe(false);
  expect(input().value).toBe("Rue du Lac, 92999 Ville-sur-Lac");
  // With nothing to choose, it is for the form.
  expect(press("Enter")).toBe(true);
});

it("closes the list, and gives it again on the way back", async () => {
  render(<Field />);
  type("rue du l");
  await waitFor(() => expect(options()).toHaveLength(2));
  fireEvent.keyDown(input(), { key: "Escape" });
  expect(options()).toEqual([]);
  fireEvent.blur(input());
  fireEvent.focus(input());
  expect(options()).toHaveLength(2);
  fireEvent.blur(input());
  expect(options()).toEqual([]);
});

it("asks once they stop typing, and only keeps the last answer", async () => {
  render(<Field />);
  type("rue");
  type("rue du");
  type("rue du l");
  await waitFor(() => expect(options()).toHaveLength(2));
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("lets them type on when the service does not answer", async () => {
  fetchMock.mockRejectedValue(new Error("offline"));
  render(<Field />);
  type("rue du lac");
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  expect(input().value).toBe("rue du lac");
  expect(options()).toEqual([]);
});
