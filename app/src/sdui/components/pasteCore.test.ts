// node --test --experimental-strip-types src/sdui/components/pasteCore.test.ts
//
// The box's own Paste (modules/tulmi-paste): what the native side hands over is kept to pictures and videos in our cache, at
// most eight, and each goes through the box's on.onPasteFiles in turn, the next only once the one before it is done.

import test from "node:test";
import assert from "node:assert";
import { cleanPasted, sendPasted } from "./pasteCore.ts";

const pic = (n: number) => ({ uri: `file:///var/mobile/Caches/tz-paste/a/Pasted%20picture%20${n}.png`, name: `Pasted picture ${n}.png`, mime: "image/png", size: 2048 });

test("keeps pictures and videos in our cache, with their names and sizes", () => {
  assert.deepStrictEqual(cleanPasted([pic(1), { uri: "file:///c/Pasted video.mp4", name: "Pasted video.mp4", mime: "video/mp4", size: 9 }]), [
    pic(1), { uri: "file:///c/Pasted video.mp4", name: "Pasted video.mp4", mime: "video/mp4", size: 9 },
  ]);
});

test("drops what is not ours or not a picture: a web address, a content address, a document, nothing at all", () => {
  assert.deepStrictEqual(cleanPasted([
    { uri: "https://example.com/a.png", name: "a.png", mime: "image/png", size: 1 },
    { uri: "content://media/external/images/1", name: "b.png", mime: "image/png", size: 1 },
    { uri: "file:///c/notes.pdf", name: "notes.pdf", mime: "application/pdf", size: 1 },
    null, 7, "file:///c/x.png",
  ]), []);
  assert.deepStrictEqual(cleanPasted(undefined), []);
  assert.deepStrictEqual(cleanPasted({ files: [pic(1)] }), []);
});

test("a nameless file gets a plain name; a size that is not one is 0; at most eight", () => {
  assert.deepStrictEqual(cleanPasted([{ uri: "file:///c/x.jpg", mime: "image/jpeg", size: "big" }]), [
    { uri: "file:///c/x.jpg", name: "Pasted picture", mime: "image/jpeg", size: 0 },
  ]);
  assert.strictEqual(cleanPasted(Array.from({ length: 12 }, (_, i) => pic(i))).length, 8);
});

test("each file goes up through the box's action, one after another", async () => {
  const seen: string[] = [];
  let running = 0;
  const fire = async (event: string, value?: unknown) => {
    running += 1;
    assert.strictEqual(running, 1, "never two uploads at once: a new one would stop the one before it");
    seen.push(`${event}:${(value as { file: { name: string } }).file.name}`);
    await new Promise((r) => setTimeout(r, 5));
    running -= 1;
  };
  await sendPasted(fire, [pic(1), pic(2)]);
  assert.deepStrictEqual(seen, ["onPasteFiles:Pasted picture 1.png", "onPasteFiles:Pasted picture 2.png"]);
});

test("one that fails does not stop the rest", async () => {
  const seen: string[] = [];
  await sendPasted(async (_e, v) => {
    const name = (v as { file: { name: string } }).file.name;
    seen.push(name);
    if (name.includes("1")) throw new Error("refused");
  }, [pic(1), pic(2)]);
  assert.deepStrictEqual(seen, ["Pasted picture 1.png", "Pasted picture 2.png"]);
});
