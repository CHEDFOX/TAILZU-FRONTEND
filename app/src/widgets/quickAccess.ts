/**
 * QUICK ACCESS FROM OUTSIDE THE APP, IN ONE PLACE FOR THE SHELL (SduiApp): the two widgets (now.ts), a notification's buttons
 * (notifications/categories.ts, actions.ts, backgroundTask.ts) and the app icon's long-press list (quickActions/quickActions.ts).
 *
 *   publishQuickAccess()   on every bootstrap: the server's long-press list and notification categories, registered when they
 *                          changed; Android's background task for a press with the app closed
 *   refreshQuickAccess()   on launch, coming to the front, a push, an answer: the widgets' rows (and their token), the X0
 *                          widget's glance (glance.ts: its faces, and the Bots at work Live Activity on iOS), any answer
 *                          from a notification still owed, and the Apple Watch's sign-in (../watch/watchLink.ts)
 *   signingOut()           before the session goes: the widgets' token and the watch's key revoked on the server
 *   forgetQuickAccess()    once it has gone: nothing of the account left in a widget, a Live Activity, the Keychain, the
 *                          owed answers or the watch
 */
import { registerNotificationTask } from "../notifications/backgroundTask";
import { registerNotificationCategories } from "../notifications/categories";
import { flushOwedActions, forgetOwedActions } from "../notifications/actions";
import { applyQuickActions } from "../quickActions/quickActions";
import { forgetPushToStart } from "../notifications/pushToStart";
import { forgetGlance, refreshGlance } from "./glance";
import { forgetWidgets, refreshWidgetsNow, revokeWidgetToken } from "./now";
import { forgetWatch, forgetWatchKey, refreshWatch } from "../watch/watchLink";

export function publishQuickAccess(): void {
  applyQuickActions();
  void registerNotificationCategories();
  void registerNotificationTask();
}

export function refreshQuickAccess(o: { force?: boolean } = {}): void {
  void refreshWidgetsNow(o);
  void refreshGlance(o);
  void flushOwedActions();
  void refreshWatch();
}

export async function signingOut(): Promise<void> {
  // Both server calls run side by side, while the session still exists. The start token's gets at most 3 s, so sign-out never waits on it.
  const limit = new Promise<void>((r) => { setTimeout(r, 3000); });
  await Promise.all([Promise.race([forgetPushToStart().catch(() => {}), limit]), revokeWidgetToken(), forgetWatchKey()]);
}

export function forgetQuickAccess(): void {
  forgetWidgets();
  forgetGlance();
  forgetOwedActions();
  forgetWatch();
}
