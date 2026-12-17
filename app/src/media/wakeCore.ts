/**
 * "HEY XO", THE PURE PART (wake.ts runs it): from the microphone's level, a few times a second, where a burst of speech starts and ends.
 * No audio is looked at here, only its loudness: nothing is sent anywhere until a burst has ended, and then only that burst.
 *
 *   new Bursts()                     one listening stretch
 *   b.feed(db, atMs)                 a level (dBFS, -160 to 0) → "none" | "started" | "ended" | "drop"
 *
 * The room's own noise is learned as it goes (a slow average of the quiet), so a fan or traffic is not speech. A burst starts when the
 * level stays WAKE_OVER dB above that floor for START_MS; it ends after QUIET_MS under it, or at MAX_MS whatever happens (a wake phrase
 * is short, and a long burst is someone talking, not calling). One shorter than MIN_MS is a knock or a cough: "drop".
 */
export const WAKE_OVER = 12;
export const START_MS = 150;
export const QUIET_MS = 650;
export const MIN_MS = 350;
export const MAX_MS = 4000;
/** Never quieter than this counts as speech, however quiet the room. */
const FLOOR_MIN = -60;

export type BurstEvent = "none" | "started" | "ended" | "drop";

export class Bursts {
  private floor = -50;
  private over = 0;
  private under = 0;
  private last = 0;
  private startedAt = 0;
  private on = false;

  /** The noise floor as learned so far (tests). */
  get noise(): number { return this.floor; }

  feed(db: number, atMs: number): BurstEvent {
    const dt = this.last ? Math.max(0, Math.min(500, atMs - this.last)) : 0;
    this.last = atMs;
    const level = Number.isFinite(db) ? Math.max(-160, Math.min(0, db)) : -160;
    const loud = level > Math.max(this.floor, FLOOR_MIN) + WAKE_OVER;
    if (!this.on) {
      // The floor follows the quiet only: speech never raises it.
      if (!loud) this.floor = this.floor * 0.95 + level * 0.05;
      this.over = loud ? this.over + dt : 0;
      if (this.over >= START_MS) { this.on = true; this.startedAt = atMs - this.over; this.under = 0; return "started"; }
      return "none";
    }
    this.under = loud ? 0 : this.under + dt;
    const long = atMs - this.startedAt >= MAX_MS;
    if (this.under >= QUIET_MS || long) {
      this.on = false;
      this.over = 0;
      const ms = atMs - this.startedAt - (long ? 0 : this.under);
      return ms < MIN_MS ? "drop" : "ended";
    }
    return "none";
  }
}
