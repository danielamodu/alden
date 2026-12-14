const SIGNED_IN_KEY = "alden:signed_in";
const LEGACY_RETURNING_KEY = "alden:returning_user";
const ACTIVE_PROFILE_KEY = "alden:active_profile";
const PROFILE_PREFIX = "alden:profile:";

export type OnboardingCorridor = "IDR" | "NGN" | "PHP";
export type OnboardingRole = "customer" | "agent";

export interface AldenProfile {
  address: string;
  corridor: OnboardingCorridor;
  role: OnboardingRole;
  payoutRail?: string;
  payoutAccount?: string;
  deskName?: string;
  completedAt: string;
}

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
    window.localStorage.removeItem(ACTIVE_PROFILE_KEY);
  } catch {
    // Ignore storage errors.
  }
}

export function getOnboardingProfile(
  address?: string | null,
): AldenProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = address
      ? window.localStorage.getItem(`${PROFILE_PREFIX}${address}`)
      : window.localStorage.getItem(ACTIVE_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AldenProfile>;
    if (
      !parsed ||
      typeof parsed.address !== "string" ||
      (parsed.corridor !== "IDR" &&
        parsed.corridor !== "NGN" &&
        parsed.corridor !== "PHP") ||
      (parsed.role !== "customer" && parsed.role !== "agent")
    ) {
      return null;
    }
    return {
      address: parsed.address,
      corridor: parsed.corridor,
      role: parsed.role,
      payoutRail:
        typeof parsed.payoutRail === "string" ? parsed.payoutRail : undefined,
      payoutAccount:
        typeof parsed.payoutAccount === "string"
          ? parsed.payoutAccount
          : undefined,
      deskName:
        typeof parsed.deskName === "string" ? parsed.deskName : undefined,
      completedAt:
        typeof parsed.completedAt === "string" ? parsed.completedAt : "",
    };
  } catch {
    return null;
  }
}

export function saveOnboardingProfile(profile: AldenProfile): void {
  if (typeof window === "undefined") return;
  try {
    const payload = JSON.stringify(profile);
    if (profile.address) {
      window.localStorage.setItem(`${PROFILE_PREFIX}${profile.address}`, payload);
    }
    window.localStorage.setItem(ACTIVE_PROFILE_KEY, payload);
    markReturningUser();
  } catch {
    // Ignore storage quota errors in restricted browsing modes.
  }
}

export function hasCompletedOnboarding(address: string): boolean {
  if (!address) return false;
  return getOnboardingProfile(address) !== null;
}

export function getPreferredEntryHref():
  | "/login"
  | "/onboarding"
  | "/dashboard"
  | "/agent" {
  if (!isReturningUser()) return "/login";
  const profile = getOnboardingProfile();
  if (!profile || !profile.completedAt) return "/onboarding";
  return profile.role === "agent" ? "/agent" : "/dashboard";
}
