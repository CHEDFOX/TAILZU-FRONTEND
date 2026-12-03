/**
 * A chat box's own Paste takes a picture: the native half (TAILZU-BACKEND docs/copy-paste.md "The phone").
 *
 * NOTHING IN src/ IMPORTS THIS FILE. The module was added after the store build that is out, so an older binary does not have
 * it: the app reaches it only through src/device/natives.ts (`tulmiPaste()`, requireOptionalNativeModule("TulmiPaste")), and
 * a binary without it keeps the box's own "Paste picture" key (src/sdui/components/pasteKey.tsx). These types are the
 * module's own description, kept beside the Swift and the Kotlin; natives.ts mirrors them.
 *
 *  - armPaste(true) when a box that takes a picture (its node has on.onPasteFiles) gets the keyboard; armPaste(false) when it
 *    lets go. Only the armed box is changed.
 *  - iOS (TulmiPasteModule.swift): React Native's text boxes offer Paste for words only. The armed box offers it for a
 *    picture too, and a Paste with no words on the clipboard takes the pictures. Asking whether a picture is there shows no
 *    prompt; the clipboard is read only inside the Paste the person chose.
 *  - Android (TulmiPasteModule.kt): the armed box is given a receiver for pictures and videos, so the long press's Paste and
 *    the keyboard's own picture, GIF and clipboard keys hand them over; words are handed back and paste as before.
 *  - "onPasted" { files: [{ uri: "file://…", name, mime, size }] }: what was pasted, copied into the app's cache, at most 8.
 */
export interface PastedFile {
  uri: string;
  name: string;
  mime: string;
  size: number;
}

export interface TulmiPasteNative {
  armPaste(on: boolean): boolean | void;
  addListener(event: "onPasted", listener: (e: { files?: PastedFile[] }) => void): { remove(): void };
}
