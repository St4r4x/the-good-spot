// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SavedWorkplaces } from "@/lib/sync";
import { WorkplaceForm } from "./workplace-form";

afterEach(cleanup);

const SHARED: SavedWorkplaces = {
  address1: "1 rue A",
  address2: "2 rue B",
  minutes: "40",
  modes: ["bicycle"],
};

function renderForm(initialWorkplaces: SavedWorkplaces) {
  const onSubmit = vi.fn();
  render(
    <WorkplaceForm
      onSubmit={onSubmit}
      isLoading={false}
      resolved={[null, null]}
      error={null}
      initialWorkplaces={initialWorkplaces}
    />
  );
  return onSubmit;
}

const submitButton = () => screen.getByRole("button", { name: "Calculer la zone" });
const separateToggle = () =>
  screen.getByLabelText("Réglages différents pour chacun") as HTMLInputElement;
const trip = (n: 1 | 2) =>
  within(screen.getByRole("group", { name: `Trajet vers le lieu ${n}` }));

describe("WorkplaceForm", () => {
  it("submits shared settings by default", () => {
    const onSubmit = renderForm(SHARED);
    expect(separateToggle().checked).toBe(false);
    fireEvent.click(submitButton());
    expect(onSubmit).toHaveBeenCalledWith(SHARED);
  });

  it("prefills the second workplace with the shared settings when separating", () => {
    const onSubmit = renderForm(SHARED);
    fireEvent.click(separateToggle());
    expect(trip(2).getByRole("button", { name: "Vélo", pressed: true })).toBeTruthy();
    fireEvent.change(trip(2).getByLabelText(/^Max/), { target: { value: "15" } });
    fireEvent.click(submitButton());
    expect(onSubmit).toHaveBeenCalledWith({
      ...SHARED,
      settings2: { minutes: "15", modes: ["bicycle"] },
    });
  });

  it("opens separated when the saved settings are, and can go back to shared", () => {
    const onSubmit = renderForm({ ...SHARED, settings2: { minutes: "15", modes: ["walk"] } });
    expect(separateToggle().checked).toBe(true);
    fireEvent.click(separateToggle());
    fireEvent.click(submitButton());
    expect(onSubmit.mock.calls[0][0].settings2).toBeUndefined();
  });

  it("cannot be submitted when either workplace has no mode", () => {
    renderForm({ ...SHARED, settings2: { minutes: "15", modes: ["walk"] } });
    fireEvent.click(trip(2).getByRole("button", { name: "Marche" }));
    expect(submitButton().hasAttribute("disabled")).toBe(true);
  });

  it("names the trips after the people once their first names are given", () => {
    const onSubmit = renderForm(SHARED);
    fireEvent.change(screen.getByLabelText(/^Son prénom/), { target: { value: "Karim" } });
    fireEvent.click(separateToggle());
    expect(screen.getByRole("group", { name: "Trajet de Karim" })).toBeTruthy();
    fireEvent.click(submitButton());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ name2: "Karim" });
  });
});
