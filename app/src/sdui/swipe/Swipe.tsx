/**
 * A NODE THAT TAKES A SIDEWAYS SWIPE (types.ts "onSwipeLeft" / "onSwipeRight"; capability "Swipe1"; the rule is
 * swipeCore.ts). The node draws as it always does; around it a responder takes a finger that goes sideways and fires the
 * node's action on lifting. A finger going up or down is left to the scroll it is in. A light tick as it fires.
 */
import React, { useMemo, useRef } from "react";
import { PanResponder, View } from "react-native";
import * as Haptics from "expo-haptics";
import { claims, swipeOf } from "./swipeCore";

export function usesSwipe(on: Record<string, unknown> | undefined): boolean {
  return !!on && (on.onSwipeLeft !== undefined || on.onSwipeRight !== undefined);
}

export function SwipeArea({ onSwipe, children }: { onSwipe: (dir: "left" | "right") => void; children: React.ReactNode }): React.ReactElement {
  const cb = useRef(onSwipe);
  cb.current = onSwipe;
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => claims(g.dx, g.dy),
    onMoveShouldSetPanResponderCapture: (_e, g) => claims(g.dx, g.dy),
    onPanResponderTerminationRequest: () => false,
    onPanResponderRelease: (_e, g) => {
      const dir = swipeOf(g.dx, g.dy, g.vx * 1000);
      if (!dir) return;
      void Haptics.selectionAsync().catch(() => undefined);
      cb.current(dir);
    },
  }), []);
  return <View {...pan.panHandlers}>{children}</View>;
}
