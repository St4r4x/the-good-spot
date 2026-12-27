// Used by the tests only.
import { act, createEvent, fireEvent } from "@testing-library/react";

type Point = [number, number];
type Kind = "touchStart" | "touchMove" | "touchEnd" | "touchCancel";

// `at` is where each finger is.
export function touch(element: Element, kind: Kind, at: Point[]) {
  const event = createEvent[kind](element);
  const touches = at.map(([clientX, clientY]) => ({ clientX, clientY }));
  Object.defineProperty(event, "touches", { value: touches });
  act(() => void fireEvent(element, event));
  return event;
}

export const press = (element: Element) => touch(element, "touchStart", [[200, 200]]);
export const move = (element: Element, at: Point) => touch(element, "touchMove", [at]);
export const lift = (element: Element) => touch(element, "touchEnd", []);
export const interrupt = (element: Element) => touch(element, "touchCancel", []);

// A whole gesture. The finger goes that far from where it was put.
export function drag(element: Element, [x, y]: Point) {
  press(element);
  move(element, [200 + x / 2, 200 + y / 2]);
  move(element, [200 + x, 200 + y]);
  lift(element);
}
