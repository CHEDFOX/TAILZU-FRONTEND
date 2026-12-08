/**
 * Whether the bot's face in the header is held back right now: true from the app's first render until the launch lets it show
 * (launchCore.ts holdFace / releaseFace). Only the face's own Image asks (`on`); every other picture is never held and never
 * subscribes.
 */
import { useEffect, useState } from "react";
import { isFaceHeld, watchFace } from "./launchCore";

export function useFaceHeld(on: boolean): boolean {
  const [held, setHeld] = useState(() => on && isFaceHeld());
  useEffect(() => {
    if (!on) { setHeld(false); return; }
    setHeld(isFaceHeld());
    return watchFace(() => setHeld(isFaceHeld()));
  }, [on]);
  return held;
}
