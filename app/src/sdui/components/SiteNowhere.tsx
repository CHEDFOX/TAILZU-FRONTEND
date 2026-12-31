/**
 * WHAT STANDS OVER A SITE THERE IS NOTHING TO SHOW OF: no sign-in was found on it, or it would not open. SiteView draws it in the site's place
 * (siteViewCore.ts coverOf says when), with the one thing left to do under it: look for the sign-in themselves, since we may have missed it, or
 * try the site again.
 */
import { Pressable, Text, View } from "react-native";
import * as K from "../knobs";

export function SiteNowhere({ site, why, onPress }: { site: string; why: "none" | "shut"; onPress: () => void }) {
  const ink = K.color("ui.SiteView.text", "#0A0A0A"), meta = K.color("ui.SiteView.meta", "#5C5C5C"), line = K.color("ui.SiteView.line", "#E5E5E5");
  const none = why === "none";
  return (
    <View accessibilityLiveRegion="polite" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center", gap: 10, paddingHorizontal: 32, paddingBottom: 48, backgroundColor: "#FFFFFF" }}>
      <Text accessibilityRole="header" style={{ color: ink, fontSize: 18, lineHeight: 24, fontWeight: "600", textAlign: "center" }}>
        {none ? K.txt("siteView.none", "No sign-in found on {site}", { site }) : K.txt("siteView.shut", "{site} isn't opening", { site })}
      </Text>
      <Text style={{ color: meta, fontSize: 14, lineHeight: 20, textAlign: "center" }}>
        {none ? K.txt("siteView.noneWhy", "There may be nothing to add here. X0 can still read the site for you: just ask.") : K.txt("siteView.shutWhy", "Check your connection, or try again in a while.")}
      </Text>
      <Pressable onPress={onPress} accessibilityRole="button" hitSlop={6}
        style={({ pressed }) => ({ marginTop: 10, minHeight: 44, justifyContent: "center", paddingHorizontal: 20, borderRadius: 999, borderWidth: 1, borderColor: line, opacity: pressed ? 0.6 : 1 })}>
        <Text style={{ color: ink, fontSize: 14, fontWeight: "600" }}>{none ? K.txt("siteView.noneLook", "Look for it myself") : K.txt("siteView.shutAgain", "Try again")}</Text>
      </Pressable>
    </View>
  );
}
