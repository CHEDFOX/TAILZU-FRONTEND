/**
 * THE SCREENS THAT HAVE GONE, by their Store (the shell's ScreenHost says so). What such a screen still had on its way, an answer
 * from the server or the end of a spoken line, opens no microphone and makes no sound: nothing on show could stop it.
 *
 * Only ScreenHost's screens go. A Store of anything else that runs actions (a launch card, the sign-in, a link) is never in here.
 */
const gone = new WeakSet<object>();

/** On show: for the first time, or again with the Store it kept (live.ts). */
export function screenShown(owner: object): void {
  gone.delete(owner);
}

export function screenLeft(owner: object): void {
  gone.add(owner);
}

export function hasGone(owner: unknown): boolean {
  return typeof owner === "object" && owner !== null && gone.has(owner);
}
