/**
 * The addresses the site is allowed to link to. `support@` is the general
 * product and operator contact; `privacy@` takes data-subject requests;
 * `security@` takes security concerns. No other address may be published.
 */
export const ALLOWED_MAILTO_LOCAL_PARTS: readonly string[] = ['support', 'privacy', 'security'];

const ALLOWED_MAILTO = new RegExp(`^mailto:(?:${ALLOWED_MAILTO_LOCAL_PARTS.join('|')})@strandcue\\.co\\.za(?:\\?|$)`);

/**
 * Whether a URL found in the site's markup is one the site may link to:
 * a site-relative path, a fragment, an allowed mailto address, or an
 * absolute URL on the canonical origin.
 */
export function isAllowedSiteUrl(url: string): boolean {
  return /^(?:\/(?!\/)|#|https:\/\/strandcue\.co\.za(?:\/|$))/.test(url) || ALLOWED_MAILTO.test(url);
}
