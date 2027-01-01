package expo.modules.tulmiquiet

import org.json.JSONArray
import org.json.JSONObject

/**
 * WHAT THE PERSON CHOSE, AND NOTHING ELSE. One document, kept on this phone only (QuietStore.kt). Plain Kotlin, so reading and
 * writing it is tested on the JVM (QuietDocTest.kt).
 *
 * An app on the home screen or in the list is named by its entry id: "package/activity", with "#serial" for a work profile's copy.
 * A shortcut another app pinned is "s:package/id" with the same "#serial", and a folder is "f:id". Rules are by package, because a
 * limit on an app is a limit on the app, wherever it was opened from.
 */
data class Fav(val id: String, val label: String)

/** What holds one app back. `blockedAt` is when a block began, so a slip can be undone in its first minute. */
data class Rule(
  val ask: Boolean = false,
  val limitMin: Int = 0,
  val blockedAt: Long = 0,
  val blockedUntil: Long = 0,
  /** When it would have opened before the last change, so taking that change back leaves the block it had. */
  val blockedWas: Long = 0,
) {
  fun isEmpty(now: Long): Boolean = !ask && limitMin == 0 && blockedUntil <= now
}

/** Hours some apps stay shut. Minutes of the day; an end at or before the start is the next morning. Bit 0 of `days` is Monday. */
data class Hours(
  val id: String,
  val name: String,
  val start: Int,
  val end: Int,
  val days: Int,
  val apps: List<String>,
  val on: Boolean,
)

data class Folder(val id: String, val name: String, val apps: List<String>)

data class Look(
  /** "system", "dark" or "light". */
  val theme: String = "system",
  /** One of QuietDoc.FONTS. */
  val font: String = "geist",
  /** 0 to 3: small, medium, large, largest. */
  val size: Int = 1,
  val battery: Boolean = true,
  val today: Boolean = true,
  /** The keyboard is up as the app list opens. */
  val keyboard: Boolean = true,
)

data class Waits(
  /** Seconds before an app that asks can be opened, and before more time can be taken. */
  val open: Int = 10,
  val more: Int = 10,
  /** Seconds before a rule can be loosened. */
  val loosen: Int = 30,
  /** Straight home when the time is up, with no question. */
  val leave: Boolean = false,
  /** One opening a day of a shut app, for a real need. */
  val pass: Boolean = true,
)

data class Notices(
  val on: Boolean = false,
  /** Packages whose notifications come straight through. */
  val through: Set<String> = emptySet(),
  /** Minutes of the day when one summary is shown. None: they wait to be looked at. */
  val slots: List<Int> = emptyList(),
)

data class QuietDoc(
  val started: Boolean = false,
  val favs: List<Fav> = emptyList(),
  val left: Fav? = null,
  val right: Fav? = null,
  val names: Map<String, String> = emptyMap(),
  val hidden: Set<String> = emptySet(),
  val folders: List<Folder> = emptyList(),
  val rules: Map<String, Rule> = emptyMap(),
  val hours: List<Hours> = emptyList(),
  val look: Look = Look(),
  val waits: Waits = Waits(),
  val notices: Notices = Notices(),
  /** "off", "always", or "asked": grey only while an app that asks is open. */
  val grey: String = "off",
) {
  fun rule(pkg: String): Rule = rules[pkg] ?: Rule()

  /** The rule changed for one app; one that holds nothing back any more is dropped. */
  fun withRule(pkg: String, now: Long, change: (Rule) -> Rule): QuietDoc {
    val next = change(rule(pkg))
    return copy(rules = if (next.isEmpty(now)) rules - pkg else rules + (pkg to next))
  }

  /** Whether any app is held back at all: with none, nothing has to be watched. */
  fun holdsAny(now: Long): Boolean =
    rules.values.any { !it.isEmpty(now) } || hours.any { it.on && it.apps.isNotEmpty() && it.days != 0 }

  fun toJson(): JSONObject = JSONObject()
    .put("v", 1)
    .put("started", started)
    .put("favs", JSONArray(favs.map(::favJson)))
    .put("left", left?.let(::favJson) ?: JSONObject.NULL)
    .put("right", right?.let(::favJson) ?: JSONObject.NULL)
    .put("names", JSONObject(names as Map<*, *>))
    .put("hidden", JSONArray(hidden.toList()))
    .put("folders", JSONArray(folders.map { JSONObject().put("id", it.id).put("name", it.name).put("apps", JSONArray(it.apps)) }))
    .put("rules", JSONObject().also { o ->
      rules.forEach { (pkg, r) ->
        o.put(pkg, JSONObject().put("ask", r.ask).put("limit", r.limitMin).put("at", r.blockedAt).put("until", r.blockedUntil).put("was", r.blockedWas))
      }
    })
    .put("hours", JSONArray(hours.map {
      JSONObject().put("id", it.id).put("name", it.name).put("start", it.start).put("end", it.end).put("days", it.days)
        .put("apps", JSONArray(it.apps)).put("on", it.on)
    }))
    .put("look", JSONObject().put("theme", look.theme).put("font", look.font).put("size", look.size)
      .put("battery", look.battery).put("today", look.today).put("keyboard", look.keyboard))
    .put("waits", JSONObject().put("open", waits.open).put("more", waits.more).put("loosen", waits.loosen)
      .put("leave", waits.leave).put("pass", waits.pass))
    .put("notices", JSONObject().put("on", notices.on).put("through", JSONArray(notices.through.toList())).put("slots", JSONArray(notices.slots)))
    .put("grey", grey)

  companion object {
    val THEMES = listOf("system", "dark", "light")
    val FONTS = listOf("geist", "bricolage", "doto", "system", "serif", "mono")
    val GREYS = listOf("off", "asked", "always")
    const val MAX_FAVS = 10
    const val DAY_MIN = 24 * 60

    /** The document in `text`, each part read on its own: one that is damaged is its default, and the rest still stands. */
    fun parse(text: String?): QuietDoc {
      val o = try { JSONObject(text ?: return QuietDoc()) } catch (_: Exception) { return QuietDoc() }
      val look = o.optJSONObject("look") ?: JSONObject()
      val waits = o.optJSONObject("waits") ?: JSONObject()
      val notices = o.optJSONObject("notices") ?: JSONObject()
      val d = QuietDoc()
      return QuietDoc(
        started = o.optBoolean("started", false),
        favs = objects(o.optJSONArray("favs")).mapNotNull(::fav).distinctBy { it.id }.take(MAX_FAVS),
        left = o.optJSONObject("left")?.let(::fav),
        right = o.optJSONObject("right")?.let(::fav),
        names = strings(o.optJSONObject("names")),
        hidden = list(o.optJSONArray("hidden")).toSet(),
        folders = objects(o.optJSONArray("folders")).mapNotNull { f ->
          val id = f.optString("id")
          if (id.isEmpty()) null else Folder(id, f.optString("name").ifBlank { "Folder" }, list(f.optJSONArray("apps")).distinct())
        },
        rules = (o.optJSONObject("rules") ?: JSONObject()).let { r ->
          r.keys().asSequence().mapNotNull { pkg ->
            r.optJSONObject(pkg)?.let {
              pkg to Rule(it.optBoolean("ask"), it.optInt("limit").coerceIn(0, DAY_MIN), it.optLong("at"), it.optLong("until"), it.optLong("was"))
            }
          }.toMap()
        },
        hours = objects(o.optJSONArray("hours")).mapNotNull { h ->
          val id = h.optString("id")
          if (id.isEmpty()) null else Hours(
            id, h.optString("name"), h.optInt("start").coerceIn(0, DAY_MIN - 1), h.optInt("end").coerceIn(0, DAY_MIN - 1),
            h.optInt("days") and 127, list(h.optJSONArray("apps")).distinct(), h.optBoolean("on"),
          )
        },
        look = Look(
          one(look.optString("theme"), THEMES, d.look.theme), one(look.optString("font"), FONTS, d.look.font),
          look.optInt("size", d.look.size).coerceIn(0, 3), look.optBoolean("battery", d.look.battery),
          look.optBoolean("today", d.look.today), look.optBoolean("keyboard", d.look.keyboard),
        ),
        waits = Waits(
          waits.optInt("open", d.waits.open).coerceIn(0, 60), waits.optInt("more", d.waits.more).coerceIn(0, 60),
          waits.optInt("loosen", d.waits.loosen).coerceIn(0, 600), waits.optBoolean("leave", d.waits.leave),
          waits.optBoolean("pass", d.waits.pass),
        ),
        notices = Notices(
          notices.optBoolean("on"), list(notices.optJSONArray("through")).toSet(),
          ints(notices.optJSONArray("slots")).filter { it in 0 until DAY_MIN }.distinct().sorted().take(6),
        ),
        grey = one(o.optString("grey"), GREYS, d.grey),
      )
    }

    private fun favJson(f: Fav) = JSONObject().put("id", f.id).put("label", f.label)
    private fun fav(o: JSONObject): Fav? = o.optString("id").ifEmpty { null }?.let { Fav(it, o.optString("label")) }
    private fun one(v: String, of: List<String>, otherwise: String) = if (v in of) v else otherwise
    private fun objects(a: JSONArray?): List<JSONObject> = (0 until (a?.length() ?: 0)).mapNotNull { a?.optJSONObject(it) }
    private fun list(a: JSONArray?): List<String> = (0 until (a?.length() ?: 0)).mapNotNull { a?.optString(it)?.ifEmpty { null } }
    private fun ints(a: JSONArray?): List<Int> = (0 until (a?.length() ?: 0)).map { a?.optInt(it, -1) ?: -1 }
    private fun strings(o: JSONObject?): Map<String, String> =
      o?.keys()?.asSequence()?.map { it to o.optString(it) }?.filter { it.second.isNotBlank() }?.toMap() ?: emptyMap()
  }
}
