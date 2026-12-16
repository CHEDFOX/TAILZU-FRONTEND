// The Apple Watch app is written in its own repo (TAILZU-I-WATCH) and built inside this one: a watch app has to ride in its
// iPhone app to be its companion. This copies the watch repo's two target folders into app/targets, where
// @bacons/apple-targets builds them with the iPhone app:
//
//   TAILZU-I-WATCH/watch/          -> app/targets/watch               the watch app
//   TAILZU-I-WATCH/complication/   -> app/targets/watch-complication  its complication (embedded in the watch app)
//
//   node tools/watch-sync.mjs [path to TAILZU-I-WATCH]           copy (default path: a checkout beside this repo)
//   node tools/watch-sync.mjs [path to TAILZU-I-WATCH] --check   only say whether the copies match (exit 1 if not)
//
// The copies are committed here, so a build needs nothing but this repo. Change the watch app in TAILZU-I-WATCH, then run
// this and commit both. No dependencies.
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const check = args.includes("--check");
const from = resolve(args.find((a) => !a.startsWith("--")) ?? join(repo, "..", "TAILZU-I-WATCH"));
const PAIRS = [["watch", "watch"], ["complication", "watch-complication"]];

const files = (dir, base = dir, out = new Map()) => {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir).sort()) {
    if (name === ".DS_Store") continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) files(p, base, out);
    else out.set(p.slice(base.length + 1), readFileSync(p));
  }
  return out;
};

let differs = false;
for (const [src, dst] of PAIRS) {
  const a = join(from, src);
  const b = join(repo, "app", "targets", dst);
  if (!existsSync(a)) {
    console.error(`No ${src}/ in ${from}. Give the path to a TAILZU-I-WATCH checkout.`);
    process.exit(2);
  }
  if (check) {
    const want = files(a);
    const have = files(b);
    const same = want.size === have.size && [...want].every(([k, v]) => have.get(k)?.equals(v));
    if (!same) { differs = true; console.log(`app/targets/${dst} differs from TAILZU-I-WATCH/${src}`); }
    continue;
  }
  rmSync(b, { recursive: true, force: true });
  cpSync(a, b, { recursive: true, filter: (p) => !p.endsWith(".DS_Store") });
  console.log(`app/targets/${dst} <- ${src}/`);
}
if (check) {
  if (differs) { console.log("Run: node tools/watch-sync.mjs"); process.exit(1); }
  console.log("The watch targets match TAILZU-I-WATCH.");
}
