/**
 * THE TYPE BOX REMEMBERS (capability DraftKeep), the rules. No React Native import: draftKeep.ts does the IO (the phone's own
 * copy in local.ts, the GET and the PUT, the timers, the app going to the back and coming to the front, the live event) and
 * hands it all in here, so the tests can drive every rule with a fake clock and a fake server.
 *
 * WHAT IT IS FOR. Words typed into a chat's box and not sent stay there when the app is closed or killed, and show up on the
 * person's other devices. The server marks the boxes that remember with `keep: { box, path }` (TextField and MentionField)
 * and only for a build that says DraftKeep.
 *
 * ONE DraftBox PER BOX NAME, for the whole run of the app (not per field): a refresh that brings a new Store remounts the
 * field, and the box it comes back to still knows what is waiting, what is on its way to the server and what the last answer
 * said. A field attaches to its box while it is mounted.
 *
 * THE RECORD, per account and box: { value, at, dirty }. `value` is what the box holds (null when empty), `at` the server's
 * clock of the last value this phone got from it or gave it (0: never), `dirty` that the phone has a change the server has
 * not taken yet. It is written to the phone at every change, so it is what survives a kill.
 *
 * THE RULES, in short:
 *   A field appears: words already in the store that the record does not have are a fresh edit; otherwise the record's words
 *     go into the box at once (seedFor, before the first frame). Then the server is asked, unless a change is waiting, which
 *     is sent instead.
 *   The server's answer is taken only when nothing was changed here since it was asked, nothing is waiting, and it is newer.
 *   A change is kept at once and sent after a quiet `saveMs`; a box emptied (sent or cleared) is sent at once.
 *   A PUT that fails stays dirty and goes again at the next change, mount, or return to the front; a 400 never with the
 *     same value. Words longer than the server takes are not sent at all (and never cut).
 *   Going to the back, or the field going away: what is waiting goes now.
 *   Another device's live event: asked again, only when clean and the event is newer. Our own echo (the run's `from`) is
 *     ignored.
 *
 * The same box may be written by a TextField on one device (a string) and a MentionField on another (a MentionDraft), so
 * each field reads both shapes: a text field takes an object's `text`, a mention field takes a string as its words.
 */

export type Shape = "text" | "draft";
/** What the server keeps: a string, a flat object of strings, or null for empty. */
export type Kept = string | Record<string, string> | null;
export interface KeptRecord { value: Kept; at: number; dirty: boolean }

/** What the server takes (its own limits; a value past them is refused with a 400, so it is not sent at all). */
export const KEEP_LIMITS = { textChars: 4000, keys: 12, objectBytes: 6000 } as const;
/** How long an answer may take before it is given up (the box never waits on it). */
export const KEEP_WAIT_MS = 8000;
/** The MentionDraft's keys (mentionCore.ts), in the order the draft has them. */
export const DRAFT_KEYS = ["text", "toId", "toName", "bot", "botName", "thingId", "thingTitle"] as const;

export const EMPTY_RECORD: KeptRecord = { value: null, at: 0, dirty: false };

/** `keep` as the server sends it, or null when it is not one: a plain box name and a /v1/ path. */
export function readKeep(k: unknown): { box: string; path: string } | null {
  if (!k || typeof k !== "object") return null;
  const o = k as Record<string, unknown>;
  const box = typeof o.box === "string" ? o.box : "";
  const path = typeof o.path === "string" ? o.path : "";
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(box)) return null;
  if (!path.startsWith("/v1/") || path.length > 256) return null;
  return { box, path };
}

const bytes = (s: string): number => {
  let n = 0;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); n += c < 0x80 ? 1 : c < 0x800 ? 2 : (c & 0xfc00) === 0xd800 ? (i++, 4) : 3; }
  return n;
};

/** The words of any value: a string as it is, an object's `text`, anything else nothing. */
export function textOf(v: unknown): string {
  if (typeof v === "string") return v;
  if (v && typeof v === "object" && typeof (v as Record<string, unknown>).text === "string") return (v as Record<string, string>).text;
  return "";
}

/** Any value as a MentionDraft: a string is its words with no chips, an object gives its string keys, anything else is empty. */
export function draftOfValue(v: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  const o = v && typeof v === "object" ? (v as Record<string, unknown>) : null;
  for (const k of DRAFT_KEYS) out[k] = o && typeof o[k] === "string" ? (o[k] as string) : "";
  if (typeof v === "string") out.text = v;
  return out;
}

/** A value in a field's own shape, ready to write into its store (null is the empty box). */
export function shaped(shape: Shape, v: unknown): string | Record<string, string> {
  return shape === "text" ? textOf(v) : draftOfValue(v);
}

/**
 * What a value MEANS to a field of this shape, as one string, so two values compare. Every empty value is the same ("" for
 * a text field; no words for a mention field, whose words are trimmed, as MentionField trims what it writes). This is what
 * stops an adopted value echoing back: the field writes it in its own shape, and it means the same.
 */
export function meaning(shape: Shape, v: unknown): string {
  if (shape === "text") { const t = textOf(v); return t === "" ? "" : JSON.stringify(t); }
  const d = draftOfValue(v);
  d.text = d.text.trim();
  if (!d.text) return "";
  return JSON.stringify(DRAFT_KEYS.map((k) => d[k]));
}

export const sameIn = (shape: Shape, a: unknown, b: unknown): boolean => meaning(shape, a) === meaning(shape, b);
export const isEmptyIn = (shape: Shape, v: unknown): boolean => meaning(shape, v) === "";

/** What a field's value is sent and kept as: null when empty, the words for a text field, the whole draft for a mention field. */
export function keptOf(shape: Shape, v: unknown): Kept {
  if (isEmptyIn(shape, v)) return null;
  return shape === "text" ? textOf(v) : draftOfValue(v);
}

/** A value the server keeps, or undefined when it is not one (an answer's `value`, a record read back). */
export function readKept(v: unknown): Kept | undefined {
  if (v === null) return null;
  if (typeof v === "string") return v === "" ? null : v;
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  const o = v as Record<string, unknown>;
  const out: Record<string, string> = {};
  let n = 0;
  for (const k of Object.keys(o)) {
    if (typeof o[k] !== "string") continue;
    if (++n > KEEP_LIMITS.keys) break;
    out[k] = o[k] as string;
  }
  return typeof out.text === "string" && out.text !== "" ? out : null;
}

/** Whether the server would take this value (its limits). A value it would not is never sent. */
export function sendable(v: Kept): boolean {
  if (v === null) return true;
  if (typeof v === "string") return v.length <= KEEP_LIMITS.textChars;
  const keys = Object.keys(v);
  if (keys.length > KEEP_LIMITS.keys) return false;
  if (keys.some((k) => typeof v[k] !== "string")) return false;
  return bytes(JSON.stringify(v)) <= KEEP_LIMITS.objectBytes;
}

/** A GET's answer: { value, at }, or null when it is not one (and then nothing changes). */
export function readAnswer(raw: unknown): { value: Kept; at: number } | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const at = o.at;
  if (typeof at !== "number" || !Number.isFinite(at) || at < 0) return null;
  const value = readKept(o.value ?? null);
  if (value === undefined) return null;
  return { value, at };
}

/** A PUT's answer's `at`, or null. */
export function answerAt(raw: unknown): number | null {
  const at = raw && typeof raw === "object" ? (raw as Record<string, unknown>).at : undefined;
  return typeof at === "number" && Number.isFinite(at) && at >= 0 ? at : null;
}

/** A live event's data: { from, at }, or null. No words ever come in one. */
export function readHeard(data: unknown): { from: string; at: number } | null {
  if (!data || typeof data !== "object") return null;
  const o = data as Record<string, unknown>;
  if (typeof o.at !== "number" || !Number.isFinite(o.at)) return null;
  return { from: typeof o.from === "string" ? o.from : "", at: o.at };
}

/** The record as the phone keeps it ({ v, at, d }: short, it is written at every change). */
export function packRecord(r: KeptRecord): { v: Kept; at: number; d: boolean } {
  return { v: r.value, at: r.at, d: r.dirty };
}

/** A record read back from the phone, or null when there is none (or it is not one). */
export function unpackRecord(raw: unknown): KeptRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const value = readKept(o.v ?? null);
  if (value === undefined) return null;
  const at = typeof o.at === "number" && Number.isFinite(o.at) && o.at >= 0 ? o.at : 0;
  return { value, at, dirty: o.d === true };
}

const sameRecord = (a: KeptRecord, b: KeptRecord): boolean => JSON.stringify(packRecord(a)) === JSON.stringify(packRecord(b));

/** A field attached to its box: its shape, and its value in its own store. */
export interface DraftField {
  shape: Shape;
  read(): unknown;
  write(v: unknown): void;
}

/** Everything a box does to the world, handed in. */
export interface BoxIO {
  /** GET <path>: the raw answer; rejects when it fails. */
  get(path: string): Promise<unknown>;
  /** PUT <path> { value, from }: the raw answer; rejects when it fails, with `status` on the error when the server answered. */
  put(path: string, value: Kept, from: string): Promise<unknown>;
  /** The record the phone kept for this box (raw, as local.ts gives it back). */
  readRecord(): unknown;
  /** Keep the record on the phone; false when the phone refused it (too big). */
  writeRecord(packed: ReturnType<typeof packRecord>): boolean;
  /** Forget the phone's copy. */
  removeRecord(): void;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
  now(): number;
  /** The quiet time before a change is sent (knob draft.saveMs). */
  saveMs(): number;
  /** This app run's own id (the echo of our own write carries it). */
  from: string;
}

/**
 * HOW LONG AFTER THE PERSON'S LAST CHANGE AN ANSWER FROM ELSEWHERE WAITS. The box is not dirty once the server has taken
 * the change, which can be a moment after the person stopped for breath; a value from another device arriving then would
 * replace the words under their fingers. So it waits until they have been still a little longer, then is asked again.
 */
export const holdMsOf = (saveMs: number): number => Math.max(0, saveMs) + 2000;

export class DraftBox {
  readonly box: string;
  path: string;
  private io: BoxIO;
  private rec: KeptRecord;
  private fields = new Set<DraftField>();
  /** Bumped by every change made here (typing, a send): an answer to a GET asked before it is never taken. */
  private seq = 0;
  /** Bumped when the record is replaced from outside (another account, the phone's copy loaded late): every answer in flight is dropped. */
  private gen = 0;
  private lastEditAt = Number.NEGATIVE_INFINITY;
  private saveTimer: unknown = null;
  private holdTimer: unknown = null;
  private putting = false;
  /** A flush asked for while a PUT was on its way: done when it lands. */
  private again = false;
  /** The meaning of the last value the server refused (400), so it is not sent again. */
  private refused: string | null = null;

  constructor(box: string, path: string, io: BoxIO) {
    this.box = box;
    this.path = path;
    this.io = io;
    this.rec = unpackRecord(io.readRecord()) ?? { ...EMPTY_RECORD };
  }

  /** The record now (tests, and nothing else needs it). */
  record(): KeptRecord { return { ...this.rec }; }
  attached(): number { return this.fields.size; }

  private save(): void {
    let ok = false;
    try { ok = this.io.writeRecord(packRecord(this.rec)); } catch { ok = false; }
    // Too big for the phone: not kept here, and no older, smaller copy left behind to come back at the next start.
    if (!ok) { try { this.io.removeRecord(); } catch { /* nothing kept either way */ } }
  }

  /**
   * THE FIRST FRAME: what to put in the field's store before it draws, or undefined to leave it. Only into an empty box,
   * and only when the record has words. Pure: called while drawing, maybe twice.
   */
  seedFor(shape: Shape, current: unknown): string | Record<string, string> | undefined {
    if (!isEmptyIn(shape, current)) return undefined;
    if (isEmptyIn(shape, this.rec.value)) return undefined;
    return shaped(shape, this.rec.value);
  }

  /** A field is mounted. Returns the way to detach it. */
  attach(field: DraftField, path?: string): () => void {
    if (path) this.path = path;
    this.fields.add(field);
    const cur = field.read();
    if (!isEmptyIn(field.shape, cur) && !sameIn(field.shape, cur, this.rec.value)) {
      // Words the screen started the box with (a param): a fresh edit, kept and sent, never replaced.
      this.change(cur, field.shape);
    } else if (isEmptyIn(field.shape, cur) && !isEmptyIn(field.shape, this.rec.value)) {
      // The first frame did not get them (seedFor): now.
      field.write(shaped(field.shape, this.rec.value));
    }
    this.refresh();
    return () => this.detach(field);
  }

  private detach(field: DraftField): void {
    if (!this.fields.delete(field)) return;
    // The field goes away: what is waiting goes now, not after the quiet time.
    if (this.rec.dirty) this.flush();
    if (this.fields.size === 0 && this.holdTimer !== null) { this.io.clearTimer(this.holdTimer); this.holdTimer = null; }
  }

  /** The words in a field changed (typing, a paste, a chip, the screen clearing it after a send). */
  change(raw: unknown, shape: Shape): void {
    if (sameIn(shape, raw, this.rec.value)) return;
    this.seq++;
    this.lastEditAt = this.io.now();
    const value = keptOf(shape, raw);
    this.rec = { value, at: this.rec.at, dirty: true };
    this.save();
    // Emptied: at once, so another device stops showing it and a refresh racing the save cannot bring it back.
    if (value === null) this.flush();
    else this.schedule();
  }

  /**
   * THE BOX WAS SENT (its field's own send). The words are gone from the box's memory even if the screen has not cleared the
   * field yet: a screen that fetches itself again before it clears the box must not get the sent words back from here.
   */
  sent(): void {
    if (this.rec.value === null && !this.rec.dirty) return;
    this.seq++;
    this.lastEditAt = this.io.now();
    this.rec = { value: null, at: this.rec.at, dirty: true };
    this.save();
    this.flush();
  }

  private schedule(): void {
    if (this.saveTimer !== null) this.io.clearTimer(this.saveTimer);
    this.saveTimer = this.io.setTimer(() => { this.saveTimer = null; this.flush(); }, Math.max(0, this.io.saveMs()));
  }

  /** Send what is waiting, now. Nothing when nothing is; once it lands when a PUT is already on its way. */
  flush(): void {
    if (this.saveTimer !== null) { this.io.clearTimer(this.saveTimer); this.saveTimer = null; }
    if (!this.rec.dirty) return;
    if (this.putting) { this.again = true; return; }
    const value = this.rec.value;
    const sig = JSON.stringify(value);
    // Too long for the server (never cut, it is the person's words), or refused once already: kept here only.
    if (!sendable(value) || sig === this.refused) return;
    const seq = this.seq, gen = this.gen;
    this.putting = true;
    let call: Promise<unknown>;
    try { call = this.io.put(this.path, value, this.io.from); } catch (e) { call = Promise.reject(e); }
    call.then(
      (raw) => {
        if (gen !== this.gen) return;
        this.putting = false;
        const at = answerAt(raw);
        if (seq === this.seq) this.rec = { value, at: at ?? this.rec.at, dirty: false };
        // Typed since: still dirty (the next PUT is already scheduled), but the server's clock has moved for this phone.
        else this.rec = { ...this.rec, at: Math.max(this.rec.at, at ?? 0) };
        this.save();
        if (this.again) { this.again = false; this.flush(); }
      },
      (e: unknown) => {
        if (gen !== this.gen) return;
        this.putting = false;
        const status = e && typeof e === "object" ? (e as { status?: unknown }).status : undefined;
        if (status === 400) this.refused = sig;
        // Stays dirty: tried again at the next change, mount, or return to the front. A change made meanwhile goes now.
        if (this.again) { this.again = false; if (seq !== this.seq) this.flush(); }
      },
    );
  }

  /** Push what is waiting, or else ask the server and take its answer if it is newer. */
  refresh(): void {
    if (this.fields.size === 0) return;
    if (this.rec.dirty) { this.flush(); return; }
    const seq = this.seq, gen = this.gen;
    let call: Promise<unknown>;
    try { call = this.io.get(this.path); } catch (e) { call = Promise.reject(e); }
    call.then(
      (raw) => {
        // Changed here since it was asked (even if the change has been taken since: an emptied box stays empty), or the
        // record was replaced: the answer is about a box that is not there any more.
        if (gen !== this.gen || seq !== this.seq || this.rec.dirty) return;
        const a = readAnswer(raw);
        if (!a || a.at <= this.rec.at) return;
        const wait = this.lastEditAt + holdMsOf(this.io.saveMs()) - this.io.now();
        if (wait > 0) { this.holdFor(wait); return; }
        try { this.adopt(a.value, a.at); } catch { /* a field that cannot take it keeps what it has */ }
      },
      () => { /* a GET that fails changes nothing */ },
    );
  }

  private holdFor(ms: number): void {
    if (this.holdTimer !== null) this.io.clearTimer(this.holdTimer);
    this.holdTimer = this.io.setTimer(() => { this.holdTimer = null; this.refresh(); }, ms);
  }

  /** The server's value into the record and every field on show (in its own shape; a field that already says it is left alone). */
  private adopt(value: Kept, at: number): void {
    this.rec = { value, at, dirty: false };
    this.save();
    for (const f of [...this.fields]) if (!sameIn(f.shape, f.read(), value)) f.write(shaped(f.shape, value));
  }

  /** The app went to the back: what is waiting goes now. */
  background(): void { if (this.rec.dirty) this.flush(); }

  /** The app is in front again. */
  resume(): void { this.refresh(); }

  /** A live `draft:<box>` event. Our own echo, a box with nothing on show, a change waiting here, or nothing newer: nothing. */
  heard(from: string, at: number): void {
    if (from === this.io.from) return;
    if (this.fields.size === 0 || this.rec.dirty) return;
    if (!(at > this.rec.at)) return;
    this.refresh();
  }

  /**
   * The phone's copy may have changed under us (another account signed in, everything cleared at sign-out, or the copy loaded
   * from disk late). The same record: nothing. Another: it replaces ours, everything on its way is dropped, the fields on show
   * get its value, and the server is asked again.
   */
  reload(): void {
    const next = unpackRecord(this.io.readRecord()) ?? { ...EMPTY_RECORD };
    if (sameRecord(next, this.rec)) return;
    this.gen++;
    this.seq++;
    if (this.saveTimer !== null) { this.io.clearTimer(this.saveTimer); this.saveTimer = null; }
    if (this.holdTimer !== null) { this.io.clearTimer(this.holdTimer); this.holdTimer = null; }
    this.putting = false;
    this.again = false;
    this.refused = null;
    this.lastEditAt = Number.NEGATIVE_INFINITY;
    this.rec = next;
    for (const f of [...this.fields]) if (!sameIn(f.shape, f.read(), next.value)) f.write(shaped(f.shape, next.value));
    this.refresh();
  }
}
