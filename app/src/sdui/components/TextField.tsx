/** TextField: a text box bound to a state path. */
import { useContext, useEffect, useState } from "react";
import { Platform, StyleSheet, TextInput, View } from "react-native";
import * as K from "../knobs";
import { useTheme } from "../theme/ThemeContext";
import type { CompProps } from "./props";
import { FooterField } from "./Screen";
import { PasteBubble, sendPasted, usePasteHold } from "./pasteKey";
import { useDraftKeep } from "../drafts/draftKeep";

/**
 * KitExtras' `keyboard`: email (the email keyboard, no capitals or corrections, filled from the person's addresses) or
 * code (capitals, no corrections, a code from a message offered over the keyboard). Anything else: the field's own props.
 */
function keyboardOf(k: unknown): {
  keyboardType?: "email-address" | "ascii-capable" | "visible-password";
  autoCapitalize?: "none" | "characters";
  autoCorrect?: boolean;
  textContentType?: "emailAddress" | "oneTimeCode";
  autoComplete?: "email" | "one-time-code";
} {
  if (k === "email") return { keyboardType: "email-address", autoCapitalize: "none", autoCorrect: false, textContentType: "emailAddress", autoComplete: "email" };
  // ASCII letters and digits only (a code is 7KQ-29D): iOS's own ASCII keyboard, Android's that offers no words.
  if (k === "code") return { keyboardType: Platform.OS === "ios" ? "ascii-capable" : "visible-password", autoCapitalize: "characters", autoCorrect: false, textContentType: "oneTimeCode", autoComplete: "one-time-code" };
  return {};
}

export const TextField = ({ node, props, style, store, fire }: CompProps) => {
  const theme = useTheme();
  const bindPath = node.bind?.value;
  // In a footer that stays above the keyboard: it moves while this field has it.
  const footer = useContext(FooterField);
  const kb = keyboardOf(props.keyboard);
  // A PICTURE ON THE CLIPBOARD (PasteFiles): a box that can take one takes it from a long press, as the system's Paste
  // (pasteKey.tsx). Any other field is the bare TextInput it always was.
  const takes = !!node.on?.onPasteFiles;
  const [hasKeys, setHasKeys] = useState(false);
  // THE BOX REMEMBERS (DraftKeep, the server's `keep`): what was typed and not sent comes back after a kill and from the
  // person's other devices (drafts/draftKeep.ts). Its words are read from the store itself, where the hook puts the kept
  // ones while this first draws (the bound props were worked out before that). Without `keep`, nothing changes.
  const keeper = useDraftKeep(store, typeof bindPath === "string" ? bindPath : undefined, props.keep, "text");
  const kept = keeper.on && typeof bindPath === "string" ? store.get(bindPath) : undefined;
  const value = String((typeof kept === "string" ? kept : undefined) ?? props.value ?? "");
  // Its words now (a field without a bind keeps its first value in props), for whether its own menu has anything to offer.
  const [words, setWords] = useState(value);
  useEffect(() => { setWords(value); }, [value]);
  const paste = usePasteHold(takes, hasKeys, words, (files) => { void sendPasted(fire, files); });
  const field = (
    <TextInput
      value={value}
      onFocus={footer || takes ? () => { if (takes) setHasKeys(true); footer?.(true); } : undefined}
      onBlur={footer || takes ? () => { if (takes) setHasKeys(false); footer?.(false); } : undefined}
      onChangeText={(t) => {
        if (takes) setWords(t);
        if (bindPath) store.set(bindPath, t);
        fire("onChange", t);
      }}
      onPressIn={paste.onPressIn}
      onPressOut={paste.onPressOut}
      contextMenuHidden={paste.hideMenu}
      placeholder={props.placeholder}
      placeholderTextColor={props.placeholderColor ?? theme.color.muted}
      // The return key runs the node's on.onSubmit (the Bots app's ask bar sends with it). A field without one
      // keeps the keyboard's own return, as before.
      // A box that remembers forgets its words once they are sent, whatever the screen does next.
      onSubmitEditing={node.on?.onSubmit ? (e) => { keeper.sent(); fire("onSubmit", e.nativeEvent.text); } : undefined}
      returnKeyType={props.returnKeyType}
      submitBehavior={node.on?.onSubmit && !props.multiline ? "blurAndSubmit" : undefined}
      multiline={props.multiline}
      autoCapitalize={kb.autoCapitalize ?? props.autoCapitalize}
      autoCorrect={kb.autoCorrect ?? props.autoCorrect}
      keyboardType={kb.keyboardType}
      textContentType={kb.textContentType}
      autoComplete={kb.autoComplete}
      // KitExtras: focused when it first appears (the TextInput mounts when a when() shows it, as the email field after
      // Create does), never again on a repaint; and the most it takes.
      autoFocus={props.autoFocus === true}
      maxLength={Number(props.maxLength) > 0 ? Number(props.maxLength) : undefined}
      style={[
        {
          backgroundColor: props.background ?? theme.color.inputBg, color: props.color ?? theme.color.text,
          borderRadius: props.radius !== undefined ? Number(props.radius) : theme.radius.md ?? K.num("ui.TextField.radius", 13),
          paddingHorizontal: Number(props.paddingHorizontal ?? K.num("ui.TextField.paddingHorizontal", 12)),
          paddingVertical: Number(props.paddingVertical ?? K.num("ui.TextField.paddingVertical", 10)),
          minHeight: props.multiline
            ? Number(props.minHeightMultiline ?? K.num("ui.TextField.minHeightMultiline", 80))
            : Number(props.minHeight ?? K.num("ui.TextField.minHeight", 44)),
          borderWidth: Number(props.borderWidth ?? K.num("ui.TextField.borderWidth", 1)),
          borderColor: props.borderColor ?? theme.color.border, textAlignVertical: props.multiline ? "top" : "center",
        },
        style,
      ]}
    />
  );
  if (!takes) return field;
  // The bubble above the box, in the same room the box takes in its row (the style's own flex), so the row does not move.
  const s = (StyleSheet.flatten(style as never) ?? {}) as Record<string, unknown>;
  return (
    <View style={{ flexGrow: Number(s.flexGrow ?? 1), flexShrink: Number(s.flexShrink ?? 1), minWidth: 0 }}>
      {paste.bubble !== null && (
        <PasteBubble at={paste.bubble} empty={!words} onPaste={(data) => { paste.used(); fire("onPasteFiles", data ? { data } : undefined); }} />
      )}
      {field}
    </View>
  );
};
