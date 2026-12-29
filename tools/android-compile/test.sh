#!/usr/bin/env bash
# Run the tests of the Android keyboard's plain Kotlin (what needs nothing of Android's), in seconds, with no Android SDK.
#
#   tools/android-compile/test.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
src="$here/../../app/modules/tulmi-keyboard/android"
. "$here/jars.sh"
out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT
kotlinc -classpath "$jars/stdlib.jar" -d "$out" "$src/OfflineSteps.kt" "$here/OfflineStepsTest.kt"
java -cp "$out:$jars/stdlib.jar" OfflineStepsTestKt
