const SIGNED_IN_KEY = "alden:signed_in";
const LEGACY_RETURNING_KEY = "alden:returning_user";

export function isReturningUser(): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.removeItem(LEGACY_RETURNING_KEY);
    return window.localStorage.getItem(SIGNED_IN_KEY) === "1";
  } catch {
    return false;
  }
}

export function markReturningUser(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SIGNED_IN_KEY, "1");
  } catch {
    // Ignore storage quota errors in restricted browsing modes.
  }
}

export function clearReturningUser(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SIGNED_IN_KEY);
    window.localStorage.removeItem(LEGACY_RETURNING_KEY);
  } catch {
    // Ignore storage errors.
  }
}
