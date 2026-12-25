import type { WorkplacesRow } from "./sync";

export type ProfileRow = {
  user_id: string;
  first_name: string;
  last_name: string | null;
  created_at: string;
};

// The last name is no longer asked for: left out, so one already saved is kept.
export function profileToUpsert(firstName: string, userId: string) {
  return { user_id: userId, first_name: firstName };
}

// Gates /app: a profile is complete once both the profiles row and the
// workplaces row exist — an incomplete profile is redirected to /onboarding.
export function isOnboardingComplete(
  profileRow: ProfileRow | null,
  workplacesRow: WorkplacesRow | null
): boolean {
  return profileRow != null && workplacesRow != null;
}

type ReadResult<T> = { data: T | null; error: unknown };

// A failed read also comes back with data: null, so it must be told apart from
// a missing row: otherwise an outage sends existing users back to onboarding.
export function accountAccess(
  profile: ReadResult<ProfileRow>,
  workplaces: ReadResult<WorkplacesRow>
): "ready" | "onboarding" | "error" {
  if (profile.error || workplaces.error) return "error";
  return isOnboardingComplete(profile.data, workplaces.data) ? "ready" : "onboarding";
}
