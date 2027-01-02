// Applied to the finished screen too (strings written into the builders): store art names no other company.
export const SCREEN_SWAP = [["my Gmail", "my email"], ["under ₹5,000", "nonstop"], ["by UPI", "online"], ["Google Calendar", "Calendar"], ["WhatsApp", "Messages"], ["Gmail", "Mail"], ["Slack", "Team chat"], ["BESCOM", "City Power"], ["Zara", "Lina"], ["Goa", "Seville"], ["free, no sign-in", "no sign-in"], ["tailzu/fix-cart", "fix-cart"], ["Electricity ₹2,140", "Electricity bill"], ["Upgrade to Next 15", "Upgrade the build tools"]];
// `fit` screens are drawn this tall so their bottom controls stay on the shot.
export const FIT = { ios: 815, android: 800 };
export const GLOBAL_SWAP = [
  ["Aanya Sharma", "Maya Collins"], ["Aanya S.", "Maya C."], ["Aanya", "Maya"],
  ["Rohan Mehta", "Kenji Sato"], ["Ishaan Mehta", "Kenji Sato"], ["Rohan", "Leo"], ["Ishaan", "Kenji"],
  ["Kavya Rao", "Sofia Martins"], ["Kavya", "Sofia"], ["Meera Iyer", "Amara Okafor"], ["Meera R.", "Amara O."], ["Meera", "Amara"],
  ["Dr. Mehta", "Dr. Lee"], ["Vikram Joshi", "Daniel Weiss"], ["Dev K", "Noah K"], ["Dev", "Noah"], ["Ishita", "Elena"], ["Kabir", "Omar"], ["Tanmay", "Lucas"],
  ["Nani", "Grandma"],
  ["HSR Layout", "Elm Park"], ["Indiranagar", "Midtown"], ["Koramangala", "Riverside"], ["Jayanagar", "Old Town"], ["Bandra", "the harbour"],
  ["Koregaon Park", "Alfama"], ["FC Road", "Baixa"], ["Shanti Residency", "Casa Alfama"], ["Shanti_Residency", "Casa_Alfama"],
  ["Deccan Courtyard", "Hotel Rio Tejo"], ["Deccan Queen 12123", "Intercity 521"], ["Sakshi and Arjun's wedding", "Ana and Tom's wedding"],
  ["Pune", "Lisbon"], ["Mumbai", "Porto"], ["Goa", "Seville"],
  ["Aadhaar for check-in", "Passport for check-in"], ["Aadhaar", "Passport"], ["16° nights", "11° nights"],
  ["Diwali sale plan", "Spring launch plan"], ["Diwali party", "Launch party"], ["Diwali", "Spring"],
  ["Theobroma", "the bakery"], ["The eggless one", "The chocolate one"],
  ["Chakki atta · 5 kg", "Flour · 2 kg"], ["Toor dal · 1 kg", "Lentils · 1 kg"], ["Tomato, onion, palak", "Tomatoes, onions, spinach"], ["Paneer · 400 g", "Feta · 200 g"],
  ["GST papers due", "Tax papers due"],
];

/** Whole-word replacement of `swap` pairs in one string. */
export function swapText(t, swap) {
  if (!swap?.length || typeof t !== "string") return t;
  for (const [from, to] of swap) {
    const re = new RegExp(`(?<![A-Za-z])${from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![A-Za-z])`, "g");
    t = t.replace(re, to);
  }
  return t;
}
/** The same over every string in a value (object keys untouched). */
export function swapDeep(v, swap) {
  if (!swap?.length) return v;
  if (typeof v === "string") return swapText(v, swap);
  if (Array.isArray(v)) return v.map((x) => swapDeep(x, swap));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swapDeep(x, swap)]));
  return v;
}


export const USER = { id: "00000000-0000-4000-8000-00000000aaaa", name: "Maya Collins", email: "maya@example.com" };

const NOW = Date.UTC(2026, 9, 28, 14, 10), MIN = 60000, HOUR = 60 * MIN;
const A = "/v1/botsapp/bots";
const TRIP = "7a1b2c3d-0000-4000-8000-0000000000aa";
const EXTRAS = `GET ${A}/trip/${TRIP}/extras?tz=330`;

// A meeting written up (a product launch).
const who = { you: { label: "You", name: "Maya Collins" }, s: { label: "Speaker 1", name: "Sofia Martins" }, k: { label: "Speaker 2", name: "Kenji Sato" }, a: { label: "Speaker 3", name: "Amara Okafor" } };
const NOTE = {
  id: "n1", status: "ready", startedAt: new Date(NOW - 8 * HOUR).toISOString(), durationSeconds: 2520, words: 5200, title: "Spring launch plan",
  summary: "The launch moves to 12 March. Sofia finishes the landing page by Friday, Kenji runs a beta with fifty customers first, and every early sign-up gets a welcome call.",
  people: [who.you, who.s, who.k, who.a], organised: true, openTodos: 3,
  decisions: ["The launch moves to 12 March", "A beta with fifty customers comes first", "The landing page goes live on Friday"],
  todos: [
    { id: "t1", text: "Invite fifty beta customers", who: "Speaker 2", when: "this week", done: false },
    { id: "t2", text: "Write the launch email", who: "You", when: "today", done: false },
    { id: "t3", text: "Finish the landing page", who: "Speaker 1", when: "by Friday", done: false },
    { id: "t4", text: "Send the team the final plan", who: "You", done: true, doneAt: new Date(NOW - 7 * HOUR).toISOString() },
  ],
  highlights: [{ speaker: "Speaker 1", text: "If the page is ready by Friday, the beta can start on Monday." }],
  transcript: [{ at: 40, speaker: "Speaker 1", text: "If the page is ready by Friday, the beta can start on Monday." }],
  found: { hash: "sample", at: new Date(NOW - 8 * HOUR).toISOString(), ok: true },
};

const MOVE_DINNER = { params: { task: "a7" }, api: { "GET /v1/tasks": { tasks: [{
  id: "a7", state: "waiting", title: "Running late, move dinner with Mom to 8:00", steps: [{ at: NOW - 2 * MIN, text: "Waiting for you: update the calendar" }],
  approval: { id: "ap7", connector: "calendar", tool: "update_event", risk: "write",
    preview: 'Move an event — title: "Dinner with Mom"; from: "Today, 7:30 pm"; to: "Today, 8:00 pm"; note: "Running a little late. See you at 8!"' },
  createdAt: NOW - 2 * MIN, updatedAt: NOW - 2 * MIN,
}] } } };

const edit = (key, fn) => (a) => ({ [key]: fn(structuredClone(a[key])) });

// Odd jobs anyone can hand a bot they made: each a short thread in Talk, with sample words.
const EIGHT = Date.UTC(2026, 9, 28, 2, 30); // 8 am where the sample day is
const thread = (bot, lines) => ({ "GET /v1/botsapp/talk?limit=40&window=1": { session: "s-talk-1", people: [], commands: [], start: true,
  turns: lines.map(([role, text, minutes, more], i) => ({ id: `t${i}`, role, text, at: EIGHT + minutes * MIN, opens: [], approvals: [], paise: 0, ...(role === "bot" ? { by: bot } : {}), ...more })) } });
// Every bot a person made wears the same grey face (the server's palette, "made").
const [SITTER, SPROUT, COACH, DREAMS] = ["Sitter", "Sprout", "Coach", "Dreams"].map((name) => ({ slug: name.toLowerCase(), name, color: "#6E6E6E" }));
// Few turns each: a thread that overflows would start half hidden under the head.
const ODD = [
  { key: "sourdough", id: "bots.talk", api: thread(SITTER, [
    ["bot", "Morning. Feed Doug: 50 g flour, 50 g water.", 0],
    ["me", "done. he doubled overnight!!", 4],
    ["bot", "Look at him go. Day 12, doubled. Noted.", 5],
    ["me", "is he ready to bake with?", 7],
    ["bot", "Doubled two days running and smells sour-sweet? Then yes. Bake today.", 8],
  ]) },
  { key: "plants", id: "bots.talk", api: thread(SPROUT, [
    ["bot", "The monstera hasn't had water since Monday.", 0],
    ["me", "ugh, later", 2],
    ["bot", "Fine. I'll ask again at 7. The monstera is watching.", 3],
    ["bot", "It's 7. The monstera is still watching.", 660],
    ["me", "ok ok. watered", 668],
  ]) },
  { key: "rehearsal", id: "bots.talk", api: thread(COACH, [
    ["me", "be my landlord. I need the heater fixed", 0],
    ["bot", "Okay. I'm your landlord: “The heater? It worked fine last winter.”", 1],
    ["me", "It broke Sunday, and the lease says repairs are yours.", 2],
    ["bot", "“Fine. Someone will come Friday.” Nicely done: calm, and you named the lease.", 3],
  ]) },
  { key: "dreams", id: "bots.talk", api: thread(DREAMS, [
    ["me", "flew over a library again", 0],
    ["bot", "Saved. Your third flying dream this month.", 1],
    ["me", "what else keeps showing up?", 3],
    ["bot", "These come back the most.", 4, { show: { lists: "drawn", blocks: [{ type: "steps", items: [
      { title: "A library, 5 times", note: "Always at night", state: "now" },
      { title: "Your old school, 3 times", note: "You're late every time", state: "next" },
      { title: "A talking dog, once", note: "He gave directions", state: "next" },
    ] }] } }],
  ]) },
];

export const SPECS = [
  ...ODD,
  { key: "activity", id: "bots.activity", fit: true },
  { key: "ask", id: "bots.ask", fit: true, drop: ["project this week", "weekend in"] },
  { key: "plan", id: "bots.plan", variant: "home", api: (a) => ({ [`GET ${A}/plan/day?tz=330&weeks=5`]: a[`GET ${A}/plan/day?tz=330`] }) },
  { key: "job", id: "bots.code.job", fit: true },
  { key: "note", id: "bots.note", params: { id: "n1" }, api: { "GET /v1/notes/n1": { note: NOTE, finding: false }, "GET /v1/botsapp/calendar/notes/n1": { todos: {} }, "GET /v1/notes/slack": { connected: false } } },
  { key: "travel", id: "bots.travel", fit: true, api: (a) => {
      const k = `GET ${A}/trip`, t = structuredClone(a[k]), x = structuredClone(a[EXTRAS].extras);
      const stays = t.trip.stays.map((s, i) => ({ ...s, host: "", url: "", label: i === 0 ? "Nomaz's pick" : "" }));
      const xs = x.stays.map((s, i) => ({ ...s, host: "", url: "", label: i === 0 ? "Nomaz's pick" : "" }));
      const days = [["2026-11-14", 19, 12], ["2026-11-15", 20, 12], ["2026-11-16", 18, 11]].map(([key, hiC, loC]) => ({ key, hiC, loC, sky: "clear", rainMm: 0 }));
      return {
        [k]: { ...t, trip: { ...t.trip, stays }, bookings: [{ label: "Evening train to Lisbon · 2 window seats", url: "https://x0bot.com", at: NOW - 2 * HOUR, said: "Trains from Porto to Lisbon on 14 Nov" }] },
        [EXTRAS]: { extras: { ...x, stays: xs, credits: [], weather: { ...x.weather, days, line: "Mild days, cool nights", sub: "Sat 19° · Sun 20° · Mon 18° · lows 11°" } } },
      };
    } },
  { key: "spaces", id: "bots.spaces", fit: true, variant: "home", params: { id: "s1" }, api: (a) => {
      const clean = (v) => JSON.parse(JSON.stringify(v).replace(/Bring the dahi/g, "Bring dessert").replace(/The eggless one/g, "The chocolate one"));
      const out = {};
      for (const [k, v] of Object.entries(a)) if (k.includes("/bots/spaces")) {
        const d = clean(v);
        if (d && d.payments) d.payments = [];
        if (d && d.space && d.space.activity) d.space = { ...d.space, waiting: 0, activity: d.space.activity.filter((x) => x.kind !== "pay") };
        out[k] = d;
      }
      return out;
    } },
  { key: "make", id: "bots.make", fit: true, state: { sentence: "A bot that plans my workouts around my week, and reminds me the night before." } },
  { key: "approve", id: "bots.approve", variant: "change", viewport: { h: 600 }, params: MOVE_DINNER.params, api: MOVE_DINNER.api },
  { key: "chat", id: "bots.thread", params: { id: "th-home" }, scroll: 9999, viewport: { ios: { h: 532, bottom: 0 }, android: { h: 550, bottom: 0 } }, state: { say: "Running late, start without me." },
    api: (a) => { const k = `GET ${A}/threads/th-home`; const t = structuredClone(a[k]);
      t.messages = t.messages.map((m) => m.id === "msg2" ? { ...m, text: "Picked up the cake for tonight.", files: [] } : m.id === "msg3" ? { ...m, text: "Perfect, thank you!" } : m);
      return { [k]: t }; } },
];

// The window's screens; `from` takes a phone spec's sample data.
export const DESK_SPECS = [
  ...ODD.map(({ key, id }) => ({ key, id, from: key })),
  { key: "make", id: "bots.make", from: "make" },
  { key: "keylessbord", id: "bots.keybot" },
  { key: "ask", id: "bots.ask" },
  { key: "xode", id: "bots.code.job" },
  { key: "notes", id: "bots.note", from: "note" },
  { key: "activity", id: "bots.activity" },
];
