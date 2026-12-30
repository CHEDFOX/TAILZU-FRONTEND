/**
 * "This sign-in goes on at sso.college.edu." with Continue and Not now: the strip over a site while its sign-in waits to go to an address that is
 * on no list (signInHosts.ts goesOnTo). SiteView draws it between the address and the page, so the page stays where it was until they say.
 */
import { Pressable, Text, View } from "react-native";
import * as K from "../knobs";

export function SignInGoesOn({ host, onGo, onNo }: { host: string; onGo: () => void; onNo: () => void }) {
  const ink = K.color("ui.SiteView.text", "#0A0A0A"), meta = K.color("ui.SiteView.meta", "#5C5C5C");
  const button = (words: string, onPress: () => void, filled: boolean) => (
    <Pressable onPress={onPress} accessibilityRole="button" hitSlop={6}
      style={{ minHeight: 40, justifyContent: "center", paddingHorizontal: 18, borderRadius: 999, backgroundColor: filled ? ink : "transparent" }}>
      <Text style={{ color: filled ? "#FFFFFF" : meta, fontSize: 14, fontWeight: "600" }}>{words}</Text>
    </Pressable>
  );
  return (
    <View accessibilityLiveRegion="polite" style={{ paddingHorizontal: 14, paddingTop: 4, paddingBottom: 10, gap: 10 }}>
      <Text style={{ color: ink, fontSize: 14, lineHeight: 20 }}>
        {K.txt("siteView.goesOn", "This sign-in goes on at")} <Text style={{ fontWeight: "700" }}>{host}</Text>. {K.txt("siteView.goesOnAsk", "Continue only if you know it.")}
      </Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {button(K.txt("siteView.goesOnYes", "Continue"), onGo, true)}
        {button(K.txt("siteView.goesOnNo", "Not now"), onNo, false)}
      </View>
    </View>
  );
}
