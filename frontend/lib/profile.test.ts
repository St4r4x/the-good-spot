import { describe, expect, it } from "vitest";
import {
  accountAccess,
  isOnboardingComplete,
  profileToUpsert,
  type ProfileRow,
} from "./profile";
import type { WorkplacesRow } from "./sync";

const PROFILE_ROW: ProfileRow = {
  user_id: "u1",
  first_name: "Jamie",
  last_name: null,
  created_at: "2026-07-12T00:00:00Z",
};

const WORKPLACES_ROW: WorkplacesRow = {
  user_id: "u1",
  address1: "1 rue A",
  address2: "2 rue B",
  minutes: 30,
  modes: ["transit"],
  default_poi_groups: [],
  updated_at: "2026-07-12T00:00:00Z",
};

describe("profileToUpsert", () => {
  it("leaves a last name saved earlier untouched", () => {
    expect(profileToUpsert("Jamie", "u1")).toEqual({ user_id: "u1", first_name: "Jamie" });
  });
});

describe("isOnboardingComplete", () => {
  it("is false when the profile row is missing (redirect /app -> /onboarding)", () => {
    expect(isOnboardingComplete(null, WORKPLACES_ROW)).toBe(false);
  });

  it("is false when the workplaces row is missing (redirect /app -> /onboarding)", () => {
    expect(isOnboardingComplete(PROFILE_ROW, null)).toBe(false);
  });

  it("is true when both rows exist (no redirect, /app loads the map)", () => {
    expect(isOnboardingComplete(PROFILE_ROW, WORKPLACES_ROW)).toBe(true);
  });
});

describe("accountAccess", () => {
  const ok = <T,>(data: T) => ({ data, error: null });
  const failed = { data: null, error: { message: "timeout" } };

  it("reports an error, not a missing profile, when either read fails", () => {
    expect(accountAccess(failed, ok(WORKPLACES_ROW))).toBe("error");
    expect(accountAccess(ok(PROFILE_ROW), failed)).toBe("error");
  });

  it("sends a genuinely incomplete account to onboarding", () => {
    expect(accountAccess(ok(null), ok(null))).toBe("onboarding");
    expect(accountAccess(ok(PROFILE_ROW), ok(null))).toBe("onboarding");
  });

  it("is ready when both rows were read", () => {
    expect(accountAccess(ok(PROFILE_ROW), ok(WORKPLACES_ROW))).toBe("ready");
  });
});
