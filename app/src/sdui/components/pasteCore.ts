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
