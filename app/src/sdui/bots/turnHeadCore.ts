/**
 * TURNHEAD'S ARITHMETIC (TurnHead.tsx), pure: which angle of the head a drag shows, and where that angle is on the sheet.
 *
 * The server renders the bot's head from every angle into one picture (faces/turn/<colour>.webp): `cols` angles across, and for
 * each half of the turn `pitches` rows, one per tilt. These are the same sums the server's own drawing of the turn makes
 * (shell/modeHead.ts yawIndex, pitchRow), so the component and that drawing show the same angle at the same drag.
 *
 * Every function is a worklet: the drag runs on the UI thread, and so do these.
 */
export interface TurnSpec {
  cols: number; yaws: number; yawStep: number; pitches: number; pitchStep: number;
  perHalf: number; pitchPerQuarter: number; reach: number; rubber: number; k: number; damp: number;
}

/** The yaw angle's index at a drag across, 0..yaws-1 (0 facing you; turning to the right counts up). */
export function yawIndex(x: number, s: TurnSpec): number {
  "worklet";
  const j = Math.round(((x / s.perHalf) * 180) / s.yawStep);
  return ((j % s.yaws) + s.yaws) % s.yaws;
}

/** The tilt row at a drag up and down, 0..pitches-1 (the middle is level; up the screen tips the face up). */
export function pitchRow(y: number, s: TurnSpec): number {
  "worklet";
  const half = (s.pitches - 1) / 2;
  return Math.max(0, Math.min(s.pitches - 1, Math.round(((y / s.pitchPerQuarter) * 90) / s.pitchStep) + half));
}

/** The sheet's offset that puts the angle for (x, y) in the window, for a face `w` by `h`. */
export function sheetAt(x: number, y: number, w: number, h: number, s: TurnSpec): { left: number; top: number } {
  "worklet";
  const i = yawIndex(x, s);
  return { left: -(i % s.cols) * w, top: -(Math.floor(i / s.cols) * s.pitches + pitchRow(y, s)) * h };
}

/** Whether the drag is at rest: under half an angle each way, where the face's own picture shows instead of the sheet. */
export function atRest(x: number, y: number, s: TurnSpec): boolean {
  "worklet";
  return Math.abs(x) < (s.yawStep / 2 / 180) * s.perHalf && Math.abs(y) < (s.pitchStep / 2 / 90) * s.pitchPerQuarter;
}

/** The finger's travel as the drag: as it is up to `reach`, then a rubber band that gives at most `rubber` more. */
export function rubberBand(v: number, s: TurnSpec): number {
  "worklet";
  const a = Math.abs(v);
  if (a <= s.reach) return v;
  const over = a - s.reach;
  return Math.sign(v) * (s.reach + s.rubber * (1 - 1 / (1 + over / s.rubber)));
}

/** The rows the sheet has: every tilt, for each half of the turn. */
export const sheetRows = (s: TurnSpec): number => s.pitches * Math.ceil(s.yaws / s.cols);

/** The server's spec, read defensively: anything missing or odd is the shipped head's own numbers. */
export function specOf(p: Record<string, unknown> | null | undefined): TurnSpec {
  const n = (k: string, d: number, lo = 0.0001) => { const v = Number(p?.[k]); return Number.isFinite(v) && v >= lo ? v : d; };
  return {
    cols: Math.round(n("cols", 18, 1)), yaws: Math.round(n("yaws", 36, 1)), yawStep: n("yawStep", 10), pitches: Math.round(n("pitches", 7, 1)),
    pitchStep: n("pitchStep", 15), perHalf: n("perHalf", 143), pitchPerQuarter: n("pitchPerQuarter", 143), reach: n("reach", 150),
    rubber: n("rubber", 30), k: n("k", 28), damp: n("damp", 0.71),
  };
}
