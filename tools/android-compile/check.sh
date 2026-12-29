#!/usr/bin/env bash
# Type-check the Android keyboard's Kotlin in seconds, without an Android SDK,
# Gradle or an Expo prebuild — the same question CI's keyboard-android-compile
# answers in ~8 minutes. Compiles every .kt in the keyboard module against the
# Android 15 framework (Robolectric's android-all jar), OkHttp and Okio, all
# from Maven Central.
#
#   tools/android-compile/check.sh            # module dir by default
#   KTC_DIR=/path/to/jars tools/android-compile/check.sh other/dir
#
# android-all carries android.annotation.Nullable on the framework; the SDK
# stub jar that Gradle compiles against does not, so they are ignored here to
# match (findViewById is a platform type there, not a nullable one).
#
# The jars are jars.sh's. CI stays the gate: this is the fast loop.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
src="${1:-$repo/app/modules/tulmi-keyboard/android}"
. "$here/jars.sh"
android_jars
out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT
kotlinc -Xnullability-annotations=@android.annotation:ignore \
  -classpath "$cp:$jars/stdlib.jar" -d "$out" "$src"/*.kt "$here/Stubs.kt"
echo "android keyboard: compiles"
