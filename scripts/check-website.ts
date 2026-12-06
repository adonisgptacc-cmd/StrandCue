import { randomUUID } from 'node:crypto';
import { request as httpRequest, type IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';

const canonicalOrigin = 'https://strandcue.co.za';
const routes = ['/', '/privacy', '/delete-account', '/support', '/terms'] as const;
/**
 * The path the waitlist form submits to, and the label the gate prints for
 * the browser-navigation check that guards it.
 */
const waitlistNavigationPath = '/waitlist';
const waitlistNavigationLabel = '/waitlist (browser navigation)';
/**
 * The labels the gate prints for the two null-origin checks. The first proves
 * the Worker admits a browser that cannot serialise its origin when the
 * browser itself proves a same-origin navigation; the second proves that the
 * same request from another site is refused.
 */
const waitlistNullOriginLabel = '/waitlist (null origin navigation)';
const waitlistCrossSiteLabel = '/waitlist (null origin cross-site)';
/**
 * The label the gate prints for the check that proves the Worker still admits
 * a signup from the site's own origin — the request a real visitor makes.
 */
const waitlistProductionOriginLabel = '/waitlist (production origin navigation)';
/**
 * The confirmation page every successful signup lands on, and the label the
 * gate prints for the navigation check that guards it.
 */
const waitlistThanksPath = '/waitlist/thanks';
const waitlistThanksLabel = '/waitlist/thanks (browser navigation)';
/**
 * The body the live null-origin check posts. The honeypot field is filled,
 * so the Worker answers it with the ordinary success redirect and stores
 * nothing: a live check that posts it never writes a row to the waitlist
 * database. The body is never echoed into the output.
 *
 * It is exported so a test can post this exact body through the Worker and
 * prove that it stores nothing. The checker and the Worker can therefore not
 * drift apart on the honeypot field name: if the field were renamed in one
 * place and not the other, that test would fail instead of every live run
 * quietly writing a row to the live database.
 */
export const WAITLIST_HONEYPOT_BODY =
  'email=honeypot-check%40example.invalid&source=other&consent_email=yes&company=strandcue-check';
const requiredDirectives = [
  "default-src 'self'", "script-src 'none'", "style-src 'self'", "img-src 'self'",
  "connect-src 'none'", "object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'self'",
] as const;
const requiredHeaders = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'same-origin',
  'x-frame-options': 'deny',
} as const;

export interface WebsiteCheckResult {
  readonly route: string;
  readonly status: number | null;
  readonly ok: boolean;
  readonly errors: readonly string[];
}

function isLocal(url: URL): boolean {
  return ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
}

function validateOrigin(origin: string): URL {
  const message = 'Use an HTTPS origin (HTTP is allowed only for localhost), without credentials, path, query, or fragment.';
  let url: URL;
  try { url = new URL(origin); } catch { throw new Error(message); }
  if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && isLocal(url)))
    || url.username || url.password || url.pathname !== '/' || url.search || url.hash
    || !/^https?:\/\/[^/?#\\\s]+\/?$/i.test(origin)) {
    throw new Error(message);
  }
  return url;
}

function hasMetadata(html: string, route: string): boolean {
  const canonical = `${canonicalOrigin}${route}`;
  return html.includes(`<link rel="canonical" href="${canonical}"`)
    && html.includes(`<meta property="og:url" content="${canonical}"`)
    && /<title>[^<]*StrandCue[^<]*<\/title>/.test(html)
    && /<meta name="description" content="[^"]+"/.test(html);
}

function headerErrors(headers: Headers, origin: URL, publicPage: boolean): readonly string[] {
  const directives = (headers.get('content-security-policy') ?? '').toLowerCase().split(';').map(value => value.trim());
  const errors = requiredDirectives.filter(directive => !directives.includes(directive))
    .map(directive => `Missing restrictive content-security-policy directive: ${directive}.`);
  const basicErrors = Object.entries(requiredHeaders)
    .filter(([name, value]) => headers.get(name)?.toLowerCase().trim() !== value)
    .map(([name]) => `Missing or invalid ${name}.`);
  const permissions = (headers.get('permissions-policy') ?? '').toLowerCase().split(',').map(value => value.trim());
  const permissionErrors = ['camera=()', 'microphone=()', 'geolocation=()', 'payment=()']
    .filter(value => !permissions.includes(value)).map(value => `Missing permissions-policy restriction: ${value}.`);
  const noindex = /\bnoindex\b/i.test(headers.get('x-robots-tag') ?? '');
  const indexingErrors = origin.hostname.endsWith('.workers.dev') && !noindex
    ? ['Worker previews must set X-Robots-Tag: noindex.']
    : origin.origin === canonicalOrigin && publicPage && noindex
      ? ['Canonical public pages must allow indexing.'] : [];
  return [...errors, ...basicErrors, ...permissionErrors, ...indexingErrors];
}

function result(route: string, status: number | null, errors: readonly string[]): WebsiteCheckResult {
  return Object.freeze({ route, status, ok: errors.length === 0, errors: Object.freeze([...errors]) });
}

async function checkRoute(origin: URL, route: string, publicPage: boolean): Promise<WebsiteCheckResult> {
  try {
    const response = await fetch(new URL(route, origin), {
      redirect: 'error', signal: AbortSignal.timeout(10_000),
    });
    if (response.redirected || (response.url && new URL(response.url).origin !== origin.origin)) {
      return result(route, response.status, ['Unexpected response origin or redirect.']);
    }
    const html = await response.text();
    const expectedStatus = publicPage ? 200 : 404;
    const errors = [
      ...(response.status !== expectedStatus ? [`Expected HTTP ${expectedStatus}; received ${response.status}.`] : []),
      ...(!/^text\/html(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '') ? ['Expected an HTML content type.'] : []),
      ...(publicPage && !hasMetadata(html, route) ? ['Missing canonical metadata.'] : []),
      ...(!publicPage && (!html.includes('Page not found') || !html.includes('strandcue')
        || !html.includes('href="/support"') || !html.includes('content="noindex"')) ? ['Missing branded not-found response.'] : []),
      ...(!isLocal(origin) ? headerErrors(response.headers, origin, publicPage) : []),
    ];
    return result(route, response.status, errors);
  } catch {
    // Fetch errors may contain redirect destinations or query strings. Never echo them.
    return result(route, null, ['Request failed (network, redirect, or timeout).']);
  }
}

export async function checkWebsite(origin: string): Promise<readonly WebsiteCheckResult[]> {
  const url = validateOrigin(origin);
  const checks = [...routes, `/__strandcue-check-${randomUUID()}`];
  return Object.freeze(await Promise.all(checks.map((route, index) => checkRoute(url, route, index < routes.length))));
}

interface RawResponse {
  readonly status: number;
  readonly hasLocation: boolean;
  readonly robotsTag: string | undefined;
}

interface RawRequestOptions {
  readonly method: string;
  readonly headers: Record<string, string>;
  readonly body?: string;
}

/**
 * A single request that carries exactly the headers given and never follows a
 * redirect. The body is drained and only the status and the presence of a
 * Location header are kept, so neither a submitted body nor a redirect
 * destination is ever echoed.
 *
 * The raw Node request API is used rather than `fetch` because `fetch` cannot
 * express a browser navigation: `Sec-` is a forbidden header name in the
 * fetch specification, and undici replaces `Sec-Fetch-Mode` with its own
 * value, so the header never reaches the origin. The raw request also never
 * follows a redirect, so the Worker's own 303 is observed as it was sent.
 */
function requestRaw(url: URL, options: RawRequestOptions): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    const onResponse = (response: IncomingMessage) => {
      const status = response.statusCode ?? 0;
      const hasLocation = response.headers.location !== undefined;
      const robotsTag = response.headers['x-robots-tag'];
      response.resume();
      response.on('end', () => {
        resolve({
          status,
          hasLocation,
          robotsTag: typeof robotsTag === 'string' ? robotsTag : undefined,
        });
      });
      response.on('error', reject);
    };
    const headers = options.body === undefined
      ? options.headers
      : { ...options.headers, 'Content-Length': Buffer.byteLength(options.body) };
    const requestOptions = { method: options.method, headers, timeout: 10_000 };
    const request = url.protocol === 'https:'
      ? httpsRequest(url, requestOptions, onResponse)
      : httpRequest(url, requestOptions, onResponse);
    request.on('timeout', () => { request.destroy(new Error('timeout')); });
    request.on('error', reject);
    request.end(options.body);
  });
}

/**
 * A browser form submission is a navigation request, not a fetch. Cloudflare's
 * asset router answers navigation requests itself unless the path is sent to
 * the Worker first, so with the asset router in front of the Worker a real
 * visitor got a bare 404 for the form page and a bare 405 for the submission.
 * This check sends the navigation header and requires the Worker's own 303
 * redirect, so a regression that hides the form behind the asset router fails
 * the gate instead of passing a curl-only proof.
 *
 * A GET is used deliberately: it proves the browser route reaches the Worker
 * without writing anything to the waitlist database.
 *
 * The request is made with the raw Node request API rather than `fetch`,
 * because `fetch` cannot express a browser navigation: `Sec-` is a forbidden
 * header name in the fetch specification, and undici replaces
 * `Sec-Fetch-Mode` with its own value, so the header never reaches the
 * origin. The raw request also never follows a redirect, so the Worker's own
 * 303 is observed as it was sent.
 */
export async function checkWaitlistNavigation(origin: string): Promise<WebsiteCheckResult> {
  const url = validateOrigin(origin);
  let response: RawResponse;
  try {
    response = await requestRaw(new URL(waitlistNavigationPath, url), {
      method: 'GET',
      headers: { 'Sec-Fetch-Mode': 'navigate' },
    });
  } catch {
    // Request errors may contain redirect destinations or query strings. Never echo them.
    return result(waitlistNavigationLabel, null, ['Request failed (network, redirect, or timeout).']);
  }
  // 404 and 405 are the two answers the asset router gives, so they get a
  // diagnosis of their own rather than only the expectation.
  const assetRouterAnswer = response.status === 404 || response.status === 405;
  const errors = [
    ...(response.status === 404
      ? ['The asset router answered a browser navigation for /waitlist (HTTP 404). The waitlist form is unreachable in a browser.']
      : []),
    ...(response.status === 405
      ? ['The asset router answered a browser navigation for /waitlist (HTTP 405). The waitlist form is unreachable in a browser.']
      : []),
    ...(!assetRouterAnswer && response.status !== 303
      ? [`Expected HTTP 303 from the Worker for a browser navigation to /waitlist; received ${response.status}.`]
      : []),
    ...(response.status === 303 && !response.hasLocation
      ? ['The 303 response for a browser navigation to /waitlist carried no Location header.']
      : []),
  ];
  return result(waitlistNavigationLabel, response.status, errors);
}

/**
 * One live POST, answered against the expectation. A `303` must also carry a
 * `Location` header, exactly as the browser-navigation check requires of its
 * own `303`; the destination itself is never echoed.
 */
async function waitlistPostResult(
  url: URL,
  headers: Record<string, string>,
  label: string,
  expectedStatus: number,
  expectation: string,
): Promise<WebsiteCheckResult> {
  try {
    const response = await requestRaw(url, {
      method: 'POST',
      headers,
      body: WAITLIST_HONEYPOT_BODY,
    });
    const errors = [
      ...(response.status !== expectedStatus
        ? [`${expectation}; received ${response.status}.`]
        : []),
      ...(response.status === 303 && !response.hasLocation
        ? ['The 303 response for a waitlist POST carried no Location header.']
        : []),
    ];
    return result(label, response.status, errors);
  } catch {
    // Request errors may contain redirect destinations or query strings. Never echo them.
    return result(label, null, ['Request failed (network, redirect, or timeout).']);
  }
}

/**
 * The live guard for the null-origin rule.
 *
 * A browser that cannot serialise the origin — the case the site used to
 * create for every real visitor, because it sent `Referrer-Policy:
 * no-referrer` — posts the literal string `Origin: null`. The Worker admits
 * that only when the browser's own fetch metadata proves the request was a
 * same-origin navigation, and refuses it otherwise. These two checks prove
 * both halves against the deployed Worker.
 *
 * The body fills the honeypot field, so the Worker answers with the ordinary
 * success redirect and stores nothing: the check never writes a row to the
 * live database. The body and the submitted values are never echoed.
 */
export async function checkWaitlistNullOrigin(origin: string): Promise<readonly WebsiteCheckResult[]> {
  const url = validateOrigin(origin);
  const target = new URL(waitlistNavigationPath, url);
  const headers = {
    Origin: 'null',
    'Sec-Fetch-Site': 'same-origin',
    'Sec-Fetch-Mode': 'navigate',
    'Content-Type': 'application/x-www-form-urlencoded',
  };
  const admitted = await waitlistPostResult(
    target,
    headers,
    waitlistNullOriginLabel,
    303,
    'Expected HTTP 303 from the Worker for a waitlist POST whose origin is null and whose fetch metadata proves a same-origin navigation',
  );
  const refused = await waitlistPostResult(
    target,
    { ...headers, 'Sec-Fetch-Site': 'cross-site' },
    waitlistCrossSiteLabel,
    403,
    'Expected HTTP 403 from the Worker for a waitlist POST whose origin is null and whose fetch metadata proves a cross-site request',
  );
  return Object.freeze([admitted, refused]);
}

/**
 * The live guard for the ordinary browser path.
 *
 * Under the deployed `Referrer-Policy: same-origin` a same-origin form
 * navigation carries the **real** origin, so this — not the null-origin path
 * — is the request a normal visitor makes. This check posts it exactly as a
 * browser does and requires the Worker's own `303` with a `Location` header.
 * Without it, a Worker that refused the site's own origin would still pass
 * the whole gate, because the null-origin branch is defence in depth and no
 * longer the path any visitor takes.
 *
 * The body is the shared honeypot body, so the Worker takes its honeypot
 * branch: it answers with the ordinary success redirect and stores nothing.
 * The check therefore never writes a row to the live database, and neither
 * the body nor a submitted value is ever echoed.
 */
export async function checkWaitlistProductionOrigin(origin: string): Promise<WebsiteCheckResult> {
  const url = validateOrigin(origin);
  return waitlistPostResult(
    new URL(waitlistNavigationPath, url),
    {
      Origin: canonicalOrigin,
      'Sec-Fetch-Site': 'same-origin',
      'Sec-Fetch-Mode': 'navigate',
      'Sec-Fetch-Dest': 'document',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    waitlistProductionOriginLabel,
    303,
    'Expected HTTP 303 from the Worker for a waitlist POST from the production origin',
  );
}

/**
 * The live guard for the confirmation page.
 *
 * Every successful signup lands on `/waitlist/thanks`, so that path has to
 * reach the Worker. If `run_worker_first` were ever narrowed to `/waitlist`
 * alone, this path would fall back to the asset router's not-found page,
 * every successful signup would land on "Page not found", and the rest of
 * the gate would stay green. A GET writes nothing.
 */
export async function checkWaitlistThanks(origin: string): Promise<WebsiteCheckResult> {
  const url = validateOrigin(origin);
  let response: RawResponse;
  try {
    response = await requestRaw(new URL(waitlistThanksPath, url), {
      method: 'GET',
      headers: { 'Sec-Fetch-Mode': 'navigate' },
    });
  } catch {
    // Request errors may contain redirect destinations or query strings. Never echo them.
    return result(waitlistThanksLabel, null, ['Request failed (network, redirect, or timeout).']);
  }
  // 404 and 405 are the two answers the asset router gives, so they get a
  // diagnosis of their own rather than only the expectation.
  const assetRouterAnswer = response.status === 404 || response.status === 405;
  const errors = [
    ...(response.status === 404
      ? ['The asset router answered a browser navigation for /waitlist/thanks (HTTP 404). Every successful signup would land on the not-found page.']
      : []),
    ...(response.status === 405
      ? ['The asset router answered a browser navigation for /waitlist/thanks (HTTP 405). Every successful signup would land on an error page.']
      : []),
    ...(!assetRouterAnswer && response.status !== 200
      ? [`Expected HTTP 200 from the Worker for a browser navigation to /waitlist/thanks; received ${response.status}.`]
      : []),
    ...(response.status === 200 && response.robotsTag?.toLowerCase() !== 'noindex'
      ? ['The /waitlist/thanks page did not carry x-robots-tag: noindex.']
      : []),
  ];
  return result(waitlistThanksLabel, response.status, errors);
}

async function main(): Promise<void> {
  const origin = process.env.STRANDCUE_WEBSITE_ORIGIN ?? canonicalOrigin;
  const results = [
    ...await checkWebsite(origin),
    await checkWaitlistNavigation(origin),
    ...await checkWaitlistNullOrigin(origin),
    await checkWaitlistProductionOrigin(origin),
    await checkWaitlistThanks(origin),
  ];
  for (const check of results) {
    console.log(`WEBSITE-${check.ok ? 'PASS' : 'HOLD'} ${check.route}: ${check.ok ? `HTTP ${check.status}` : check.errors.join(' ')}`);
  }
  const passed = results.filter(check => check.ok).length;
  console.log(`WEBSITE-SUMMARY ${results.length} checks, ${passed} passed, ${results.length - passed} on hold.`);
  if (results.some(check => !check.ok)) process.exitCode = 1;
}

if (import.meta.main) {
  main().catch(() => {
    console.error('WEBSITE-HOLD: Invalid origin. Use an HTTPS origin (HTTP only for localhost), without credentials, path, query, or fragment.');
    process.exitCode = 1;
  });
}
