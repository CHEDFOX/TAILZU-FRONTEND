/**
 * SEND A FILE, SPEAK, PLAY A SOUND: the three media actions (backend shared/types/sdui.ts section 3d), declared by
 * FileUpload, VoiceRecord and AudioPlay in the registry.
 *
 *   uploadFile   the picker for the kind asked (a photo or a screenshot from the library, a video, any file, the
 *                camera; or, for "clipboard", the picture a box's Paste key took or the one on the clipboard), then POST multipart to the server's path with the session, a progress line in state as it
 *                goes, and the answer in state at the end. A refusal is said in the server's words where those are
 *                written for a person (mediaCore.refusalWords).
 *   recordVoice  a tap starts the microphone (asked for properly: refused for good runs onBlocked, for Settings);
 *                the next tap stops it and sends the take to /v1/transcribe-clean; the words go into the field. While
 *                it listens the voice's level is in state, for the screen's bars.
 *   playAudio    one sound at a time: a server path is fetched with the session (and kept for the session), an https
 *                address played as it is; how far it is goes into state.
 *
 * Each belongs to the screen that started it (`owner`, its store): leaving that screen (the shell's ScreenHost) stops
 * the sound, throws the recording away and stops the upload, and nothing plays or records for it after that
 * (sdui/goneScreens.ts). The words a person reads are knobs (media.*).
 */
import { Platform } from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as Clipboard from "expo-clipboard";
import { AudioModule, createAudioPlayer, RecordingPresets, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import type { ActionRef, ActionSpec } from "../sdui/types";
import { getBaseUrl } from "../storage";
import { commonHeaders, errorDetail, userErrorMessage } from "../sdui/client";
import { num, txt } from "../sdui/knobs";
import { hasGone } from "../sdui/goneScreens";
import { yieldSoundsTo } from "./sounds";
import * as api from "../api";
import {
  MAX_BYTES, cleanName, every, fillPath, isApiPath, joinWords, levelOf, nameFor, playStateOf, progressOf, refusalWords, soundSource,
  type PickKind,
} from "./mediaCore";
// A live call (sdui/voice/callRealtime.ts) holds the microphone and the speaker together. Only its rules file is imported here,
// never the call itself: the live client is native and may not be loaded on an older binary.
import { callOn } from "../sdui/voice/callRealtimeCore";

/** What a media action needs from the screen that ran it (actions.ts builds one from its Ctx). */
export interface MediaIO {
  /** What the action was run with ($event): a Paste key's { data }, the picture it already took (uploadFile pick "clipboard"). */
  event?: unknown;
  /** The screen's store: what "leaving the screen" is measured by. */
  owner: unknown;
  get(path: string): unknown;
  set(path: string, value: unknown): void;
  /** Run one of the action's follow-ups; `event` is what $event means in it, `lasted` how long (ms) what it follows went on. */
  run(ref: ActionRef | undefined, event?: unknown, lasted?: number): Promise<void>;
  /** The wake listener lets go of the microphone first (wake.ts). */
  yieldMic?(): Promise<void>;
}

type UploadSpec = Extract<ActionSpec, { kind: "uploadFile" }>;
type PlaySpec = Extract<ActionSpec, { kind: "playAudio" }>;
type RecordSpec = Extract<ActionSpec, { kind: "recordVoice" }>;

const warn = (what: string, e: unknown) => console.warn(`[Tailzu][media] ${what}:`, errorDetail(e));

// =================================================================== send a file

interface Picked { uri: string; name: string; mime: string; size: number; kind: PickKind }

/**
 * A PICTURE FROM THE CLIPBOARD (pick "clipboard", PasteFiles): the file the box's own Paste made (`event.file`, modules/tulmi-paste);
 * else the one a box's Paste key already took — iOS's own Paste button hands it over without asking again
 * (components/pasteKey.tsx) — else the one on the clipboard now, as a JPEG the server reads.
 * Written to our cache under a name ("Pasted picture.png") and sent like a picked photo. Nothing there: null (onCancel).
 */
async function fromClipboard(event: unknown): Promise<Picked | null> {
  // The box's own Paste took it (modules/tulmi-paste): a file already in our cache, as the phone wrote it.
  const file = (event as { file?: { uri?: unknown; name?: unknown; mime?: unknown; size?: unknown } } | null | undefined)?.file;
  if (file && typeof file.uri === "string" && file.uri.startsWith("file://")) {
    const mime = typeof file.mime === "string" && /^(image|video)\/[\w.+-]+$/.test(file.mime) ? file.mime : "image/jpeg";
    return { uri: file.uri, name: nameFor("clipboard", file.name, file.uri, mime), mime, size: Number(file.size) || 0, kind: "clipboard" };
  }
  const handed = (event as { data?: unknown } | null | undefined)?.data;
  let data = typeof handed === "string" ? handed : "";
  if (!data) {
    if (!(await Clipboard.hasImageAsync())) return null;
    const img = await Clipboard.getImageAsync({ format: "jpeg", jpegQuality: num("media.photoQuality", 0.85) });
    data = img?.data ?? "";
  }
  const m = /^data:(image\/(?:png|jpe?g|gif|webp|heic));base64,/i.exec(data);
  if (!m) return null;
  const mime = m[1]!.toLowerCase().replace("image/jpg", "image/jpeg");
  const b64 = data.slice(m[0].length);
  const name = nameFor("clipboard", `${txt("media.pastedName", "Pasted picture")}.${mime === "image/jpeg" ? "jpg" : mime.split("/")[1]}`, "", mime);
  if (!FileSystem.cacheDirectory) return null;
  const dir = `${FileSystem.cacheDirectory}tz-paste-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}/`;
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  // A file URI: the name percent-encoded; on disk it is the name (underItsName then sends it as it is).
  const uri = dir + encodeURIComponent(name);
  await FileSystem.writeAsStringAsync(uri, b64, { encoding: FileSystem.EncodingType.Base64 });
  const info = await FileSystem.getInfoAsync(uri);
  const size = info.exists && "size" in info ? Number(info.size) || 0 : Math.floor((b64.length * 3) / 4);
  return { uri, name, mime, size, kind: "clipboard" };
}

async function pick(kind: PickKind, event?: unknown): Promise<Picked | null> {
  if (kind === "clipboard") return fromClipboard(event);
  if (kind === "file") {
    const r = await DocumentPicker.getDocumentAsync({ type: "*/*", copyToCacheDirectory: true, multiple: false });
    const a = r.canceled ? null : r.assets?.[0];
    if (!a) return null;
    return { uri: a.uri, name: nameFor(kind, a.name, a.uri, a.mimeType), mime: a.mimeType || "application/octet-stream", size: Number(a.size) || 0, kind };
  }
  const video = kind === "video";
  const opts: ImagePicker.ImagePickerOptions = {
    mediaTypes: video ? ["videos"] : ["images"],
    // A picture is sent as a JPEG the server reads (an iPhone's HEIC is not one), a little smaller than taken.
    quality: num("media.photoQuality", 0.85),
    preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    ...(video ? { videoMaxDuration: num("media.videoMaxSeconds", 600) } : {}),
  };
  if (kind === "camera") {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Refused(txt("media.cameraOff", "Allow the camera for X0 Bot in Settings to take a photo."));
  }
  const r = kind === "camera" ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  const a = r.canceled ? null : r.assets?.[0];
  if (!a) return null;
  const mime = a.mimeType || (video ? "video/mp4" : "image/jpeg");
  return { uri: a.uri, name: nameFor(kind, a.fileName, a.uri, mime), mime, size: Number(a.fileSize) || 0, kind };
}

/** A failure whose words are already for a person. */
class Refused extends Error {}

/**
 * The file under the name it was picked with, so the server keeps that name ("Price list.pdf", not a cache id). A
 * copy in our own cache when the picker's file is called something else; removed once sent.
 */
async function underItsName(p: Picked): Promise<{ uri: string; done: () => void }> {
  let last = p.uri.split("/").pop() ?? "";
  try { last = decodeURIComponent(last); } catch { /* not encoded */ }
  if (last === p.name || !FileSystem.cacheDirectory) return { uri: p.uri, done: () => {} };
  const dir = `${FileSystem.cacheDirectory}tz-send-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}/`;
  try {
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
    // A file URI: the name percent-encoded (a space or a Hindi letter is not a URI character); on disk it is the name.
    const to = dir + encodeURIComponent(cleanName(p.name, "file"));
    await FileSystem.copyAsync({ from: p.uri, to });
    return { uri: to, done: () => { FileSystem.deleteAsync(dir, { idempotent: true }).catch(() => {}); } };
  } catch (e) {
    warn("copy under its name", e);
    FileSystem.deleteAsync(dir, { idempotent: true }).catch(() => {});
    return { uri: p.uri, done: () => {} };
  }
}

let sending: { owner: unknown; task: FileSystem.UploadTask | null; stopped: boolean } | null = null;

export async function uploadFile(a: UploadSpec, io: MediaIO): Promise<void> {
  const failed = txt("media.sendFailed", "Couldn't send that file. Try again.");
  let picked: Picked | null;
  try {
    picked = await pick(a.pick, io.event);
  } catch (e) {
    warn("pick", e);
    await io.run(a.onError, e instanceof Refused ? e.message : txt("media.pickFailed", "Couldn't open your files. Try again."));
    return;
  }
  if (!picked) { await io.run(a.onCancel); return; }
  // The cap: the action's, else the server's (media.maxBytes), and never over the upload route's own.
  const cap = Math.min(num("media.maxBytes", 52428800), MAX_BYTES) || MAX_BYTES;
  const max = Math.min(Number(a.maxBytes) || cap, cap);
  if (picked.size > max) {
    await io.run(a.onError, txt("media.tooBig", "That file is over {mb} MB, the most X0 Bot takes.", { mb: Math.round(max / 1024 / 1024) }));
    return;
  }
  const path = a.path ?? "/v1/files";
  if (!isApiPath(path)) { await io.run(a.onError, failed); return; }

  // One upload at a time: a second pick replaces the first.
  if (sending) { sending.stopped = true; sending.task?.cancelAsync().catch(() => {}); }
  const mine: { owner: unknown; task: FileSystem.UploadTask | null; stopped: boolean } = { owner: io.owner, task: null, stopped: false };
  sending = mine;
  const p = picked;
  const show = (sent: number, total: number) => { if (a.progressTo && !mine.stopped) io.set(a.progressTo, progressOf(p.name, p.kind, sent, total)); };
  const often = every(num("media.progressMs", 150));
  show(0, p.size);
  const file = await underItsName(p);
  try {
    const base = await getBaseUrl();
    const task = FileSystem.createUploadTask(`${base}${path}`, file.uri, {
      httpMethod: "POST",
      uploadType: FileSystem.FileSystemUploadType.MULTIPART,
      fieldName: "file",
      mimeType: p.mime,
      headers: { ...(await commonHeaders()) },
    }, (d) => {
      const done = d.totalBytesExpectedToSend > 0 && d.totalBytesSent >= d.totalBytesExpectedToSend;
      if (often(done)) show(d.totalBytesSent, d.totalBytesExpectedToSend || p.size);
    });
    mine.task = task;
    if (mine.stopped) { task.cancelAsync().catch(() => {}); return; }
    const res = await task.uploadAsync();
    if (mine.stopped) return;
    if (!res) throw new Error("upload: no answer");
    if (a.progressTo) io.set(a.progressTo, undefined);
    if (res.status < 200 || res.status >= 300) {
      console.warn(`[Tailzu][media] upload refused: ${res.status} ${String(res.body ?? "").slice(0, 200)}`);
      await io.run(a.onError, refusalWords(res.status, String(res.body ?? ""), {
        fallback: failed,
        signedOut: txt("error.unauthorized", "Your session has expired. Sign in again to continue."),
        tooMany: txt("error.rateLimited", "Too many requests. Wait a moment, then try again."),
        off: txt("media.filesOff", "Sending files isn't switched on yet."),
      }));
      return;
    }
    let answer: Record<string, unknown>;
    try { answer = JSON.parse(res.body) as Record<string, unknown>; } catch { throw new Error(`upload: not JSON: ${String(res.body).slice(0, 80)}`); }
    // The answer as the server gave it, with the name it was picked with and its size in words, for the screen.
    //
    // `pic` is the file STILL ON THIS PHONE, as an image source a screen can draw ({ url }, which is what
    // resolveMedia takes). Nothing serves an uploaded file's bytes back — /v1/files answers with the file's facts and
    // no address — so a screen that wants to SHOW what was just attached has only the local copy, and only while the
    // screen lives. A server screen reaches it by binding an Image's `source` to where this landed (the insert card
    // on the ask bar does: experience/bots/ask.ts). For anything that is not a picture it is still the local path,
    // and an Image simply draws nothing for it.
    const bytes = Number((answer.file as { bytes?: unknown } | undefined)?.bytes) || p.size;
    io.set(a.assignTo, { ...answer, name: p.name, size: progressOf(p.name, p.kind, 0, bytes).size, pic: { url: p.uri }, picked: p.kind });
    await io.run(a.onSuccess);
  } catch (e) {
    if (mine.stopped) return;
    warn("upload", e);
    if (a.progressTo) io.set(a.progressTo, undefined);
    await io.run(a.onError, userErrorMessage(e, failed));
  } finally {
    file.done();
    if (sending === mine) sending = null;
  }
}

// =================================================================== play a sound

interface Playing { owner: unknown; id: string; statePath?: string; io: MediaIO; player: AudioPlayer; sub: { remove(): void } | null; watchdog?: ReturnType<typeof setTimeout> }
let playing: Playing | null = null;
/** A sound being fetched, not playing yet: a press on its button (stop) or leaving its screen drops it. */
let pending: { owner: unknown; statePath?: string; io: MediaIO; dropped: boolean } | null = null;
/** A server sound fetched once this session: its address → the file in our cache. */
const fetched = new Map<string, string>();

/** A server path's sound as a file of ours, fetched with the session; a refusal in words. */
async function soundFile(path: string): Promise<string> {
  const had = fetched.get(path);
  if (had) {
    const info = await FileSystem.getInfoAsync(had).catch(() => null);
    if (info?.exists) return had;
    fetched.delete(path);
  }
  if (!FileSystem.cacheDirectory) throw new Error("no cache directory");
  const to = `${FileSystem.cacheDirectory}tz-sound-${fetched.size}-${Date.now().toString(36)}.mp3`;
  const base = await getBaseUrl();
  const res = await FileSystem.downloadAsync(`${base}${path}`, to, { headers: { ...(await commonHeaders()) } });
  if (res.status < 200 || res.status >= 300) {
    let said = "";
    try { said = String((JSON.parse(await FileSystem.readAsStringAsync(to)) as { message?: unknown }).message ?? ""); } catch { /* not JSON */ }
    FileSystem.deleteAsync(to, { idempotent: true }).catch(() => {});
    throw new Refused(res.status === 503 && said ? said : txt("media.playFailed", "Couldn't play that. Try again."));
  }
  fetched.set(path, to);
  return to;
}

/** Stop whatever plays, or is about to (the state that showed it is cleared). */
/**
 * SEND A FILE THIS PHONE ALREADY HAS (action sendFile, SEND_FILE_CAPABILITY): a picture a Camera node took (`$event.uri`), to one of
 * our own paths, multipart under `field` ("file"), signed in. Only a file in the app's own storage (file://); it is deleted once sent.
 */
export async function sendFile(a: { uri?: unknown; path?: unknown; field?: unknown; mime?: unknown; keep?: unknown }): Promise<boolean> {
  const uri = typeof a.uri === "string" ? a.uri : "";
  const path = typeof a.path === "string" ? a.path : "";
  if (!/^file:\/\//.test(uri) || uri.includes("..") || !/^\/v1\/[A-Za-z0-9/_?=&.-]+$/.test(path)) return false;
  try {
    const base = await getBaseUrl();
    const res = await FileSystem.uploadAsync(`${base}${path}`, uri, {
      httpMethod: "POST", uploadType: FileSystem.FileSystemUploadType.MULTIPART,
      fieldName: typeof a.field === "string" && /^[a-z]{1,20}$/.test(a.field) ? a.field : "file",
      mimeType: typeof a.mime === "string" && /^[a-z]+\/[\w.+-]+$/.test(a.mime) ? a.mime : "image/jpeg",
      headers: { ...(await commonHeaders()) },
    });
    return res.status >= 200 && res.status < 300;
  } catch {
    return false;
  } finally {
    if (a.keep !== true) FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
  }
}

/** Whether this module holds the microphone or the speaker now (a recording or a sound, going or on its way): the wake listener waits. */
export function mediaBusy(): boolean { return !!heard || !!starting || !!pending || !!playing; }

export function stopAudio(): void {
  const w = pending;
  pending = null;
  if (w) {
    w.dropped = true;
    if (w.statePath) w.io.set(w.statePath, undefined);
  }
  const p = playing;
  if (!p) return;
  playing = null;
  if (p.watchdog) clearTimeout(p.watchdog);
  try { p.sub?.remove(); } catch { /* gone */ }
  try { p.player.pause(); } catch { /* gone */ }
  try { p.player.remove(); } catch { /* gone */ }
  if (p.statePath) p.io.set(p.statePath, undefined);
}

export async function playAudio(a: PlaySpec, io: MediaIO): Promise<void> {
  if (hasGone(io.owner)) return;
  stopAudio();
  const id = String(a.id ?? a.url);
  const url = fillPath(String(a.url ?? ""), (path) => io.get(path));
  const src = soundSource(url);
  const failed = txt("media.playFailed", "Couldn't play that. Try again.");
  // NOT WHILE A LIVE CALL IS ON. Playing sets the audio session, and setting it under the call's own session is what takes a
  // call's voice away mid-sentence. The screen's onError runs instead, so nothing waits on a sound that will not come.
  if (callOn()) { await io.run(a.onError, txt("media.onCall", "Not while you're on a call.")); return; }
  if (!src) { await io.run(a.onError, failed); return; }
  // Shown at once, so the press is answered while the sound is fetched.
  if (a.statePath) io.set(a.statePath, playStateOf(id, 0, 0));
  const claim = { owner: io.owner, statePath: a.statePath, io, dropped: false };
  pending = claim;
  try {
    const uri = "path" in src ? await soundFile(src.path) : src.web;
    if (claim.dropped) return; // the session is not touched: something else may hold it by now
    await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }).catch(() => {});
    if (claim.dropped) return; // stopped, another sound, or the screen went, meanwhile
    pending = null;
    const player = createAudioPlayer({ uri }, { updateInterval: num("media.playTickMs", 250) });
    const me: Playing = { owner: io.owner, id, statePath: a.statePath, io, player, sub: null };
    playing = me;
    const from = Date.now();
    me.sub = player.addListener("playbackStatusUpdate", (s) => {
      if (playing !== me) return;
      if (me.watchdog && s.isLoaded) { clearTimeout(me.watchdog); me.watchdog = undefined; }
      if (s.didJustFinish) {
        stopAudio();
        void io.run(a.onEnd, undefined, Date.now() - from);
        return;
      }
      if (s.isLoaded && a.statePath) io.set(a.statePath, playStateOf(id, s.currentTime, s.duration));
    });
    // A sound that never loads is said, not waited on.
    me.watchdog = setTimeout(() => {
      if (playing !== me) return;
      stopAudio();
      void io.run(a.onError, failed);
    }, num("media.playLoadMs", 10000));
    player.play();
  } catch (e) {
    if (claim.dropped) return;
    if (pending === claim) pending = null;
    if (playing?.player && playing.id === id) stopAudio();
    warn("play", e);
    if (a.statePath) io.set(a.statePath, undefined);
    await io.run(a.onError, e instanceof Refused ? e.message : userErrorMessage(e, failed));
  }
}

// =================================================================== speak

interface Listening {
  owner: unknown; io: MediaIO; spec: RecordSpec; state: "listening" | "busy"; stopped: boolean; from: number;
  recorder: InstanceType<typeof AudioModule.AudioRecorder>; meter?: ReturnType<typeof setInterval>; limit?: ReturnType<typeof setTimeout>;
}
let heard: Listening | null = null;

// The bots' little sounds (sounds.ts) never cut into a sound of ours or the microphone, nor touch the session meanwhile.
// A live call counts too: a sound sets the session (sounds.ts SFX_MODE) and would set it under the call's own.
yieldSoundsTo(() => !!playing || !!pending || !!heard || callOn());

/** The app's recording format (the one VoiceButton sends), with the level metered for the bars. */
function recordingOptions(): Record<string, unknown> {
  const p = { ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true } as Record<string, any>;
  const common = { extension: p.extension, sampleRate: p.sampleRate, numberOfChannels: p.numberOfChannels, bitRate: p.bitRate, isMeteringEnabled: true };
  return Platform.OS === "ios" ? { ...common, directory: p.directory, ...p.ios } : { ...common, directory: p.directory, ...p.android };
}

const say = (h: Listening, v: "listening" | "busy" | "idle") => { if (h.spec.statePath) h.io.set(h.spec.statePath, v); };
const level = (h: Listening, v: number) => { if (h.spec.levelTo && h.io.get(h.spec.levelTo) !== v) h.io.set(h.spec.levelTo, v); };

function quiet(h: Listening) {
  if (h.meter) clearInterval(h.meter);
  if (h.limit) clearTimeout(h.limit);
  h.meter = h.limit = undefined;
}

let listenOn: () => boolean = () => false;

/** voiceLive.ts: whether a listen is starting or open. It says so here because it imports this file. */
export function leaveSessionTo(check: () => boolean): void {
  listenOn = check;
}

/** Let go of a recorder, and the session back to playing unless another recording, a listen or a call has it by now. */
function letGo(recorder: Listening["recorder"] | null, h: Listening | null = null) {
  try { (recorder as unknown as { release?: () => void } | null)?.release?.(); } catch { /* gone */ }
  if (starting || (heard && heard !== h) || listenOn() || callOn()) return;
  setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
}

/** The recording on its way to opening (the permission, the recorder). `off`: it was stopped, or its screen went; it never opens. */
let starting: { io: MediaIO; spec: RecordSpec; off: boolean } | null = null;

export async function recordVoice(a: RecordSpec, io: MediaIO): Promise<void> {
  if (hasGone(io.owner)) return;
  // The second tap: stop, and write it down.
  if (heard && heard.owner === io.owner) {
    if (heard.state === "listening") await finish(heard, Date.now() - heard.from);
    return;
  }
  const first = starting;
  if (first) { first.off = true; starting = null; }
  // A second tap before the microphone was open stops it too: nothing was heard, and the screen is told so.
  if (first && first.io.owner === io.owner) {
    await first.io.run(first.spec.onError, txt("media.noAudio", "I didn't hear anything. Try again."));
    return;
  }
  if (heard) cancelRecording();
  const off = txt("media.micOff", "X0 Bot needs the microphone to hear you.");
  // The live call has the microphone, for the same reason playAudio stands aside (and it sets the session here too).
  if (callOn()) { await io.run(a.onError, txt("media.onCall", "Not while you're on a call.")); return; }
  const me = { io, spec: a, off: false };
  starting = me;
  // It could not start: no longer on its way by the time the screen hears of it, so what the screen runs may record again.
  const fail = async (ref: ActionRef | undefined, words: string) => {
    if (me.off) return;
    if (starting === me) starting = null;
    await io.run(ref, words);
  };
  try {
    await io.yieldMic?.();
    const perm = await AudioModule.requestRecordingPermissionsAsync();
    if (me.off) return;
    if (!perm.granted) {
      await fail(perm.canAskAgain === false ? (a.onBlocked ?? a.onError) : a.onError, off);
      return;
    }
  } catch (e) {
    warn("mic permission", e);
    await fail(a.onError, off);
    return;
  }
  stopAudio();
  let recorder: Listening["recorder"] | null = null;
  try {
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    recorder = new AudioModule.AudioRecorder(recordingOptions() as never);
    await recorder.prepareToRecordAsync();
    if (me.off) { letGo(recorder); return; }
    recorder.record();
  } catch (e) {
    warn("mic start", e);
    if (starting === me) starting = null;
    letGo(recorder);
    await fail(a.onError, txt("media.micFailed", "Couldn't start the microphone. Try again."));
    return;
  }
  starting = null;
  const h: Listening = { owner: io.owner, io, spec: a, state: "listening", stopped: false, from: Date.now(), recorder };
  heard = h;
  say(h, "listening");
  level(h, 0);
  h.meter = setInterval(() => {
    if (h.stopped || h.state !== "listening") return;
    try { level(h, levelOf((h.recorder.getStatus() as { metering?: number }).metering)); } catch { /* not ready */ }
  }, num("media.meterMs", 120));
  const most = Math.max(5, Math.min(600, Number(a.maxSeconds) || 120));
  h.limit = setTimeout(() => { if (h.state === "listening" && !h.stopped) void finish(h, most * 1000); }, most * 1000);
}

async function finish(h: Listening, lasted: number): Promise<void> {
  try { await writeDown(h, lasted); } finally { if (heard === h) heard = null; }
}

/** Stop listening, send the take, write the words in. Taps meanwhile are ignored (`heard` is still this one). */
async function writeDown(h: Listening, lasted: number): Promise<void> {
  // Done with, before the screen hears of it: what the screen runs may record again (a long recording is one part after another).
  const over = () => { if (heard === h) heard = null; say(h, "idle"); };
  h.state = "busy";
  quiet(h);
  say(h, "busy");
  level(h, 0);
  const a = h.spec;
  let uri: string | null = null;
  try {
    await h.recorder.stop();
    uri = h.recorder.uri;
  } catch (e) {
    warn("mic stop", e);
  }
  letGo(h.recorder, h);
  if (h.stopped) return;
  if (!uri) { over(); await h.io.run(a.onError, txt("media.noAudio", "I didn't hear anything. Try again."), lasted); return; }
  try {
    const { cleanedText } = await api.transcribeClean(uri, a.language ? { language: a.language } : {});
    if (h.stopped) return;
    const words = String(cleanedText ?? "").trim();
    over();
    if (!words) { await h.io.run(a.onError, txt("media.noWords", "I didn't catch that. Try again."), lasted); return; }
    h.io.set(a.assignTo, a.append ? joinWords(h.io.get(a.assignTo), words) : words);
    await h.io.run(a.onDone, words, lasted);
  } catch (e) {
    if (h.stopped) return;
    warn("transcribe", e);
    over();
    await h.io.run(a.onError, userErrorMessage(e, txt("media.transcribeFailed", "Couldn't turn that into words. Try again.")), lasted);
  }
}

/** Throw the recording away (the screen went). */
function cancelRecording(): void {
  const h = heard;
  if (!h) return;
  h.stopped = true;
  quiet(h);
  if (h.state === "listening") {
    h.recorder.stop().then(() => {
      const uri = h.recorder.uri;
      if (uri) FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
    }).catch(() => {}).finally(() => letGo(h.recorder, h));
  } else {
    letGo(h.recorder, h);
  }
  heard = null;
}

// =================================================================== leaving a screen

/** The screen whose store is `owner` has gone: its sound stops, its recording and its upload are dropped. */
export function leaveMedia(owner: unknown): void {
  if (playing?.owner === owner || pending?.owner === owner) stopAudio();
  if (heard?.owner === owner) cancelRecording();
  if (starting && starting.io.owner === owner) { starting.off = true; starting = null; }
  const up = sending;
  if (up && up.owner === owner) { up.stopped = true; up.task?.cancelAsync().catch(() => {}); sending = null; }
}
