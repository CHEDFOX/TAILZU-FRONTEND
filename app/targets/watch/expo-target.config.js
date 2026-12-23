/**
 * X0 on the Apple Watch: the watch app, declared for @bacons/apple-targets.
 *
 * This folder is copied into the iPhone app as app/targets/watch (TAILZU-FRONTEND app/scripts/watch-sync.mjs) and built with
 * it: a watch app has to ride inside its iPhone app to be its companion (WKCompanionAppBundleIdentifier, which the plugin sets
 * to the iPhone app's own id) and so to hear from it over WatchConnectivity.
 *
 * The App Group is the watch's own container under the iPhone app's group name: the watch app writes what the complication
 * shows (Face.swift), the complication reads it. Nothing in it is shared with the phone; the phone and the watch speak only
 * over WatchConnectivity.
 *
 * @type {import('@bacons/apple-targets').Config}
 */
module.exports = {
  type: "watch",
  name: "X0Watch",
  displayName: "X0",
  bundleIdentifier: ".watchkitapp",
  // TabView's vertical pages, containerBackground and the Smart Stack are watchOS 10.
  deploymentTarget: "10.0",
  // The iPhone app's own icon (app/assets/icon.png, from app/targets/watch): the App Store refuses a watch app without one.
  icon: "../../assets/icon.png",
  frameworks: ["SwiftUI", "WatchConnectivity", "WidgetKit", "AVFoundation", "AppIntents"],
  entitlements: {
    "com.apple.security.application-groups": ["group.com.tulmi.app"],
  },
};
