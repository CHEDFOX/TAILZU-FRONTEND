/**
 * Screen: the page — its scroll, its pull-a-bot, its keyboard handling — and the contexts the nodes inside read
 * (one screenful's height, a footer that stays above the keyboard).
 */
import React, { createContext, useCallback, useEffect, useRef, useState } from "react";
import { Keyboard, LayoutAnimation, Platform, ScrollView, StyleSheet, TextInput, View, type GestureResponderEvent, type LayoutChangeEvent } from "react-native";
import * as K from "../knobs";
import { useTheme } from "../theme/ThemeContext";
import { usePullBot, PullBotScroll } from "../bots/PullBot";
import type { CompProps } from "./props";
import { pageScrolled, pageTouched } from "./pageBus";
import { keepScrolled, landing, scrolledTo } from "./scrollMemory";
import { holdBusy, holdStep, holdTouched, newHold } from "./answerHold";
import { publishScroll, useScrollInto } from "../motion/scroll";
import { ScreenScrollerContext } from "./v3Host";
import { screenListPlan } from "./listCore";
// The one thing the hand-off has to ask: is this screen's List going to draw at all (SPEC 5.3)?
import { nodeOff } from "../safety";
import { runAction } from "../actions";
import { asksForEarlier, asksForMore, keptPlace } from "./endCore";

/**
 * HOW TALL ONE SCREENFUL ACTUALLY IS.
 *
 * The window is not the answer. A scroll view sits under whatever chrome the
 * shell is showing — a header, a tab bar, the home indicator's inset — so a
 * pane sized to the WINDOW is taller than the space it is scrolling inside,
 * and whatever sits at the bottom of it starts below the fold. The training
 * tab's way in is at the bottom of its opening pane, which is exactly how a
 * button that used to be on screen ended up under it.
 *
 * Only the scroll view knows its own height, so it is the scroll view that
 * says. The window remains the fallback for a pane that is not inside one.
 */
export const ScreenViewport = createContext<number>(0);

/**
 * A FOOTER THE KEYBOARD DOES NOT COVER (a Stack with `keyboard: "above"`).
 *
 * A Bots page's footer (Home's "Ask any bot…", the Code bot's "Tell Code bot what to do") sits under the scroll, outside it,
 * so neither iOS's own inset nor the Screen's room on Android reached it: the keyboard came up over the very field being typed
 * in, and over that field's own Paste menu. While one of ITS fields has the keyboard, the footer takes a bottom margin as tall
 * as the part of it the keyboard would cover, so it sits just above the keyboard and the scroll above gives up the room; what is
 * under it (the tab bar) stays under the keyboard. A field in the scrolling body is the Screen's, as before: the footer stays put.
 */
export const FooterField = createContext<((focused: boolean) => void) | null>(null);
/** A footer's field has the keyboard: the Screen leaves the keyboard to the footer (no room of its own on Android, no scroll). */
let footerFocused = false;

export function KeyboardAbove({ style, children }: { style: any; children: React.ReactNode }) {
  const ref = useRef<View>(null);
  const [lift, setLift] = useState(0);
  const lifted = useRef(0);
  const focused = useRef(false);
  const kbTop = useRef<number | null>(null);
  const place = useCallback((ms?: number) => {
    const go = (next: number) => {
      if (Math.abs(next - lifted.current) < 1) return;
      if (Platform.OS === "ios") {
        const duration = ms && ms > 0 ? ms : 250;
        LayoutAnimation.configureNext({ duration, update: { duration, type: LayoutAnimation.Types.keyboard } });
      }
      lifted.current = next;
      setLift(next);
    };
    const top = kbTop.current;
    if (!focused.current || top == null || !ref.current) { go(0); return; }
    // Where its foot would be with no lift (the margin moves it up by what it is lifted now), against the keyboard's top.
    ref.current.measureInWindow((_x, y, _w, h) => go(Math.max(0, Math.round(y + h + lifted.current - top))));
  }, []);
  useEffect(() => {
    const ios = Platform.OS === "ios";
    const show = Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", (e) => {
      kbTop.current = e?.endCoordinates?.screenY ?? null;
      place(e?.duration);
    });
    const hide = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", (e) => {
      kbTop.current = null;
      place(e?.duration);
    });
    return () => { show.remove(); hide.remove(); if (focused.current) footerFocused = false; };
  }, [place]);
  const onField = useCallback((on: boolean) => {
    focused.current = on;
    footerFocused = on;
    // Already up (a field above had it): lift now, the keyboard sends nothing new.
    const m = on && Keyboard.isVisible?.() ? Keyboard.metrics?.() : undefined;
    if (m) kbTop.current = m.screenY;
    place();
  }, [place]);
  const own = Number((StyleSheet.flatten(style) as Record<string, any> | undefined)?.marginBottom ?? 0) || 0;
  return (
    <FooterField.Provider value={onField}>
      <View ref={ref} style={[style, lift ? { marginBottom: own + lift } : null]}>{children}</View>
    </FooterField.Provider>
  );
}

export const Screen = ({ node, props, children, style, ctx, store }: CompProps) => {
  const [vh, setVh] = useState(0);
  // Pull-a-bot, when the screen on show asks for it (ScreenResponse.pullBot): the same scroll, with a bot in its pull.
  const pull = usePullBot();
  const theme = useTheme();
  // A SCREEN CAN BE TRANSPARENT.
  //
  // The background was pinned to the theme, and a ScrollView's own style is
  // not the same object as its content container — so a screen laid over a
  // full-window backdrop painted the theme's black straight over it. The art
  // was loaded, positioned and completely invisible, which reads as "the
  // upload failed" rather than "the layer order is wrong".
  //
  // backgroundColor is lifted out of the node's style and applied to the
  // ScrollView; everything else still styles the content container, where
  // padding belongs. Say nothing and it is the theme's background, as before.
  const flat = (StyleSheet.flatten(style) ?? {}) as Record<string, any>;
  const { backgroundColor, ...content } = flat;
  /**
   * A SCROLL THAT DOES NOT TAKE THE TOUCH OFF ITS OWN CONTROLS.
   *
   * A scroll view cancels the touches inside it the moment its pan recognizer
   * engages — which is correct for a list of rows and wrong for a screen whose
   * content includes something you DRAG. The training tab's way in is a disc
   * pulled across a pill: nobody draws that arc perfectly level, so the first
   * few points of vertical drift handed the gesture to the scroll, the disc
   * sprang home, and the slide did nothing at all. It only appeared when that
   * screen started scrolling, because a scroll view with nothing to scroll
   * never cancels anything.
   *
   * Asked for by the backend, per screen, because it is a real trade: a screen
   * that holds its touches cannot be scrolled by dragging from ON a control.
   */
  const hold = props?.holdTouches === true;
  /**
   * A FIELD THE KEYBOARD COVERED.
   *
   * A box low on a screen (Connected apps' search sits under every tile) went
   * under the keyboard the moment it was tapped, and what was typed into it
   * could not be seen. iOS lifts the content and scrolls the focused field
   * into view itself, asked with automaticallyAdjustKeyboardInsets. Android
   * does nothing: the app draws edge to edge, so the window no longer shrinks
   * for the keyboard. There the screen gets room under its content as tall as
   * the keyboard, and once that has landed, the focused field is scrolled up
   * to sit just above it.
   */
  const scroll = useRef<ScrollView>(null);
  const scrolled = useRef(0);
  useEffect(() => { pageScrolled(0); }, []);
  const [kb, setKb] = useState(0);
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const show = Keyboard.addListener("keyboardDidShow", (e) => {
      if (footerFocused) return; // the footer's own field: the footer moves (KeyboardAbove), the page does not
      const top = e?.endCoordinates?.screenY ?? 0;
      setKb(e?.endCoordinates?.height ?? 0);
      const input = TextInput.State.currentlyFocusedInput?.() as unknown as { measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void } | null;
      if (!input?.measureInWindow || !top) return;
      setTimeout(() => input.measureInWindow!((_x, y, _w, h) => {
        const under = y + h + K.num("ui.Screen.keyboardGap", 16) - top;
        if (under > 0) scroll.current?.scrollTo({ y: scrolled.current + under, animated: true });
      }), 60);
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => setKb(0));
    return () => { show.remove(); hide.remove(); };
  }, []);
  const contentStyle = [
    {
      paddingHorizontal: theme.space.content ?? theme.space.lg,
      paddingTop: theme.space.contentTop ?? theme.space.lg,
      // Airy scroll buffer (clears the tab bar).
      paddingBottom: Number(props?.paddingBottom ?? K.num("ui.Screen.paddingBottom", 120)) + kb,
    },
    content,
  ];
  // Scroll offset as a `ui.*` value, when the screen asked for one (`scrollInto`): a motion can then drive off
  // it (sdui/motion/scroll.ts). Nothing is published for a screen that did not ask.
  const into = useScrollInto(props);
  // Where this page is, kept under the shell's key for it, so leaving and coming back lands here and not at the
  // top. The shell draws only the top of the stack, so coming back is a fresh mount and nothing in here survives it.
  const memKey = ctx?.screenKey;
  const onScrollY = (y: number) => { scrolled.current = y; keepScrolled(memKey, y); pageScrolled(y); if (into) publishScroll(into, y); nearItsEnd(y); nearItsTop(y); };
  /**
   * NEAR ITS TOP (ScreenStart: `on.onStartReached`). A finger scrolling up near the top asks for what came before (Talk's earlier
   * turns), once for each height, and the place is noted: when the page grows by what landed above, the offset grows by the same,
   * so the words they were reading stay where they were (onContentSize). A page that opens at its end passes its top untouched.
   */
  const startAction = node?.on?.onStartReached;
  const startAskedAt = useRef(0);
  const touchedPage = useRef(false);
  const anchor = useRef<{ h: number; at: number } | null>(null);
  function nearItsTop(y: number) {
    if (!startAction || !ctx) return;
    const content = ends.current.content;
    if (!asksForEarlier({ y, content, askedAt: startAskedAt.current, ahead: K.num("ui.Screen.startAhead", 600), touched: touchedPage.current })) return;
    startAskedAt.current = content;
    anchor.current = { h: content, at: Date.now() };
    void runAction(startAction, ctx);
  }
  /**
   * NEAR ITS END (ScreenEnd: `on.onEndReached`). Scrolled to within a screenful or so of the end, the page asks for more,
   * ONCE FOR EACH HEIGHT: what it asked for makes it taller, and only then can it ask again. A page with nothing more to give
   * stays the height it was and is never asked twice. The Wall flows on this way, with no button at its foot.
   */
  const endAction = node?.on?.onEndReached;
  const askedAt = useRef(0);
  function nearItsEnd(y: number) {
    if (!endAction || !ctx) return;
    const content = ends.current.content;
    if (!asksForMore({ y, view: viewH.current, content, askedAt: askedAt.current, ahead: K.num("ui.Screen.endAhead", 900) })) return;
    askedAt.current = content;
    void runAction(endAction, ctx);
  }
  /** Landing back where it was left is done ONCE, on the first content there is to land on. */
  /**
   * WHAT THE PAGE STILL OWES: where it was left, until it is actually standing there.
   *
   * This was a one-shot latch on the first content-size event, and a page does not arrive at its full height in one
   * pass — tiles measure, pictures land, Rise nodes settle. The first height is shorter than the last, so the offset
   * was clamped to a fraction of where they were and, the latch being set, never corrected: the page landed PART of
   * the way down, which reads as "it nearly remembered". Now it keeps asking as the page grows, and stops owing it
   * only once the page is tall enough to hold it (scrollMemory.ts `landing`) — or after a moment, so a page that
   * never gets there is not chased for ever.
   */
  const owed = useRef<number | null>(null);
  const bornAt = useRef(0);
  /** The viewport's own height. Measured on EVERY page: the clamp is the content less one screenful. */
  const viewH = useRef(0);
  /**
   * STARTS AT ITS END (KitExtras `startAtEnd`: a space's feed, newest at the bottom). It opens scrolled to the end; while the
   * person is within 80 px of the end, content that grows (a new message) or a view that gets shorter (the composer opening
   * under it) keeps the end in view; scrolled further up, their place is kept.
   */
  const atEnd = props?.startAtEnd === true;
  const ends = useRef({ content: 0, view: 0, first: true });
  const nearEnd = () => scrolled.current + ends.current.view >= ends.current.content - K.num("ui.Screen.endSlop", 80);
  const toEnd = (animated: boolean) => requestAnimationFrame(() => scroll.current?.scrollToEnd({ animated }));
  /**
   * AN ANSWER ON ITS WAY DOES NOT DRAG THE PAGE (`holdEndWhile`: the state path that holds while one is out — Talk's `asking`).
   *
   * Talk writes its answer in above the box as it comes, and every line it gained made the scroll view a line shorter; a page at
   * its end followed each one, then followed the kept turn to ITS end once the answer was whole. Someone reading the answer as it
   * arrived, or scrolling back to something above it, had the page pulled out from under them line by line, and landed at the
   * bottom of a long answer they had been reading from the top.
   *
   * Now, while that path holds, the page stays exactly where it is: nothing that grows or shrinks moves it. When it lets go and the
   * answer lands in the page, the page shows it from its START — what was sent at the top, the answer under it — and not its end;
   * an answer short enough to fit simply sits at the end. Their finger wins here too: if they took hold of the page while it was on
   * its way and are not at the end, they are left where they are.
   */
  const holdPath = atEnd && typeof props?.holdEndWhile === "string" ? props.holdEndWhile : "";
  const answer = useRef(newHold());
  useEffect(() => {
    if (!holdPath || !store) return;
    let was = !!store.get(holdPath);
    return store.subscribe(() => {
      const now = !!store.get(holdPath);
      if (now === was) return;
      was = now;
      holdBusy(answer.current, now, ends.current.content, Date.now(), K.num("ui.Screen.answerLandMs", 8000));
    });
  }, [store, holdPath]);
  /** True when the hold has this change of size: the page is not to follow it (it stays, or lands on the new turn). */
  const heldOrLanded = (): boolean => {
    if (!holdPath) return false;
    const step = holdStep(answer.current, {
      content: ends.current.content, view: ends.current.view, scrolled: scrolled.current, now: Date.now(),
      slop: K.num("ui.Screen.endSlop", 80), above: K.num("ui.Screen.answerLandAbove", 56), settleMs: K.num("ui.Screen.answerSettleMs", 900),
    });
    if (step.kind === "free") return false;
    if (step.kind === "land" && Math.abs(step.y - scrolled.current) > 1) {
      const y = step.y;
      scrolled.current = y;
      requestAnimationFrame(() => scroll.current?.scrollTo({ y, animated: false }));
    }
    return true;
  };
  /**
   * Back where it was left. A page that opens at its end (startAtEnd) has its own answer just below and is left
   * alone; so is one never seen, whose remembered place is 0 — the top, and already where it is.
   */
  const land = (h: number) => {
    if (atEnd || h <= 0) return;
    if (owed.current === null) {
      const saved = scrolledTo(memKey);
      if (saved <= 0) return;                 // never seen, or left at the top
      owed.current = saved;
      bornAt.current = Date.now();
    }
    const { y, settled } = landing(owed.current, h, viewH.current);
    if (y > 0 && y !== scrolled.current) {
      scrolled.current = y;
      requestAnimationFrame(() => scroll.current?.scrollTo({ y, animated: false }));
    }
    // Stop owing it once the page can hold it, or once a moment has passed: a page that never grows that tall (its
    // content changed since) must not be chased for the life of the screen.
    if (settled || Date.now() - bornAt.current > 1500) owed.current = null;
  };

  const onContentSize = (_w: number, h: number) => {
    // What was asked for at the top has landed above the reader: keep them on the same words (nearItsTop).
    const a = anchor.current;
    if (a && Date.now() - a.at < K.num("ui.Screen.startLandMs", 15000)) {
      const y = keptPlace({ y: scrolled.current, before: a.h, after: h });
      if (y !== null) {
        anchor.current = null;
        scrolled.current = y;
        owed.current = null;
        requestAnimationFrame(() => scroll.current?.scrollTo({ y, animated: false }));
      }
    } else if (a) anchor.current = null;
    const e = ends.current;
    const near = e.first || nearEnd();
    e.content = h;
    land(h);
    if (!atEnd || h <= 0) return;
    if (!e.first && heldOrLanded()) return;
    if (!near) return;
    toEnd(!e.first);
    e.first = false;
  };
  const scrollProps = {
    automaticallyAdjustKeyboardInsets: true,
    // For the nodes that follow the page (pageBus.ts): where it is scrolled, where a finger is.
    onTouchStart: (e: GestureResponderEvent) => {
      touchedPage.current = true;
      // THEIR FINGER WINS. Once they have taken hold of the page, it no longer owes anyone an offset: landing at the
      // top is a small disappointment, and a page that scrolls itself out from under a moving thumb is not.
      owed.current = null;
      holdTouched(answer.current);
      pageTouched(e.nativeEvent.pageX, e.nativeEvent.pageY);
    },
    onTouchMove: (e: GestureResponderEvent) => pageTouched(e.nativeEvent.pageX, e.nativeEvent.pageY),
    onTouchEnd: () => pageTouched(NaN, NaN),
    scrollEventThrottle: 16,
    onLayout: (e: LayoutChangeEvent) => {
      const h = Math.round(e.nativeEvent.layout.height);
      if (atEnd && h > 0 && h !== ends.current.view) {
        const near = nearEnd();
        ends.current.view = h;
        if (near && !ends.current.first && !heldOrLanded()) toEnd(false);
      }
      if (h > 0 && h !== viewH.current) {
        viewH.current = h;
        // The viewport can be measured AFTER the content, and the clamp is wrong without it, so try again on it too.
        if (ends.current.content > 0) land(ends.current.content);
      }
      if (h > 0 && h !== vh) setVh(h);
    },
    onContentSizeChange: onContentSize,
    style: { flex: 1, backgroundColor: backgroundColor ?? theme.color.bg },
    canCancelContentTouches: !hold,
    directionalLockEnabled: hold,
    keyboardShouldPersistTaps: "handled" as const,
  };
  // A SCREEN WHOSE BODY HOLDS A LIST STOPS SCROLLING (pure/SPEC.md 2.6, agreed with V3).
  //
  // A FlatList inside a ScrollView is a nested VirtualizedList, and React Native turns windowing off — so the
  // one screen most likely to need it loses it. The List becomes the screen's scroller instead: the nodes above
  // it are its header, the nodes below are its footer, and it takes the Screen's padding, background, its
  // `startAtEnd` and its scroll offset.
  //
  // ONLY WHEN THE LIST IS REALLY GOING TO DRAW. The plan used to be made from the child's TYPE alone, so a
  // Screen gave its scroll away to a List that was never drawn — a screen with a List but no `list` in its
  // `needs`, one under `sdui.off: ["List"]` (the SPEC 5.3 example), one in safe mode. The List drew its
  // fallback, the header and the footer went into a context nobody read, and nothing scrolled: half a screen,
  // which is the one answer the fail-safe rules forbid.
  //
  // AND THE INDEXES ARE THE NODE'S OWN CHILDREN. A backdrop blur (paint, `style.blur` on the Screen) is drawn
  // as one more child in front of them, which shifted every index by one — the header became the blur and the
  // List became the first real node. The blur is taken out here and kept at the back of the header, which is
  // where it belongs anyway.
  const canList = !!ctx?.blocks?.includes("list") && !nodeOff("List");
  const listPlan = canList ? screenListPlan(node?.children) : null;
  if (listPlan) {
    const all = React.Children.toArray(children);
    const isBlur = (k: React.ReactNode): boolean =>
      React.isValidElement(k) && typeof k.key === "string" && k.key.includes("__blur");
    const blurs = all.filter(isBlur);
    const kids = all.filter((k) => !isBlur(k));
    return (
      <ScreenViewport.Provider value={vh}>
        <ScreenScrollerContext.Provider
          value={{
            header: [...blurs, ...listPlan.header.map((i) => kids[i])],
            footer: listPlan.footer.map((i) => kids[i]),
            contentStyle,
            backgroundColor: backgroundColor ?? theme.color.bg,
            startAtEnd: atEnd,
            onScrollY,
            // PullBot's own control belongs here when `pull` is set; that half is PLAYER-UI's (PullBot.tsx).
            refreshControl: undefined,
          }}
        >
          {kids[listPlan.index]}
        </ScreenScrollerContext.Provider>
      </ScreenViewport.Provider>
    );
  }

  return (
    <ScreenViewport.Provider value={vh}>
    {pull ? (
      <PullBotScroll spec={pull} scroll={scrollProps} contentStyle={contentStyle} onScrollY={onScrollY} scrollRef={scroll} ctx={ctx}>
        {children}
      </PullBotScroll>
    ) : (
      <ScrollView
        ref={scroll}
        {...scrollProps}
        onScroll={(e) => onScrollY(e.nativeEvent.contentOffset.y)}
        contentContainerStyle={contentStyle}
      >
        {children}
      </ScrollView>
    )}
    </ScreenViewport.Provider>
  );
};
