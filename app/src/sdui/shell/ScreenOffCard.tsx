/**
 * THE CARD A SWITCHED-OFF SCREEN DRAWS WHEN IT HAS NO FALLBACK OF ITS OWN.
 *
 * A screen the server switched off, or that this device's crash guard held back after two launches died on it, used
 * to draw nothing when its root had no `fallback`. For the screen the app opens on that is the whole app gone: a blank
 * page with nothing to tap, on every launch after. This card is what stands there instead. When it was the crash guard
 * (not the server) it offers Try again, which asks for the screen back (safety.ts giveScreenBack).
 *
 * It is the last thing between the person and a blank page, so it depends on almost nothing: no theme means plain
 * literal colours, and nothing here can throw.
 */
import React, { useContext } from "react";
import { Pressable, Text, View, type TextStyle } from "react-native";
import { ThemeContext } from "../theme/ThemeContext";
import { typeRole } from "../theme/typeRole";
import { num, txt } from "../knobs";

export function ScreenOffCard({ canRetry, onRetry }: { canRetry: boolean; onRetry: () => void }) {
  const theme = useContext(ThemeContext);
  const bg = theme?.color?.bg ?? "#FFFFFF";
  const text = theme?.color?.text ?? "#0A0A0A";
  const muted = theme?.color?.muted ?? text;
  const primary = theme?.color?.primary ?? text;
  const role = (name: string, base: TextStyle): TextStyle => (theme ? typeRole(theme, name, base) : base);
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: bg, paddingHorizontal: num("app.errorCard.padding", 24) }}>
      {/* Colour and placing are said outside the role: a theme that has the role answers with its own type and nothing else. */}
      <Text style={[role("errorTitle", { fontSize: 18, fontWeight: "700" }), { color: text, marginBottom: 8, textAlign: "center" }]}>
        {canRetry ? txt("safety.off.title", "This page didn't open") : txt("safety.off.restTitle", "This page is off for now")}
      </Text>
      <Text style={[role("errorBody", {}), { color: muted, textAlign: "center", marginBottom: canRetry ? 20 : 0 }]}>
        {canRetry
          ? txt("safety.off.body", "It closed the app twice in a row, so it was held back. Nothing of yours is lost.")
          : txt("safety.off.restBody", "It will be back soon.")}
      </Text>
      {canRetry && (
        <Pressable
          onPress={onRetry}
          accessibilityRole="button"
          style={{ backgroundColor: primary, borderRadius: num("app.errorCard.buttonRadius", 999), paddingVertical: 12, paddingHorizontal: 28 }}
        >
          <Text style={[role("errorAction", { fontWeight: "700" }), { color: bg }]}>
            {txt("safety.off.retry", "Try again")}
          </Text>
        </Pressable>
      )}
    </View>
  );
}
