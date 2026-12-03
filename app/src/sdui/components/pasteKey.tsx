/**
 * A BOX'S PASTE KEY (PasteFiles; backend shared/types/sdui.ts "Copy and paste in a chat", docs/copy-paste.md).
 *
 * WHY A KEY. A phone's text box cannot take a picture through its own Paste: iOS offers Paste only for words, and Android
 * pastes a picture as nothing. So a picture copied from Photos, a screenshot or a browser never reached the message. While a
 * box that can take one (its node has on.onPasteFiles) has the keyboard and a picture is on the clipboard, it shows a small
 * Paste key; pressed, the picture goes on the message — the node's on.onPasteFiles, an uploadFile with pick "clipboard"
 * (media/media.ts), so it lands where an inserted photo does.
 *
 * NEVER A PROMPT FOR NOTHING. Asking whether the clipboard holds a picture asks the person nothing (iOS shows no "Allow
 * Paste" for that question). Taking it would, on iOS 16 and later — unless the system's own Paste button takes it
 * (UIPasteControl: expo-clipboard's ClipboardPasteButton), which is what the key is on an iPhone that has one; it hands the
 * picture over with the press. Elsewhere (Android, an older iOS) the key is ours, and the upload reads the clipboard.
 *
 * ONCE A PICTURE. Pressed, the key goes until the clipboard changes (or the person comes back to the app, having perhaps
 * copied something else), so the same picture is not put on the message twice by a second look at the box.
 *
 * THE BOX'S OWN PASTE, WHERE THE APP BUILD CAN (modules/tulmi-paste). A build that carries it needs no key: a long press in
 * the box offers the system's own Paste for a picture, as any messaging app does, and the pictures come back as files. The box
 * arms it while it has the keyboard (`armPaste`) and sends each file through its on.onPasteFiles, one after another. Older
 * builds (null from natives.ts) keep the key.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform, Pressable, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import Svg, { Path, Rect } from "react-native-svg";
import * as K from "../knobs";
import { tulmiPaste } from "../../device/natives";
import { cleanPasted, type PastedFile } from "./pasteCore";

export { sendPasted, type PastedFile } from "./pasteCore";

const INK = "#0a0a0a";
const FACE_SEMI = "Tailzu Geist SemiBold";

/** How long after the box lets go of the keyboard the key stays, so a press on it is not lost to the blur. */
const HIDE_AFTER_MS = 400;

/** Whether this app build's boxes take a picture through their own Paste (modules/tulmi-paste). */
export const ownPaste = (): boolean => {
  const n = tulmiPaste();
  return !!(n && typeof n.armPaste === "function" && typeof n.addListener === "function");
};

/**
 * Whether the key shows: `on` (the box can take a picture), the box has the keyboard (`focused`), a picture is on the
 * clipboard, and it has not just been pasted. `used()` is called when it was pressed. Where the box's own Paste can take a
 * picture (`ownPaste`), the key never shows: the box is armed while it has the keyboard and `onFiles` gets what is pasted.
 */
export function usePasteKey(on: boolean, focused: boolean, onFiles?: (files: PastedFile[]) => void): { show: boolean; used: () => void } {
  const own = on && ownPaste();
  const take = useRef(onFiles);
  take.current = onFiles;
  useEffect(() => {
    if (!own || !focused) return;
    const n = tulmiPaste();
    let sub: { remove(): void } | null = null;
    try {
      sub = n?.addListener?.("onPasted", (e) => {
        const files = cleanPasted(e?.files);
        if (files.length) take.current?.(files);
      }) ?? null;
      n?.armPaste?.(true);
    } catch { sub = null; }
    return () => {
      sub?.remove();
      try { n?.armPaste?.(false); } catch { /* the box is gone */ }
    };
  }, [own, focused]);

  const key = on && !own;
  const [has, setHas] = useState(false);
  const [near, setNear] = useState(false);
  const spent = useRef(false);
  const look = useCallback(() => {
    if (!key) return;
    Clipboard.hasImageAsync().then((h) => setHas(!!h && !spent.current)).catch(() => setHas(false));
  }, [key]);

  // The box has the keyboard: look; it let go: the key goes a moment later.
  useEffect(() => {
    if (!key) return;
    if (focused) { setNear(true); look(); return; }
    const t = setTimeout(() => setNear(false), HIDE_AFTER_MS);
    return () => clearTimeout(t);
  }, [key, focused, look]);

  // Something new copied while the app is open, or the person back in the app: a picture there may be a new one.
  useEffect(() => {
    if (!key) return;
    let sub: { remove(): void } | null = null;
    try {
      sub = Clipboard.addClipboardListener((e) => {
        spent.current = false;
        const kinds = (e?.contentTypes ?? []) as string[];
        setHas(kinds.includes(Clipboard.ContentType.IMAGE));
      });
    } catch { sub = null; }
    const app = AppState.addEventListener("change", (s) => { if (s === "active") { spent.current = false; look(); } });
    return () => { sub?.remove(); app.remove(); };
  }, [key, look]);

  const used = useCallback(() => { spent.current = true; setHas(false); }, []);
  return { show: key && near && has, used };
}

/**
 * The key itself. `onPaste` runs with the picture when the system's button took it ({ data }), or with nothing when ours
 * was pressed (the upload reads the clipboard).
 */
export function PasteKey({ onPaste }: { onPaste: (data?: string) => void }): React.ReactElement {
  const label = K.txt("ui.PasteKey.label", "Paste picture");
  if (Platform.OS === "ios" && Clipboard.isPasteButtonAvailable) {
    return (
      <View style={{ paddingLeft: 10, paddingTop: 8, flexDirection: "row" }} accessibilityLabel={label}>
        <Clipboard.ClipboardPasteButton
          acceptedContentTypes={["image"]}
          imageOptions={{ format: "jpeg", jpegQuality: K.num("media.photoQuality", 0.85) }}
          backgroundColor={INK}
          foregroundColor="#ffffff"
          cornerStyle="capsule"
          displayMode="iconAndLabel"
          style={{ width: K.num("ui.PasteKey.width", 104), height: K.num("ui.PasteKey.height", 32) }}
          onPress={(e) => { if (e.type === "image" && e.data) onPaste(e.data); }}
        />
      </View>
    );
  }
  return (
    <View style={{ paddingLeft: 10, paddingTop: 8, flexDirection: "row" }}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => onPaste()} hitSlop={6}
        style={({ pressed }) => ({
          flexDirection: "row", alignItems: "center", gap: 6, height: 32, paddingHorizontal: 12, borderRadius: 16,
          backgroundColor: INK, opacity: pressed ? 0.7 : 1,
        })}>
        <Svg width={14} height={14} viewBox="0 0 24 24">
          <Rect x={5} y={4} width={14} height={17} rx={2.5} fill="none" stroke="#fff" strokeWidth={2} />
          <Path d="M9 4.5h6M9 11h6M9 15h4" stroke="#fff" strokeWidth={2} strokeLinecap="round" />
        </Svg>
        <Text style={{ fontFamily: FACE_SEMI, fontWeight: "normal", fontSize: 13, lineHeight: 17, color: "#fff" }}>{label}</Text>
      </Pressable>
    </View>
  );
}
