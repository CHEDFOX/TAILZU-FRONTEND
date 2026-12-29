#!/usr/bin/env bash
# Run the tests of the iPhone's plain rules for dictation with no internet. Any Swift compiler, on Linux or a Mac.
#
#   tools/offline-words/test.sh            # SWIFTC=/path/to/swiftc to pick one
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT
"${SWIFTC:-swiftc}" -o "$out/test" "$here/../../app/modules/tulmi-bridge/ios/OfflineWords.swift" "$here/main.swift"
"$out/test"
