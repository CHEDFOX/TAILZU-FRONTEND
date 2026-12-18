/**
 * "HEY XO" (types.ts WakeSpec, WAKE_LISTEN_CAPABILITY; backend docs/talk-door.md): while a screen that says `wake` is on show, the app is
 * in front, the microphone has been allowed already and nothing else uses it, the phone listens for someone calling Xobe.
 *
 * ONLY LOUDNESS IS WATCHED ON THE PHONE (wakeCore.ts). The recorder runs in short stretches; while nobody speaks each stretch is thrown
 * away unsent. When a burst of speech ends, that stretch, a few seconds, goes to the screen's `path`, which says whether it called Xobe;
 * nothing of it is kept there. Called: the recorder lets go of the microphone and the screen's `onWake` runs (it starts the live
 * conversation, which answers what came with the call). Not called: listening goes on.
 *
 * IT ALWAYS GIVES WAY. A call, a recording, a sound or a spoken line, the voice session, the app going to the background or the screen
 * going: it stops at once (wakeYield, called by those before they take the microphone) and starts again once they are done. Off (the
 * person said so: action wakeSet, remembered on this phone), it does nothing at all. It never asks for the microphone itself: without
 * it already allowed, it stays off.
 */
import { AppState } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import { AudioModule, RecordingPresets, setAudioModeAsync } from "expo-audio";
import type { ActionRef } from "../sdui/types";
import { getBaseUrl } from "../storage";
import { commonHeaders } from "../sdui/client";
import { getLocal, setLocal } from "../sdui/local";
import { num } from "../sdui/knobs";
import { callOn } from "../sdui/voice/callRealtimeCore";
import { speechOn } from "../sdui/voice/speech";
import { mediaBusy } from "./media";
import { Bursts } from "./wakeCore";

export interface WakeIO {
  owner: object;
  set(path: string, value: unknown): void;
  run(ref: ActionRef | undefined): Promise<void>;
  /** Whether the screen's own voice session is on (voiceLive.ts voiceOn). */
  voiceOn(): boolean;
}
export interface WakeSpecLike { path: string; onWake: ActionRef; statePath?: string }

const OFF_KEY = "xobe.wakeOff";
/** A stretch with nobody speaking is thrown away after this, and a new one starts: what is sent is never long. */
const STRETCH_MS = 6000;

type Recorder = {
  prepareToRecordAsync(): Promise<void>; record(): void; stop(): Promise<void>; uri: string | null;
  getStatus(): { metering?: number }; release?: () => void;
};

let running: Run | null = null;

interface Run {
  spec: WakeSpecLike;
  io: WakeIO;
  stopped: boolean;
  recorder: Recorder | null;
  timer: ReturnType<typeof setTimeout> | null;
  sending: boolean;
}

/** Whether the person turned it off on this phone. */
export function wakeOff(): boolean { return getLocal(OFF_KEY) === true; }

const say = (r: Run, v: "listening" | "paused" | "off") => { if (r.spec.statePath) r.io.set(r.spec.statePath, v); };

/** Settings for a short, small recording: one channel, a low rate, the level measured. */
function options(): Record<string, unknown> {
  const p = RecordingPresets.LOW_QUALITY as Record<string, any>;
  return { ...p, ...(p.ios ?? {}), ...(p.android ?? {}), numberOfChannels: 1, sampleRate: 16000, bitRate: 32000, isMeteringEnabled: true };
}

/** Let go of the recorder, and of what it took. */
async function drop(r: Run): Promise<string | null> {
  const rec = r.recorder;
  r.recorder = null;
  if (r.timer) { clearTimeout(r.timer); r.timer = null; }
  if (!rec) return null;
  let uri: string | null = null;
  try { await rec.stop(); uri = rec.uri; } catch { /* already stopped */ }
  try { rec.release?.(); } catch { /* gone */ }
  return uri;
}

const forget = (uri: string | null) => { if (uri) FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {}); };

/** Whether it may listen right now. */
async function mayListen(r: Run): Promise<boolean> {
  if (r.stopped || wakeOff()) return false;
  if (AppState.currentState !== "active") return false;
  if (callOn() || mediaBusy() || speechOn() || r.io.voiceOn()) return false;
  try {
    const p = await AudioModule.getRecordingPermissionsAsync();
    return !!p?.granted;
  } catch { return false; }
}

/** One stretch: record, watch the level, and either throw it away or send the burst. Then the next. */
async function stretch(r: Run): Promise<void> {
  if (r.stopped || running !== r) return;
  if (!(await mayListen(r))) {
    say(r, wakeOff() ? "off" : "paused");
    r.timer = setTimeout(() => { void stretch(r); }, 1000);
    return;
  }
  // CHECKED AGAIN AT EVERY STEP. Asking for the permission above waits, and so does each step here: a call, a recording or a voice
  // started meanwhile owns the audio now, and the listener must not set the audio session or open the microphone under it (a live
  // call that found it taken could not start at all, and fell back every time).
  const yielded = (): boolean => r.stopped || running !== r || callOn() || mediaBusy() || speechOn() || r.io.voiceOn();
  if (yielded()) { r.timer = setTimeout(() => { void stretch(r); }, 1500); return; }
  try {
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    if (yielded()) { r.timer = setTimeout(() => { void stretch(r); }, 1500); return; }
    const rec = new AudioModule.AudioRecorder(options() as never) as unknown as Recorder;
    await rec.prepareToRecordAsync();
    if (yielded()) {
      try { rec.release?.(); } catch { /* gone */ }
      if (!r.stopped && running === r) r.timer = setTimeout(() => { void stretch(r); }, 1500);
      return;
    }
    rec.record();
    r.recorder = rec;
  } catch {
    r.timer = setTimeout(() => { void stretch(r); }, 3000);
    return;
  }
  say(r, "listening");
  const bursts = new Bursts();
  const began = Date.now();
  let speaking = false;
  const tick = async () => {
    if (r.stopped || running !== r || !r.recorder) return;
    // Something else wants the microphone or the speaker: give way now.
    if (callOn() || mediaBusy() || speechOn() || r.io.voiceOn() || AppState.currentState !== "active" || wakeOff()) {
      forget(await drop(r));
      void stretch(r);
      return;
    }
    let db = -160;
    try { db = Number(r.recorder.getStatus()?.metering ?? -160); } catch { /* not ready */ }
    const now = Date.now();
    const e = bursts.feed(db, now);
    if (e === "started") speaking = true;
    if (e === "ended") { await send(r); return; }
    if (e === "drop") speaking = false;
    if (!speaking && now - began > STRETCH_MS) { forget(await drop(r)); void stretch(r); return; }
    r.timer = setTimeout(() => { void tick(); }, num("wake.tickMs", 100));
  };
  r.timer = setTimeout(() => { void tick(); }, 100);
}

/** The burst, to the server: called, and onWake runs; not, and the next stretch. */
async function send(r: Run): Promise<void> {
  const uri = await drop(r);
  if (!uri || r.stopped) { forget(uri); return; }
  r.sending = true;
  let called = false;
  try {
    const base = await getBaseUrl();
    const res = await FileSystem.uploadAsync(`${base}${r.spec.path}`, uri, {
      httpMethod: "POST", uploadType: FileSystem.FileSystemUploadType.MULTIPART, fieldName: "file", mimeType: "audio/m4a",
      headers: { ...(await commonHeaders()) },
    });
    if (res.status >= 200 && res.status < 300) called = (JSON.parse(res.body || "{}") as { wake?: unknown }).wake === true;
  } catch { /* not this time */ } finally {
    forget(uri);
    r.sending = false;
  }
  if (r.stopped || running !== r) return;
  if (called) {
    // The conversation takes the microphone from here; listening comes back once it is over (mayListen waits for callOn()).
    say(r, "paused");
    await r.io.run(r.spec.onWake);
    r.timer = setTimeout(() => { void stretch(r); }, 2000);
    return;
  }
  void stretch(r);
}

/** Start listening for this screen (ScreenHost, while its screen says `wake`). Returns the stop. */
export function startWake(spec: WakeSpecLike, io: WakeIO): () => void {
  if (running) void stopRun(running);
  const r: Run = { spec, io, stopped: false, recorder: null, timer: null, sending: false };
  running = r;
  void stretch(r);
  const sub = AppState.addEventListener("change", (st) => {
    if (r.stopped) return;
    if (st !== "active") void drop(r).then(forget);
    else if (!r.recorder && !r.sending) { if (r.timer) clearTimeout(r.timer); void stretch(r); }
  });
  return () => { sub.remove(); void stopRun(r); };
}

async function stopRun(r: Run): Promise<void> {
  r.stopped = true;
  if (running === r) running = null;
  forget(await drop(r));
}

/**
 * Something is about to take the microphone (a call, a recording, the voice session): the listener lets go of it first, and waits.
 * Never stops listening for good: it comes back once the other is done.
 */
export async function wakeYield(): Promise<void> {
  const r = running;
  if (!r || !r.recorder) return;
  forget(await drop(r));
  r.timer = setTimeout(() => { void stretch(r); }, 1500);
}

/** On or off, as the person says (action wakeSet): remembered on this phone. */
export function setWakeOn(on: boolean): void {
  setLocal(OFF_KEY, !on);
  const r = running;
  if (!r) return;
  if (!on) { void drop(r).then(forget); say(r, "off"); if (r.timer) clearTimeout(r.timer); r.timer = setTimeout(() => { void stretch(r); }, 1000); }
  else if (!r.recorder) { if (r.timer) clearTimeout(r.timer); void stretch(r); }
}
