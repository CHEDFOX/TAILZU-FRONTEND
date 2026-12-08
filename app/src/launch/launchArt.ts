/**
 * THE SERVER'S ART, ON THE PHONE. The launch plays before anything is fetched, so art the server names in
 * app.splash.look (launchCore readLook) is drawn from files kept here, never from the network: artNow says, at once,
 * whether every one of a look's images is on the phone, and fetchArt (after a launch, with the fresh knobs) fetches
 * what is missing and drops what no look names any more. A change of art shows from the launch after the one that
 * fetched it. An image that is not a PNG, is too big or does not arrive is not kept, and the build's own art stands.
 */
import { Directory, File, Paths } from "expo-file-system";
import { getBaseUrl } from "../storage";
import { ART_MAX_BYTES, artFile, isPng, type Art, type Look } from "./launchCore";

const DIR = "launch-art";
const dir = (): Directory => new Directory(Paths.document, DIR);
const fileOf = (url: string): File => new File(dir(), artFile(url));
const PARTS: readonly (keyof Art)[] = ["glass", "light", "frame"];

/** The look's three images as file URIs on the phone, or null when any one is not there (then the build's art). */
export function artNow(look: Look): Art | null {
  if (!look.art) return null;
  try {
    const files = PARTS.map((k) => fileOf(look.art![k]));
    if (!files.every((f) => f.exists && (f.size ?? 0) > 8)) return null;
    return { glass: files[0]!.uri, light: files[1]!.uri, frame: files[2]!.uri };
  } catch {
    return null;
  }
}

let fetching = false;

/** Fetch what the look's art is missing, and drop every kept image it does not name. Never throws. */
export async function fetchArt(look: Look): Promise<void> {
  if (fetching) return;
  fetching = true;
  try {
    const d = dir();
    if (!d.exists) d.create({ intermediates: true, idempotent: true });
    const keep = new Set(look.art ? PARTS.map((k) => artFile(look.art![k])) : []);
    for (const item of d.list()) {
      if (item instanceof File && !keep.has(item.name)) { try { item.delete(); } catch { /* next time */ } }
    }
    if (!look.art) return;
    const base = (await getBaseUrl()).replace(/\/$/, "");
    for (const k of PARTS) {
      const url = look.art[k], dest = fileOf(url);
      if (dest.exists && (dest.size ?? 0) > 8) continue;
      const tmp = new File(Paths.cache, `${artFile(url)}.part`);
      try {
        if (tmp.exists) tmp.delete();
        const got = await File.downloadFileAsync(url.startsWith("/") ? base + url : url, tmp, { idempotent: true });
        if (!(got.size <= ART_MAX_BYTES) || !isPng(await got.bytes())) { got.delete(); continue; }
        if (dest.exists) dest.delete();
        got.move(dest);
      } catch {
        try { if (tmp.exists) tmp.delete(); } catch { /* the cache is the system's to clear */ }
      }
    }
  } catch {
    /* the build's art stands */
  } finally {
    fetching = false;
  }
}
