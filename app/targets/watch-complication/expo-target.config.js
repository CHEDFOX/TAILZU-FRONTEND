/**
 * X0's complication on the watch face, declared for @bacons/apple-targets ("watch-widget": embedded in the watch app, not
 * the iPhone app). Copied into the iPhone app as app/targets/watch-complication (TAILZU-FRONTEND app/scripts/watch-sync.mjs).
 *
 * It reads only what the watch app wrote to the App Group (watch/Face.swift): never the network, never the session.
 *
 * @type {import('@bacons/apple-targets').Config}
 */
module.exports = {
  type: "watch-widget",
  name: "X0Complication",
  displayName: "X0",
  // Must sit under the watch app's id (watch/expo-target.config.js ".watchkitapp"). ".widget", not ".complication":
  // Apple refuses to register com.tulmi.app.watchkitapp.complication to the team ("is not available"), in the
  // developer portal as from EAS, so that name cannot be used.
  bundleIdentifier: ".watchkitapp.widget",
  deploymentTarget: "10.0",
  frameworks: ["SwiftUI", "WidgetKit"],
  entitlements: {
    "com.apple.security.application-groups": ["group.com.tulmi.app"],
  },
};
