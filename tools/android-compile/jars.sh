# The Kotlin compiler and the jars the keyboard compiles against, all from Maven Central. Sourced by check.sh and test.sh.
#
# Jars are cached in $KTC_DIR (default ~/.cache/tailzu-ktc). The compiler is
# about 65 MB; the Android framework (android_jars) about 185 MB more.
jars="${KTC_DIR:-$HOME/.cache/tailzu-ktc}"
K=2.1.20
M=https://repo1.maven.org/maven2
mkdir -p "$jars"
get() { [ -s "$jars/$2" ] || curl -sSfL --retry 4 --retry-delay 3 -o "$jars/$2" "$M/$1"; }
get org/jetbrains/kotlin/kotlin-compiler-embeddable/$K/kotlin-compiler-embeddable-$K.jar kc.jar
get org/jetbrains/kotlin/kotlin-stdlib/$K/kotlin-stdlib-$K.jar stdlib.jar
get org/jetbrains/kotlin/kotlin-script-runtime/$K/kotlin-script-runtime-$K.jar script.jar
get org/jetbrains/kotlin/kotlin-reflect/$K/kotlin-reflect-$K.jar reflect.jar
get org/jetbrains/kotlin/kotlin-daemon-embeddable/$K/kotlin-daemon-embeddable-$K.jar daemon.jar
get org/jetbrains/intellij/deps/trove4j/1.0.20200330/trove4j-1.0.20200330.jar trove.jar
get org/jetbrains/kotlinx/kotlinx-coroutines-core-jvm/1.8.0/kotlinx-coroutines-core-jvm-1.8.0.jar coro.jar
get org/jetbrains/annotations/13.0/annotations-13.0.jar ann.jar
compiler="$jars/kc.jar:$jars/stdlib.jar:$jars/script.jar:$jars/reflect.jar:$jars/daemon.jar:$jars/trove.jar:$jars/coro.jar:$jars/ann.jar"
# What the keyboard itself needs on top: the framework, OkHttp and Okio, as $cp.
android_jars() {
  get org/robolectric/android-all/15-robolectric-12650502/android-all-15-robolectric-12650502.jar android-all.jar
  get com/squareup/okhttp3/okhttp/4.12.0/okhttp-4.12.0.jar okhttp.jar
  get com/squareup/okio/okio-jvm/3.6.0/okio-jvm-3.6.0.jar okio.jar
  cp="$jars/android-all.jar:$jars/okhttp.jar:$jars/okio.jar"
}
# kotlinc <arguments>
kotlinc() { java -Xmx3g -cp "$compiler" org.jetbrains.kotlin.cli.jvm.K2JVMCompiler -no-reflect -jvm-target 17 -nowarn -kotlin-home "$jars" -no-stdlib "$@"; }
