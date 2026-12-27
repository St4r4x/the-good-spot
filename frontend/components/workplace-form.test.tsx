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
  arriveAt: "09:00",
};
const WALK_15 = { minutes: "15", modes: ["walk" as const], arriveAt: "09:00" };

function renderForm(initialWorkplaces: SavedWorkplaces, problem: string | null = null) {
  const onSubmit = vi.fn<(workplaces: SavedWorkplaces) => Promise<string | null>>().mockResolvedValue(problem);
  render(
    <WorkplaceForm
      onSubmit={onSubmit}
      onCancel={() => {}}
      isBusy={false}
      resolved={[null, null]}
      initialWorkplaces={initialWorkplaces}
    />
  );
  return onSubmit;
}

const submitButton = () => screen.getByRole("button", { name: "Calculer la zone" });
const separate = () =>
  fireEvent.click(screen.getByRole("button", { name: "Réglages différents pour chacun" }));
const trip = (n: 1 | 2) =>
  within(screen.getByRole("group", { name: `Trajet vers le lieu ${n}` }));

describe("WorkplaceForm", () => {
  it("submits shared settings by default", () => {
    const onSubmit = renderForm(SHARED);
    fireEvent.click(submitButton());
    expect(onSubmit).toHaveBeenCalledWith(SHARED);
  });

  it("says what went wrong, next to what can be corrected", async () => {
    renderForm(SHARED, "Adresse introuvable");
    fireEvent.click(submitButton());
    expect((await screen.findByRole("alert")).textContent).toBe("Adresse introuvable");
    expect((screen.getByLabelText("Lieu de travail 1") as HTMLInputElement).value).toBe("1 rue A");
  });

  it("prefills the second workplace with the shared settings when separating", () => {
    const onSubmit = renderForm(SHARED);
    separate();
    expect(trip(2).getByRole("button", { name: "Vélo", pressed: true })).toBeTruthy();
    fireEvent.click(trip(2).getByRole("radio", { name: "Autre" }));
    fireEvent.change(trip(2).getByLabelText("Durée, en minutes"), { target: { value: "15" } });
    fireEvent.click(submitButton());
    expect(onSubmit).toHaveBeenCalledWith({
      ...SHARED,
      settings2: { minutes: "15", modes: ["bicycle"], arriveAt: "09:00" },
    });
  });

  it("opens separated when the saved settings are, and can go back to shared", () => {
    const onSubmit = renderForm({ ...SHARED, settings2: WALK_15 });
    fireEvent.click(screen.getByRole("button", { name: "Mêmes réglages pour vous deux" }));
    expect(screen.queryByRole("group", { name: /^Trajet/ })).toBeNull();
    fireEvent.click(submitButton());
    expect(onSubmit.mock.calls[0][0].settings2).toBeUndefined();
  });

  it("says under the field what cannot be computed", () => {
    const onSubmit = renderForm({ ...SHARED, address2: " ", settings2: WALK_15 });
    fireEvent.click(trip(2).getByRole("button", { name: "Marche" }));
    fireEvent.change(trip(2).getByLabelText("Durée, en minutes"), { target: { value: "90" } });
    fireEvent.click(submitButton());
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getAllByRole("alert").map((alert) => alert.textContent)).toEqual([
      "Indiquez son lieu de travail.",
      "Indiquez une durée de 1 à 60 minutes.",
      "Choisissez au moins un moyen de transport.",
    ]);
    expect(document.activeElement).toBe(screen.getByLabelText("Lieu de travail 2"));
  });

  it("offers the usual durations, and any other", () => {
    const onSubmit = renderForm(SHARED);
    const duration = (name: string) => screen.getByRole<HTMLInputElement>("radio", { name });
    expect(duration("Autre").checked).toBe(true);
    expect(screen.getByLabelText<HTMLInputElement>("Durée, en minutes").value).toBe("40");
    fireEvent.click(duration("45 min"));
    expect(screen.queryByLabelText("Durée, en minutes")).toBeNull();
    fireEvent.click(submitButton());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ minutes: "45" });
  });

  it("asks when to arrive only for public transport, the only one with a timetable", () => {
    const onSubmit = renderForm(SHARED);
    expect(screen.queryByLabelText("Arriver au travail à")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Transports" }));
    fireEvent.change(screen.getByLabelText("Arriver au travail à"), { target: { value: "08:30" } });
    fireEvent.click(submitButton());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ arriveAt: "08:30" });
  });

  it("lets each person arrive at their own time", () => {
    const onSubmit = renderForm({ ...SHARED, modes: ["transit"] });
    separate();
    fireEvent.change(trip(2).getByLabelText(/^Arriver au travail à/), {
      target: { value: "10:00" },
    });
    fireEvent.click(submitButton());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      arriveAt: "09:00",
      settings2: { arriveAt: "10:00" },
    });
  });

  it("names the trips after the people once their first names are given", () => {
    const onSubmit = renderForm(SHARED);
    fireEvent.change(screen.getByLabelText(/^Son prénom/), { target: { value: "Karim" } });
    separate();
    expect(screen.getByRole("group", { name: "Trajet de Karim" })).toBeTruthy();
    fireEvent.click(submitButton());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ name2: "Karim" });
  });
});
