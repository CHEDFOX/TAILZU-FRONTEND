/**
 * Quiet phone: an opt-in home screen made of words, and the person's own rules for the apps that pull at them
 * (TAILZU-BACKEND docs/quiet-phone.md). Android only: Apple allows no other home screen, and gives its app limits only to apps made
 * for that.
 *
 * NOTHING IN src/ IMPORTS THIS FILE. The module was added after the store build that is out, so the app reaches it only through
 * src/device/natives.ts (`tulmiQuiet()`), and a binary without it is null there. These types are the module's own description,
 * kept beside the Kotlin; natives.ts mirrors them.
 *
 * Everything else is native, in a process of its own with no JavaScript in it, and there is no function here that returns an app, a
 * rule, a time or a notification: none of it can reach this side.
 */
export interface TulmiQuietNative {
  /** "unavailable" when the build was made without it or the phone cannot change its home screen. */
  quietState(): "on" | "off" | "unavailable";
  /** Opens its own screen: what it is and one button, or its settings once it is on. False when it cannot. */
  quietOpen(): boolean;
}
