/**
 * A BOX'S PASTE FOR A PICTURE (PasteFiles; backend shared/types/sdui.ts "Copy and paste in a chat", docs/copy-paste.md).
 *
 * WHY. A phone's text box cannot take a picture through its own Paste: iOS offers Paste only for words, and Android pastes a
 * picture as nothing. So a picture copied from Photos, a screenshot or a browser never reached the message. A box that can
 * take one (its node has on.onPasteFiles) takes it the way any messaging app does: a LONG PRESS IN THE BOX, then PASTE. The
 * picture goes through the node's on.onPasteFiles, an uploadFile with pick "clipboard" (media/media.ts), so it lands where an
 * inserted photo does.
 *
 * OVER THE AIR (usePasteHold, PasteBubble). Every build: the box tells us when it is pressed (TextInput onPressIn/onPressOut);
 * a press held half a second with a picture, and no words, on the clipboard puts up our Paste bubble over the spot pressed, as
 * the system's menu would. Where the box is empty its own menu is hidden (contextMenuHidden), since it would offer nothing (iOS)
 * or a Paste that pastes nothing (Android); with words in the box it stays for Cut and Copy, and the bubble goes to the far side
 * so the two do not cover each other. The rules are in pasteCore.ts. The bubble goes when the box is typed in, pressed again,
 * let go of, left, or after a few seconds.
 *
 * NEVER A PROMPT FOR NOTHING. Asking whether the clipboard holds a picture, or words, asks the person nothing (iOS shows no
 * "Allow Paste" for that question). Taking it would, on iOS 16 and later, unless the system's own Paste button takes it
 * (UIPasteControl: expo-clipboard's ClipboardPasteButton), which is what the bubble is on an iPhone that has one; it hands the
 * picture over with the press. Elsewhere (Android, an older iOS) the bubble is ours, and the upload reads the clipboard.
 *
 * THE BOX'S OWN PASTE, WHERE THE APP BUILD CAN (modules/tulmi-paste). A build that carries it needs no bubble: the system's
 * own Paste takes the picture, and the pictures come back as files. The box arms it while it has the keyboard (`armPaste`)
 * and sends each file through its on.onPasteFiles, one after another. Older builds (null from natives.ts) use the bubble.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform, Pressable, Text, View, type GestureResponderEvent } from "react-native";
import * as Clipboard from "expo-clipboard";
import * as K from "../knobs";
import { tulmiPaste } from "../../device/natives";
import { bubbleSpot, cleanPasted, HOLD_MS, hidesMenu, holdShows, NO_CLIP, type Clip, type PastedFile } from "./pasteCore";

export { sendPasted, type PastedFile } from "./pasteCore";

const INK = "#0a0a0a";
const FACE_SEMI = "Tailzu Geist SemiBold";

/** How long after the box lets go of the keyboard the bubble stays, so a press on it is not lost to the blur. */
const HIDE_AFTER_MS = 400;
/** The bubble's point, under it, towards the press. */
const TAIL = 6;

/** Whether this app build's boxes take a picture through their own Paste (modules/tulmi-paste). */
export const ownPaste = (): boolean => {
  const n = tulmiPaste();
  return !!(n && typeof n.armPaste === "function" && typeof n.addListener === "function");
};

/** What the box gets: its press handlers and menu switch, and where the bubble is (the press's pageX) while it is up. */
export interface PasteHold {
  bubble: number | null;
  hideMenu: boolean;
  onPressIn?: (e: GestureResponderEvent) => void;
  onPressOut?: () => void;
  /** The bubble was pressed (or is to go). */
  used: () => void;
}

/**
 * A box's paste for a picture. `on`: the box can take one (on.onPasteFiles). `focused`: it has the keyboard. `text`: its words
 * now (an empty box hides its own menu). `onFiles`: what the box's own Paste took, on a build that has modules/tulmi-paste.
 */
export function usePasteHold(on: boolean, focused: boolean, text: string, onFiles?: (files: PastedFile[]) => void): PasteHold {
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

  // OVER THE AIR: the long press's bubble.
  const hold = on && !own;
  const [clip, setClip] = useState<Clip>(NO_CLIP);
  const [bubble, setBubble] = useState<number | null>(null);
  const look = useCallback((): Promise<Clip> => {
    if (!hold) return Promise.resolve(NO_CLIP);
    return Promise.all([
      Clipboard.hasImageAsync().catch(() => false),
      Clipboard.hasStringAsync().catch(() => false),
    ]).then(([image, words]) => {
      const c: Clip = { image: !!image, words: !!words };
      setClip((was) => (was.image === c.image && was.words === c.words ? was : c));
      return c;
    });
  }, [hold]);

  // The box has the keyboard: look. It let go: the bubble goes a moment later.
  useEffect(() => {
    if (!hold) return;
    if (focused) { void look(); return; }
    const t = setTimeout(() => setBubble(null), HIDE_AFTER_MS);
    return () => clearTimeout(t);
  }, [hold, focused, look]);

  // Something new copied while the app is open, or the person back in the app: look again (no picture now, no bubble).
  useEffect(() => {
    if (!hold) return;
    const again = () => { void look().then((c) => { if (!c.image || c.words) setBubble(null); }); };
    let sub: { remove(): void } | null = null;
    try { sub = Clipboard.addClipboardListener(again); } catch { sub = null; }
    const app = AppState.addEventListener("change", (s) => { if (s === "active") again(); else setBubble(null); });
    return () => { sub?.remove(); app.remove(); };
  }, [hold, look]);

  // Typed in: the bubble goes, as the system's menu does.
  useEffect(() => { setBubble(null); }, [text]);

  // Up a few seconds and not pressed: it goes.
  useEffect(() => {
    if (bubble === null) return;
    const t = setTimeout(() => setBubble(null), K.num("ui.PasteHold.stayMs", 8000));
    return () => clearTimeout(t);
  }, [bubble]);

  // The press: when it began and where. A new press takes the bubble down; one held long enough puts it up when it ends
  // (the system's menu comes on letting go too), once the clipboard has been asked again.
  const press = useRef<{ t: number; x: number } | null>(null);
  const onPressIn = useCallback((e: GestureResponderEvent) => {
    press.current = { t: Date.now(), x: Number(e?.nativeEvent?.pageX) || 0 };
    setBubble(null);
    void look();
  }, [look]);
  const onPressOut = useCallback(() => {
    const p = press.current;
    press.current = null;
    if (!p) return;
    const held = Date.now() - p.t;
    const holdMs = K.num("ui.PasteHold.holdMs", HOLD_MS);
    if (held < holdMs) return;
    void look().then((c) => { if (holdShows(held, c, holdMs)) setBubble(p.x); });
  }, [look]);

  const used = useCallback(() => setBubble(null), []);
  return {
    bubble: hold ? bubble : null,
    hideMenu: hold && hidesMenu(clip, text),
    onPressIn: hold ? onPressIn : undefined,
    onPressOut: hold ? onPressOut : undefined,
    used,
  };
}

/**
 * The bubble: a row above the box, the Paste over the press (an empty box) or at the far side from it (a box with words).
 * `onPaste` runs with the picture when the system's button took it ({ data }), or with nothing when ours was pressed (the
 * upload reads the clipboard). Laid out in the row's own room, never outside it, so a press on it lands on Android too.
 */
export function PasteBubble({ at, empty, onPaste }: { at: number; empty: boolean; onPaste: (data?: string) => void }): React.ReactElement {
  const row = useRef<View>(null);
  const [spot, setSpot] = useState<{ left: number; tail: number } | null>(null);
  const width = K.num("ui.PasteHold.width", 84);
  const height = K.num("ui.PasteHold.height", 36);
  const place = useCallback(() => {
    row.current?.measure((_x, _y, w, _h, px) => {
      if (w > 0) setSpot(bubbleSpot({ at, rowX: px, rowW: w, width, empty }));
    });
  }, [at, empty, width]);
  useEffect(() => { place(); }, [place]);

  const label = K.txt("ui.PasteHold.label", "Paste");
  const said = K.txt("ui.PasteHold.a11y", "Paste picture");
  // The system's own Paste on iOS 16+: it must be whole, opaque and uncovered when pressed, so nothing sits over it and it is
  // never faded in.
  const button = Platform.OS === "ios" && Clipboard.isPasteButtonAvailable ? (
    <Clipboard.ClipboardPasteButton
      acceptedContentTypes={["image"]}
      imageOptions={{ format: "jpeg", jpegQuality: K.num("media.photoQuality", 0.85) }}
      backgroundColor={INK}
      foregroundColor="#ffffff"
      cornerStyle="medium"
      displayMode="labelOnly"
      style={{ width, height }}
      onPress={(e) => { if (e.type === "image" && e.data) onPaste(e.data); }}
    />
  ) : (
    <Pressable accessibilityRole="button" accessibilityLabel={said} onPress={() => onPaste()} hitSlop={6}
      style={({ pressed }) => ({
        width, height, borderRadius: 10, backgroundColor: INK, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1,
      })}>
      <Text style={{ fontFamily: FACE_SEMI, fontWeight: "normal", fontSize: 14, lineHeight: 18, color: "#fff" }}>{label}</Text>
    </Pressable>
  );
  return (
    <View ref={row} collapsable={false} onLayout={place} style={{ alignSelf: "stretch", height: 8 + height + TAIL }}>
      {spot && (
        <View style={{ position: "absolute", top: 8, left: spot.left, width, height: height + TAIL }}>
          {button}
          <View pointerEvents="none" style={{
            position: "absolute", top: height, left: spot.tail - TAIL, width: 0, height: 0,
            borderLeftWidth: TAIL, borderRightWidth: TAIL, borderTopWidth: TAIL,
            borderLeftColor: "transparent", borderRightColor: "transparent", borderTopColor: INK,
          }} />
        </View>
      )}
    </View>
  );
}
