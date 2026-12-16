/**
 * WHICH SHAPE THE VESSEL TAKES for a screen being opened (ScreenSkeleton.tsx). Pure and cheap: a lookup, run on
 * every render of the vessel.
 *
 *   chat   Talk: bubbles down the page and the input pill at the bottom.
 *   list   Activities and the other lists: a section label, then rows of avatar, two lines and a time.
 *   grid   The Wall: a head and a stack of boxes of varied heights.
 *   page   Anything else: a head, a title, a few cards. Today's generic shape, and the fallback.
 *
 * Resolution, first that answers: the server's `ui.skeleton.kinds` knob (a map of screenId to kind, so a screen can be
 * re-shaped, or a new one given a shape, without an app release), then the built-in table below, then "page".
 */
import { obj } from "../knobs.ts";

export type SkeletonKind = "chat" | "list" | "grid" | "page";

const KINDS: readonly SkeletonKind[] = ["chat", "list", "grid", "page"];

function isKind(v: unknown): v is SkeletonKind {
  return typeof v === "string" && (KINDS as readonly string[]).includes(v);
}

/**
 * The shapes the app knows without being told: the four tabs, each drawn beside its real screen to check it. Any other
 * screen is given one by the server's knob, or gets the generic page, never a guess from its name.
 */
const DEFAULTS: Readonly<Record<string, SkeletonKind>> = {
  "bots.talk": "chat",
  "bots.activities": "list",
  "bots.wall": "grid",
  "bots.you": "page",
};

export function skeletonKindFor(screenId: string | undefined): SkeletonKind {
  if (!screenId) return "page";
  const served = obj<Record<string, unknown>>("ui.skeleton.kinds", {})[screenId];
  if (isKind(served)) return served;
  // Own-property check: a screen id of "constructor" or "toString" must not find anything on the prototype.
  return Object.hasOwn(DEFAULTS, screenId) ? DEFAULTS[screenId]! : "page";
}
