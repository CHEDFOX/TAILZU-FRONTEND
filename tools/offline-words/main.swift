// What the iPhone does with what its own speech recognition says (OfflineWords.swift), run by test.sh.
// The same cases as Android's (OfflineStepsTest.kt), so the two phones write alike.
import Foundation

var failed = 0

func same<T: Equatable>(_ what: String, _ got: T, _ want: T) {
  if got == want { return }
  failed += 1
  print("not ok: \(what)\n    got:  \(got)\n    want: \(want)")
}

// --- the language ---
func lang(_ picked: String, _ layout: String, _ phone: String) -> String {
  OfflineWords.language(picked: picked, layout: layout, phone: phone)
}
same("the one picked", lang("ta", "hi", "en-US"), "ta-IN")
same("picked whole", lang("pt-BR", "", "en-US"), "pt-BR")
same("Hindi keys up", lang("auto", "hi", "en-US"), "hi-IN")
same("English keys: the phone's own", lang("auto", "en", "hi-IN"), "hi-IN")
same("the numbers page is no language", lang("auto", "sym", "en-IN"), "en-IN")
same("nor is this one", lang("", "123", "fr-FR"), "fr-FR")
same("English picked in India", lang("en", "", "hi-IN"), "en-IN")
same("English picked elsewhere", lang("en", "", "fr-FR"), "en-US")
same("with a script in the phone's tag", lang("sr", "", "sr-Latn-RS"), "sr-RS")
same("no country known", lang("sv", "", "en-US"), "sv")

// --- the words ---
func said(_ before: String, _ text: String, _ language: String = "en-IN") -> String {
  OfflineWords.sentence(after: before, text, language: language)
}
same("an empty box", said("", "i am late"), "I am late.")
same("after a sentence", said("See you there.", "call me"), "Call me.")
same("in the middle of one", said("and ", "then we left"), "then we left.")
same("a new line", said("Hi,\n", "thanks for this"), "Thanks for this.")
same("its own stops are kept", said("", "Are you there?"), "Are you there?")
same("Hindi's stop", said("।", "मैं आ रहा हूँ", "hi-IN"), "मैं आ रहा हूँ।")
same("nothing", said("a", "  "), "")
same("several stretches", OfflineWords.written(["we met today", "", "it went well"], after: "", language: "en-IN"),
     "We met today. It went well.")
same("the first joins a draft", OfflineWords.written(["and the bill", "pay it"], after: "Send the photos", language: "en-US"),
     "and the bill. Pay it.")

// --- a recognizer that starts over at a pause, and one that does not ---
func read(_ texts: [String]) -> [String] {
  var r = OfflineWords.Reading()
  for t in texts { r.take(t) }
  return r.stretches
}
same("each stretch on its own", read(["we met today", "it went well"]), ["we met today", "it went well"])
same("the last one said twice", read(["we met today", "we met today"]), ["we met today"])
same("the whole of it every time", read(["we met today", "we met today it went well"]), ["we met today it went well"])
same("silence", read(["", " "]), [])

print(failed == 0 ? "offline words: ok" : "offline words: \(failed) not ok")
exit(failed == 0 ? 0 : 1)
