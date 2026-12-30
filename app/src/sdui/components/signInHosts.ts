/**
 * WHERE A SIGN-IN MAY GO besides the site itself, with nothing of React Native in it (SiteView.tsx, siteViewCore.ts).
 *
 *   SIGN_IN_HANDOFFS     the sign-ins of other companies a site may hand off to, compiled in: no screen can add another, and a read never goes to one
 *   goesOnTo(url, o)     an address on no list that a sign-in wants to go on at: the host to ask the person about, or null (refused, as ever)
 *
 * Google's and Apple's came first; Facebook's with the capability SiteViewSocial; the rest, and the asking, with SiteViewSso (registry.ts). The
 * server names a host only to a build that says it knows it (its src/sites/handoffs.ts has the same COMPANY_HANDOFFS: a new one is added here, and
 * out to phones, before it is added there), because a screen that names one this list lacks draws nothing at all.
 */

/** Work, school and other companies' sign-ins. */
export const COMPANY_HANDOFFS: readonly string[] = Object.freeze([
  "login.microsoftonline.com", "login.microsoft.com", "login.live.com", "b2clogin.com", "okta.com", "oktapreview.com", "okta-emea.com", "auth0.com", "onelogin.com", "pingone.com", "pingidentity.com",
  "duosecurity.com", "amazoncognito.com", "jumpcloud.com", "github.com", "gitlab.com", "www.linkedin.com", "login.yahoo.com", "id.atlassian.com", "accounts.zoho.com", "accounts.zoho.in", "login.salesforce.com",
  "www.amazon.com", "www.amazon.in", "www.amazon.co.uk", "www.amazon.de", "auth.uber.com", "www.hotstar.com",
]);

export const SIGN_IN_HANDOFFS: readonly string[] = Object.freeze(["accounts.google.com", "appleid.apple.com", "www.facebook.com", "m.facebook.com", ...COMPANY_HANDOFFS]);

/** An address that says it is a sign-in's, in its host or its path: an advert or a "terms" page on the way is not asked about. */
const SIGN_IN = /(?:^|[./_-])(?:s?sso|saml2?|oauth2?|openid(?:-connect)?|oidc|authorize|auth|login|logon|signin|sign-in|log-in|idp?|adfs|cas|shibboleth|accounts?|identity)(?=$|[./_-])/i;
/** How many addresses one sign-in may be let on at. A sign-in that wants more than this is going in circles. */
export const GOES_ON_MAX = 4;

/**
 * A college or a company often has nobody sign in on the site itself, and its own sign-in may be at an address nobody could have listed. While a
 * sign-in is going on, the page asking to go to one is not refused in silence: the person is shown the address, and says.
 */
export function goesOnTo(url: string, o: { mode: string; signingIn: boolean; let: readonly string[] }): string | null {
  if (o.mode === "read" || !o.signingIn || o.let.length >= GOES_ON_MAX) return null;
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  const h = u.hostname.toLowerCase().replace(/\.$/, "");
  if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
  // A name on the public web, not a number, a machine in the house or a letter from another alphabet dressed as ours.
  if (!/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(h) || /(?:^|\.)xn--/.test(h) || /\.(?:local|localhost|internal|lan|home|arpa)$/.test(h)) return null;
  return SIGN_IN.test(`${h}${u.pathname}`) ? h : null;
}
