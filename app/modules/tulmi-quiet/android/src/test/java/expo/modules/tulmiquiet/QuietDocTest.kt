package expo.modules.tulmiquiet

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class QuietDocTest {
  private val full = QuietDoc(
    started = true,
    favs = listOf(Fav("com.a/com.a.Main", "Alpha"), Fav("f:x1", "Money"), Fav("s:com.b/site-1#10", "News")),
    left = Fav("com.dial/com.dial.Main", "Phone"),
    right = null,
    names = mapOf("com.a/com.a.Main" to "Ma's app"),
    hidden = setOf("com.h/com.h.Main"),
    folders = listOf(Folder("x1", "Money", listOf("com.a/com.a.Main"))),
    rules = mapOf("com.a" to Rule(true, 45, 1000, 2000, 1500)),
    hours = listOf(Hours("h1", "Evenings", 1320, 420, 127, listOf("com.a"), true)),
    look = Look("light", "serif", 3, false, false, false),
    waits = Waits(15, 5, 60, true, false),
    notices = Notices(true, setOf("com.sms"), listOf(540, 1080)),
    grey = "asked",
  )

  @Test fun `the same after being written and read`() {
    assertEquals(full, QuietDoc.parse(full.toJson().toString()))
    assertEquals(QuietDoc(), QuietDoc.parse(QuietDoc().toJson().toString()))
  }

  @Test fun `nothing, or something else, is a fresh start`() {
    for (bad in listOf(null, "", "[]", "not json")) assertEquals(QuietDoc(), QuietDoc.parse(bad))
  }

  @Test fun `one damaged part is its default and the rest stands`() {
    val o = full.toJson().put("look", "broken").put("hours", 7).put("grey", "purple")
    val d = QuietDoc.parse(o.toString())
    assertEquals(Look(), d.look)
    assertTrue(d.hours.isEmpty())
    assertEquals("off", d.grey)
    assertEquals(full.rules, d.rules)
    assertEquals(full.favs, d.favs)
  }

  @Test fun `numbers out of range are brought back in`() {
    val d = QuietDoc.parse("""{"look":{"size":9},"waits":{"open":-4,"loosen":99999},"rules":{"com.a":{"limit":99999}},"notices":{"slots":[540,540,-3,5000]}}""")
    assertEquals(3, d.look.size)
    assertEquals(0, d.waits.open)
    assertEquals(600, d.waits.loosen)
    assertEquals(QuietDoc.DAY_MIN, d.rule("com.a").limitMin)
    assertEquals(listOf(540), d.notices.slots)
  }

  @Test fun `a rule that holds nothing is dropped`() {
    val on = QuietDoc().withRule("com.a", 0) { it.copy(ask = true) }
    assertEquals(1, on.rules.size)
    assertTrue(on.withRule("com.a", 0) { it.copy(ask = false) }.rules.isEmpty())
  }
}
