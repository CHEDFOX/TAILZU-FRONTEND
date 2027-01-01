/**
 * QUIET PHONE, AS MUCH OF IT AS THIS SIDE KNOWS (TAILZU-BACKEND docs/quiet-phone.md). Free of react-native, so it is tested on its own.
 *
 * It is an opt-in Android home screen whose apps, rules, time and notifications live in native code in a process of their own. This
 * side can ask whether this binary and this phone can have it, and open its screen. Nothing else crosses over.
 */
import { QUIET_PHONE_CAPABILITY } from "../sdui/types.ts";

export interface QuietFound {
  quietState?: () => unknown;
  quietOpen?: () => unknown;
}

/** Said only when both functions are in this binary and the binary says this phone can: a build without the switch is "unavailable". */
export function quietCapsFrom(found: QuietFound | null): string[] {
  try {
    if (typeof found?.quietOpen !== "function" || typeof found.quietState !== "function") return [];
    const s = found.quietState();
    return s === "on" || s === "off" ? [QUIET_PHONE_CAPABILITY] : [];
  } catch {
    return [];
  }
}

export function quietOpenFrom(found: QuietFound | null): { outcome: "opened" | "unavailable" } {
  try {
    return { outcome: quietCapsFrom(found).length > 0 && found?.quietOpen?.() === true ? "opened" : "unavailable" };
  } catch {
    return { outcome: "unavailable" };
  }
}
