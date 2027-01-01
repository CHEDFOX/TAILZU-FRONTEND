/** Quiet phone's two doors, through the natives gate (quietCore.ts has the rules). */
import { tulmiQuiet } from "./natives";
import { quietCapsFrom, quietOpenFrom } from "./quietCore";

export const quietCaps = (): string[] => quietCapsFrom(tulmiQuiet());
export const openQuietPhone = () => quietOpenFrom(tulmiQuiet());
