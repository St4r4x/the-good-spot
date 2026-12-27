// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NO_ANSWERS } from "./buyer";
import { isInvitePutOff, keepDraft, putOffInvite, readDraft } from "./buyer-memory";

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});
afterEach(() => vi.restoreAllMocks());

describe("what is kept on the device", () => {
  it("keeps the answers of each account until they are erased", () => {
    const form = { ...NO_ANSWERS, people: "3" };
    keepDraft("u1", form);
    expect(readDraft("u1")).toEqual(form);
    expect(readDraft("u2")).toEqual(NO_ANSWERS);
    keepDraft("u1", null);
    expect(readDraft("u1")).toEqual(NO_ANSWERS);
    expect(sessionStorage.length).toBe(0);
  });

  it("remembers that the questions were put off", () => {
    expect(isInvitePutOff()).toBe(false);
    putOffInvite();
    expect(isInvitePutOff()).toBe(true);
  });

  it("does without it where the browser refuses", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("denied");
    });
    keepDraft("u1", NO_ANSWERS);
    putOffInvite();
    expect(readDraft("u1")).toEqual(NO_ANSWERS);
    expect(isInvitePutOff()).toBe(false);
  });
});
