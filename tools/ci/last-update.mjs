// Which over-the-air update to take back (.github/workflows/undo-update.yml): the newest one, or the one named. Prints its group id, and
// on stderr, for the run's summary, what goes and what comes back.
//
//   node tools/ci/last-update.mjs <the output of `eas update:list --json`> [group id]
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** The message an undo is published under (undo-update.yml). */
const UNDONE = "Taken back";

/** The update to take back and the one phones will have again (null: what the installed app came with). Throws with what to tell the person. */
export function pick(listed, wanted = "") {
  const groups = Array.isArray(listed?.currentPage) ? listed.currentPage.filter((g) => g && typeof g.group === "string") : [];
  if (!groups.length) throw new Error("No update has been published, so there is nothing to take back.");
  const bad = wanted ? groups.find((g) => g.group === wanted) : groups[0];
  if (!bad) throw new Error(`No recent update has the group id ${wanted}.`);
  // Taking back an undo puts the bad one out again: only when it is asked for by its id.
  if (!wanted && String(bad.message ?? "").includes(UNDONE)) throw new Error("The newest update is an undo already. To take that back too, give its group id.");
  const same = groups.filter((g) => g.runtimeVersion === bad.runtimeVersion);
  // Phones are given the newest one for their app, so only that one can be taken back.
  if (same[0] !== bad) throw new Error("That is not the newest update for its app version, so no phone is given it any more.");
  return { bad, back: same[1] ?? null };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { bad, back } = pick(JSON.parse(readFileSync(process.argv[2], "utf8")), (process.argv[3] ?? "").trim());
    const said = (g) => `${g.message ?? "(no message)"}, \`${g.group}\``;
    console.error(`### Undo\n\n- Goes: ${said(bad)}\n- Comes back: ${back ? said(back) : "what the installed app came with"}\n- For app version ${bad.runtimeVersion}\n`);
    console.log(bad.group);
  } catch (e) { console.error(`### Nothing was taken back\n\n${e.message}`); console.log(`::error::${e.message}`); process.exit(1); }
}
