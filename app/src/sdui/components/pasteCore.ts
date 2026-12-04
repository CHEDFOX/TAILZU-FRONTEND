/**
 * What the box's own Paste hands over (modules/tulmi-paste; components/pasteKey.tsx), free of react-native so it is tested on its
 * own (pasteCore.test.ts): the native side's list kept to files in our cache, and each sent through the box's on.onPasteFiles in
 * turn.
 */
/** A file the box's own Paste made: in our cache, under the name it is sent with. */
export interface PastedFile { uri: string; name: string; mime: string; size: number }

/** The most files one paste puts on a message (the ask door takes 8). */
const MOST = 8;

/** What the native side said, kept to files in our cache with a name and a kind: anything else is dropped. */
export function cleanPasted(said: unknown): PastedFile[] {
  if (!Array.isArray(said)) return [];
  return said.flatMap((f): PastedFile[] => {
    const o = (f ?? {}) as Record<string, unknown>;
    if (typeof o.uri !== "string" || !o.uri.startsWith("file://")) return [];
    const mime = typeof o.mime === "string" && /^(image|video)\/[\w.+-]+$/.test(o.mime) ? o.mime : "";
    if (!mime) return [];
    const name = typeof o.name === "string" && o.name.trim() ? o.name.trim().slice(0, 120) : "Pasted picture";
    return [{ uri: o.uri, name, mime, size: Number(o.size) > 0 ? Number(o.size) : 0 }];
  }).slice(0, MOST);
}

/** Each pasted file through the box's on.onPasteFiles, one after another (a new upload would stop the one before it). */
export async function sendPasted(fire: (event: "onPasteFiles", value?: unknown) => void | Promise<void>, files: readonly PastedFile[]): Promise<void> {
  for (const file of files) {
    try { await fire("onPasteFiles", { file }); } catch { /* the action says what went wrong itself */ }
  }
}

/*
 * THE LONG PRESS'S PASTE, OVER THE AIR (pasteKey.tsx usePasteHold, PasteBubble). A build without modules/tulmi-paste cannot
 * make the box's own Paste take a picture, so a long press in the box puts up our Paste bubble over the spot pressed, as the
 * system's menu would. These are its rules, free of react-native.
 */

/** What is on the clipboard, asked without reading it (expo-clipboard hasImageAsync, hasStringAsync). */
export interface Clip { image: boolean; words: boolean }
export const NO_CLIP: Clip = { image: false, words: false };

/** How long a press must be to count as a long press (the system's own is about half a second). */
export const HOLD_MS = 450;

/**
 * Whether a press this long puts the bubble up: a long press, a picture on the clipboard, and no words (words paste through the
 * box's own Paste, as they always did; pasted words stay words).
 */
export function holdShows(heldMs: number, clip: Clip, holdMs: number = HOLD_MS): boolean {
  return heldMs >= holdMs && clip.image && !clip.words;
}

/**
 * Whether the box's own menu is hidden: only when it could offer nothing of use, an empty box with only a picture copied
 * (iOS shows no Paste for a picture; Android shows one that pastes nothing). With words in the box it stays, for Cut and Copy.
 */
export function hidesMenu(clip: Clip, text: string): boolean {
  return clip.image && !clip.words && !text;
}

/**
 * Where the bubble sits in its row: over the press in an empty box; in a box with words (whose own menu comes up at the press)
 * at the far side from it, so the two do not cover each other. `tail` is where its point is, from the bubble's left.
 */
export function bubbleSpot(o: { at: number; rowX: number; rowW: number; width: number; empty: boolean }): { left: number; tail: number } {
  const edge = 8;
  const most = Math.max(edge, o.rowW - o.width - edge);
  const x = o.at - o.rowX;
  if (!o.empty) return { left: x < o.rowW / 2 ? most : edge, tail: o.width / 2 };
  const left = Math.min(most, Math.max(edge, x - o.width / 2));
  return { left, tail: Math.min(o.width - 12, Math.max(12, x - left)) };
}
