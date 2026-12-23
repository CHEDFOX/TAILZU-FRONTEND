/**
 * THE APPLE WATCH'S SIGN-IN, FROM THIS PHONE (the rules are watchLinkCore.ts; the watch app is TAILZU-I-WATCH).
 *
 *   refreshWatch()       with the quick-access refresh (launch, coming to the front): when a paired watch has X0 on it, make
 *                        it a key once and hand the watch its link (WatchConnectivity's application context, which reaches
 *                        the watch app even while it is closed). A key the watch said is gone is replaced.
 *   forgetWatchKey()     before the session goes: the key is removed on the server, so the watch's next renewal ends.
 *   forgetWatch()        once it has gone: the watch is told it is signed out, and the key leaves this phone's Keychain.
 *
 * iPhone only. Nothing happens on Android, in Expo Go, or on a binary without the watch (the bridge's functions are absent).
 */
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { clearWatchKeyGone, setWatchLink, watchState } from "../../modules/tulmi-bridge";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "../auth/supabaseConfig";
import { callEndpoint } from "../sdui/client";
import { getBaseUrl, getLanguage } from "../storage";
import { WATCH_KEY_RE, watchLinkJson, watchStep } from "./watchLinkCore";

const KEY = "x0.watch.key";
// This phone's own: a key never moves to another phone in a backup.
const KEEP: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

let inFlight: Promise<void> | null = null;
let lastSent = "";

export function refreshWatch(): Promise<void> {
  if (Platform.OS !== "ios") return Promise.resolve();
  if (inFlight) return inFlight;
  inFlight = (async () => {
    try {
      const held = await SecureStore.getItemAsync(KEY, KEEP).catch(() => null);
      const step = watchStep(watchState(), held);
      if (!step) return;
      let key = held;
      if (step.make) {
        const r = await callEndpoint("POST", "/v1/auth/desktop/key", { name: "Apple Watch", ...(step.replaces ? { replaces: step.replaces } : {}) });
        if (typeof r?.key !== "string" || !WATCH_KEY_RE.test(r.key)) return;
        key = r.key;
        await SecureStore.setItemAsync(KEY, r.key, KEEP);
        clearWatchKeyGone();
        lastSent = "";
      }
      const json = watchLinkJson({
        api: await getBaseUrl(), supabaseUrl: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY, key: key ?? "", lang: (await getLanguage()) ?? undefined,
      });
      if (!json || json === lastSent) return;
      setWatchLink(json);
      lastSent = json;
    } catch {
      // The next refresh tries again; the watch keeps what it has.
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

/** SIGN-OUT, FIRST HALF: the key is removed on the server, at most 2.5 s, so sign-out never waits on it. */
export async function forgetWatchKey(): Promise<void> {
  if (Platform.OS !== "ios") return;
  const key = await SecureStore.getItemAsync(KEY, KEEP).catch(() => null);
  if (!key || !WATCH_KEY_RE.test(key)) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    callEndpoint("POST", "/v1/auth/desktop/forget", { key }).catch(() => { /* the watch is told below; the key goes with the account */ }),
    new Promise<void>((r) => { timer = setTimeout(r, 2500); }),
  ]);
  if (timer) clearTimeout(timer);
}

/** SIGN-OUT, SECOND HALF: the watch forgets the account, and the key leaves this phone. */
export function forgetWatch(): void {
  if (Platform.OS !== "ios") return;
  lastSent = "";
  setWatchLink(null);
  void SecureStore.deleteItemAsync(KEY, KEEP).catch(() => {});
}
