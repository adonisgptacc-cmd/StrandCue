/**
 * The security-header set the Worker applies to the responses it builds.
 *
 * `website/public/_headers` is applied by the assets server, so a response
 * the Worker creates itself never passes through it. This module is the
 * single source for those responses, and a test asserts the policy below is
 * byte-identical to the one in `_headers`, so the two cannot drift apart.
 */
export const CONTENT_SECURITY_POLICY =
  "default-src 'self'; script-src 'none'; style-src 'self'; img-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";

export const SECURITY_HEADERS: Readonly<Record<string, string>> = Object.freeze({
  'content-security-policy': CONTENT_SECURITY_POLICY,
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'same-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'x-frame-options': 'DENY',
  'strict-transport-security': 'max-age=86400',
});

export function securityHeaders(extra?: Readonly<Record<string, string>>): Headers {
  const headers = new Headers(SECURITY_HEADERS);
  for (const [name, value] of Object.entries(extra ?? {})) {
    headers.set(name, value);
  }
  return headers;
}
