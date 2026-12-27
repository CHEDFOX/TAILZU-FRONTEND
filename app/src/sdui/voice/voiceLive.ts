/**
 * THE voiceLive AND voiceStop ACTIONS (VOICE_LIVE_CAPABILITY): listening with live words, turn by turn, on the phone's live
 * dictation stream (modules/tulmi-stream over /v1/transcribe-stream). The loop itself (pauses, turns, quiet, the made-up
 * level) is voiceLiveCore.ts; this file opens the microphone, writes what the screen asked for and runs its actions.
 *
 * One session per screen (its Store). It ends on voiceStop, when the screen goes (ScreenHost calls leaveVoice), when the app
 * goes to the background, after a quiet spell, or after 20 minutes. A screen that has gone starts none (goneScreens.ts). The
 * words and the level go on the voice bus (voiceBus.ts), never into the screen's state: only `statePath` ("listening" /
 * "sending" / "") and `into` (a turn's words, once) are written.
 *
 * The capability is declared only by a binary that has the stream module (client/capabilities.ts), so a screen never asks a
 * phone that cannot.
 *
 * `duplex` (BOT_CALL_CAPABILITY: a call, which listens, answers out loud and listens again): the audio session is set to the
 * category that can both hear and play before the stream opens (the "mic ready" step), and the stream is asked for one
 * `.playAndRecord` session held between turns (modules/tulmi-stream StreamOptions.duplex), so iOS never refuses a handover.
 */
import { AppState } from "react-native";
import { AudioModule, setAudioModeAsync } from "expo-audio";
import * as api from "../../api";
import { isStreamAvailable, startStream, type StreamOptions } from "../../../modules/tulmi-stream";
import { num, txt } from "../knobs";
import type { ActionRef, Condition } from "../types";
import { leaveSessionTo, mediaBusy, stopAudio } from "../../media/media";
import { hasGone } from "../goneScreens";
import { callOn } from "./callRealtimeCore";
import { VoiceSession } from "./voiceLiveCore";
import { setVoiceLevel, setVoiceWords } from "./voiceBus";

export interface VoiceLiveSpec {
  mode: "once" | "chat";
  statePath: string;
  into: string;
  silenceMs?: number;
  language?: string;
  onHeard: ActionRef;
  stopWhen?: Condition;
  onEnd?: ActionRef;
  onError?: ActionRef;
  onBlocked?: ActionRef;
  /** One audio session that plays and records, held between turns (a screen that answers out loud). */
  duplex?: boolean;
}

/** What the action needs of the screen that ran it. */
export interface VoiceLiveIO {
  owner: object;
  set(path: string, value: unknown): void;
  /** `lasted`: how long (ms) what it follows really went on. */
  run(ref: ActionRef | undefined, event?: unknown, lasted?: number): Promise<void>;
  cond(c: Condition): boolean;
  /** The wake listener lets go of the microphone first (media/wake.ts). */
  yieldMic?(): Promise<void>;
}

/** The session open on each screen. */
const open = new Map<object, { session: VoiceSession; off: () => void }>();
/** A listen on its way to opening (the permission, the address, the audio session). `off`: given up, it never opens. */
interface Start { off: boolean; onEnd(): void }
/** The one on its way on each screen. */
const starting = new Map<object, Start>();
// A recorder let go of late never sets the audio session under one of them (media.ts letGo).
leaveSessionTo(() => open.size > 0 || starting.size > 0);

/** Give up the one on its way on this screen, if there is one. */
function giveUp(owner: object): Start | undefined {
  const s = starting.get(owner);
  if (s) { s.off = true; starting.delete(owner); }
  return s;
}

/** True while a session listens or sends on this screen, or is about to. */
export function voiceOn(owner: object): boolean {
  const o = open.get(owner);
  return starting.has(owner) || (!!o && !o.session.done);
}

/** voiceStop: the session on this screen ends now; the words of its turn not yet sent are dropped. */
export function voiceStop(owner: object): void {
  // Not open yet: it ends as an open one does, with its onEnd. The screen may say "Listening" already, and waits for that to stop.
  giveUp(owner)?.onEnd();
  open.get(owner)?.session.stop();
}

/** The screen went (ScreenHost): its session ends, and one not open yet is dropped with nothing run after. */
export function leaveVoice(owner: object): void {
  giveUp(owner);
  open.get(owner)?.session.stop();
}

export async function voiceLive(a: VoiceLiveSpec, io: VoiceLiveIO): Promise<void> {
  const owner = io.owner;
  if (hasGone(owner)) return;
  // One session per screen: a new one (a double tap while he listens) takes over.
  open.get(owner)?.session.stop();
  giveUp(owner);
  const failed = txt("voice.failed", "Couldn't hear you. Try again.");
  if (!isStreamAvailable()) { await io.run(a.onError, failed); return; }
  const me: Start = { off: false, onEnd: () => { void io.run(a.onEnd); } };
  starting.set(owner, me);
  // It could not start: no longer on its way by the time the screen hears of it, so what the screen runs may listen again.
  const fail = async (ref: ActionRef | undefined, words: string) => {
    if (me.off) return;
    if (starting.get(owner) === me) starting.delete(owner);
    await io.run(ref, words);
  };
  try {
    await io.yieldMic?.();
    const perm = await AudioModule.requestRecordingPermissionsAsync();
    if (me.off) return;
    if (!perm.granted) {
      await fail(a.onBlocked ?? a.onError, txt("media.micOff", "X0 Bot needs the microphone to hear you."));
      return;
    }
  } catch {
    await fail(a.onError, failed);
    return;
  }
  let cfg: { url: string; token: string };
  try { cfg = await api.streamConfig(); } catch { await fail(a.onError, failed); return; }
  // The screen went, or voice was stopped, while this waited: the microphone never opens behind it.
  if (me.off) return;
  // Whatever was playing stops: one sound at a time, and the microphone hears the person, not the phone.
  stopAudio();
  // A call that has just spoken: back to the category that can hear, on the speaker, before anything listens. The stream
  // module sets it too, on every turn.
  if (a.duplex) {
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true, shouldRouteThroughEarpiece: false }).catch(() => {});
    if (me.off) {
      // Back to playing, unless something else has the microphone by now.
      if (!starting.has(owner) && !callOn() && !mediaBusy()) setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
      return;
    }
  }
  starting.delete(owner);

  let ended = false;
  const from = Date.now();
  let some = false;
  /** How long it went on. One that failed with nothing heard was refused, however long that took. */
  const lasted = (failed: boolean) => (some || !failed ? Date.now() - from : 0);
  const session = new VoiceSession({
    mode: a.mode === "chat" ? "chat" : "once",
    silenceMs: Number(a.silenceMs) > 0 ? Number(a.silenceMs) : num("ui.VoiceLive.silenceMs", 900),
    firstQuietMs: num("ui.VoiceLive.firstQuietMs", 8000),
    chatQuietMs: num("ui.VoiceLive.chatQuietMs", 12000),
    maxMs: num("ui.VoiceLive.maxMs", 1200000),
    graceMs: num("ui.VoiceLive.graceMs", 700),
  }, {
    open: (on) => {
      const o: StreamOptions = { url: cfg.url, token: cfg.token, ...(a.duplex ? { duplex: true } : {}) };
      if (a.language) o.language = a.language;
      return startStream(o, {
        onPartial: on.partial,
        onFinal: on.final,
        onError: (m, f) => on.error(m, f.code),
        onClosed: on.closed,
      });
    },
    status: (s) => io.set(a.statePath, s),
    words: (t) => { if (t) some = true; setVoiceWords(owner, t); },
    level: (v) => setVoiceLevel(owner, v),
    heard: async (t) => {
      io.set(a.into, t);
      // Words are a person who spoke, however quickly.
      await io.run(a.onHeard, undefined, t ? Infinity : 0);
      // A chat can run long: the next turn opens with a fresh sign-in token.
      if (a.mode === "chat") { try { cfg = await api.streamConfig(); } catch { /* the last one may still do */ } }
    },
    stopWhen: () => (a.stopWhen ? io.cond(a.stopWhen) : false),
    ended: (why) => {
      if (ended) return;
      ended = true;
      off();
      if (open.get(owner)?.session === session) open.delete(owner);
      void io.run(a.onEnd, undefined, lasted(why === "error"));
    },
    failed: (m, code) => {
      if (code === "permission") void io.run(a.onBlocked ?? a.onError, txt("media.micOff", "X0 Bot needs the microphone to hear you."));
      else void io.run(a.onError, m || failed, lasted(true));
    },
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
  });
  // The app to the background: the session ends (it never listens from behind another app).
  // ("inactive" is a pulled-down notification shade on iOS: still here.)
  const sub = AppState.addEventListener("change", (st) => { if (st === "background") session.background(); });
  const off = () => { try { sub.remove(); } catch { /* gone */ } };
  open.set(owner, { session, off });
  session.start();
}
