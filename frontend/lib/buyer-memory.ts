import { NO_ANSWERS, type BuyerForm } from "./buyer";

// Both are only a help: a browser can refuse to keep anything.
function attempt<T>(action: () => T, otherwise: T): T {
  try {
    return action();
  } catch {
    return otherwise;
  }
}

const draftKey = (userId: string) => `buyer-draft-${userId}`;

// The answers given until now, before they are all in the account. A phone can close the site
// while they look for their tax notice.
export function readDraft(userId: string): BuyerForm {
  return attempt(
    () => ({ ...NO_ANSWERS, ...JSON.parse(sessionStorage.getItem(draftKey(userId)) ?? "{}") }),
    NO_ANSWERS
  );
}

export function keepDraft(userId: string, form: BuyerForm | null): void {
  attempt(() => {
    if (form) sessionStorage.setItem(draftKey(userId), JSON.stringify(form));
    else sessionStorage.removeItem(draftKey(userId));
  }, undefined);
}

const PUT_OFF_KEY = "aids-put-off";

export const isInvitePutOff = () => attempt(() => localStorage.getItem(PUT_OFF_KEY) !== null, false);
export const putOffInvite = () => attempt(() => localStorage.setItem(PUT_OFF_KEY, "1"), undefined);
