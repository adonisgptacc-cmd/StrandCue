import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer, type RequestListener } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join, resolve } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { normalizeLineEndings } from '../helpers/normalize-line-endings';
import { ALLOWED_MAILTO_LOCAL_PARTS, isAllowedSiteUrl } from './allowed-links.ts';
import { renderWaitlistPage, type WaitlistPage } from '../../website/src/waitlist-pages.ts';

interface WebsiteConfiguration {
  readonly name: string;
  readonly compatibility_date: string;
  readonly workers_dev: boolean;
  readonly preview_urls: boolean;
  readonly assets: {
    readonly directory: string;
    readonly binding?: string;
    readonly html_handling: string;
    readonly not_found_handling: string;
    readonly run_worker_first?: readonly string[] | boolean;
  };
  readonly routes?: readonly Readonly<{ pattern: string; zone_name: string }>[];
  readonly route?: unknown;
  readonly main?: string;
  readonly triggers?: unknown;
}

function readConfiguration(): WebsiteConfiguration {
  return JSON.parse(readFileSync('website/wrangler.jsonc', 'utf8')) as WebsiteConfiguration;
}

/**
 * Whether a `run_worker_first` rule matches a path. A rule that ends in `*`
 * is a prefix pattern; a rule that starts with `!/` is a negative rule that
 * sends the path to the asset router instead of the Worker.
 */
function ruleMatchesPath(rule: string, path: string): boolean {
  const pattern = rule.startsWith('!/') ? rule.slice(1) : rule;
  if (pattern.endsWith('*')) return path.startsWith(pattern.slice(0, -1));
  return pattern === path;
}

describe('public website Worker boundary', () => {
  it('keeps the website on a separate worker that serves the site and the waitlist', () => {
    const configuration = readConfiguration();
    expect(configuration.name).toBe('strandcue-website');
    expect(configuration.compatibility_date).toBe('2026-10-08');
    expect(configuration.workers_dev).toBe(false);
    expect(configuration.preview_urls).toBe(false);
    expect(configuration.main, 'the website Worker serves the waitlist endpoint').toBe('src/index.ts');
    expect(configuration.main, 'the website Worker must not be the account-deletion worker')
      .not.toContain('account-deletion');
    expect(configuration.triggers, 'static site must not schedule deletion jobs').toBeUndefined();
  });

  it('uses extensionless static HTML routing behind the assets binding', () => {
    expect(readConfiguration().assets).toEqual({
      directory: './public',
      binding: 'ASSETS',
      html_handling: 'drop-trailing-slash',
      not_found_handling: '404-page',
      run_worker_first: ['/waitlist*'],
    });
  });

  it('routes the waitlist paths to the Worker before the asset router', () => {
    // A browser submits the waitlist form as a navigation request, and
    // Cloudflare's asset router answers navigation requests itself unless the
    // path is sent to the Worker first. Without this rule the asset router
    // answers a navigation GET of /waitlist with 404 and a navigation POST
    // with 405, the Worker never runs, and the form is dead for every real
    // visitor — so the rule must cover both waitlist paths and must not be
    // a negative rule, which would send the path back to the asset router.
    const rules = readConfiguration().assets.run_worker_first;
    expect(Array.isArray(rules), 'the waitlist paths must be listed as Worker-first rules').toBe(true);
    const list = rules as readonly string[];
    const covering = list.filter(rule => ruleMatchesPath(rule, '/waitlist') || ruleMatchesPath(rule, '/waitlist/thanks'));
    expect(covering.length, 'a Worker-first rule must cover /waitlist and /waitlist/thanks').toBeGreaterThan(0);
    for (const rule of covering) {
      expect(rule.startsWith('!/'), 'a negative rule sends the path to the asset router, so the form stays dead')
        .toBe(false);
    }
    expect(list, 'the expected form is the prefix rule /waitlist*').toContain('/waitlist*');
  });

  it('does not claim the existing worker host', () => {
    const configuration = readConfiguration();
    const routing = JSON.stringify({ route: configuration.route, routes: configuration.routes });
    expect(routing).not.toContain('strandcue.adonisgptacc.workers.dev');
    expect(routing).not.toContain('strandcue-account-deletion');
    expect(routing).not.toContain('*.workers.dev');
  });

  it('claims only the approved website custom domain', () => {
    const configuration = readConfiguration();
    expect(configuration.routes).toEqual([
      { pattern: 'strandcue.co.za/*', zone_name: 'strandcue.co.za' },
    ]);
  });
});

const routes = ['/', '/privacy', '/delete-account', '/support', '/terms'] as const;
const csp = "default-src 'self'; script-src 'none'; style-src 'self'; img-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";
const secureHeaders = {
  'content-type': 'text/html; charset=utf-8',
  'content-security-policy': csp,
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'same-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'x-frame-options': 'DENY',
};

async function loadChecker() {
  expect(existsSync('scripts/check-website.ts'), 'missing safe HTTP checker').toBe(true);
  return import('../../scripts/check-website.ts');
}

function pageFor(route: string): string {
  const file = routes.includes(route as typeof routes[number])
    ? route === '/' ? 'index.html' : `${route.slice(1)}/index.html`
    : '404.html';
  return readFileSync(`website/public/${file}`, 'utf8');
}

async function withServer(handler: RequestListener, action: (origin: string) => Promise<void>): Promise<void> {
  const server = createServer(handler);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    await action(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

afterEach(() => vi.unstubAllGlobals());

describe('public website security', () => {
  it('sets restrictive static headers', () => {
    expect(existsSync('website/public/_headers')).toBe(true);
    const headers = normalizeLineEndings(readFileSync('website/public/_headers', 'utf8'));
    const general = headers.split('\n\n')[0];
    expect(general.startsWith('/*\n')).toBe(true);
    for (const [name, value] of Object.entries(secureHeaders).filter(([name]) => name !== 'content-type')) {
      expect(general.toLowerCase()).toContain(`${name}: ${value.toLowerCase()}`);
    }
  });

  it('blocks indexing on workers.dev previews', () => {
    expect(existsSync('website/public/_headers')).toBe(true);
    const headers = normalizeLineEndings(readFileSync('website/public/_headers', 'utf8'));
    expect(headers).toContain('https://:version.:subdomain.workers.dev/*\n  X-Robots-Tag: noindex');
    expect(headers.split('\n\n')[0]).not.toMatch(/X-Robots-Tag/i);
  });

  it('contains no third-party or executable content', () => {
    for (const route of [...routes, '/not-found']) {
      const html = pageFor(route);
      // A JSON-LD data block is inert markup: it is never executed, and the site still ships
      // `script-src 'none'`. It is allowed only as a bare, self-contained data block.
      const scriptBlocks = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
      for (const block of scriptBlocks) {
        const attributes = [...(block[1] ?? '').matchAll(/([a-zA-Z-]+)\s*=\s*"([^"]*)"/g)];
        expect(attributes.map(attribute => attribute[1].toLowerCase()), 'a script block may only declare its type')
          .toEqual(['type']);
        expect(attributes[0]?.[2].toLowerCase()).toBe('application/ld+json');
        expect((block[1] ?? '').replace(/([a-zA-Z-]+)\s*=\s*"[^"]*"/g, '').trim(), 'a script block may not carry other attributes')
          .toBe('');
        expect(() => JSON.parse(block[2] ?? ''), 'a JSON-LD block must be parseable data').not.toThrow();
        expect(block[2] ?? '').not.toMatch(/javascript:|document\.cookie|\bon\w+\s*=/i);
      }
      const withoutDataBlocks = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
      expect(withoutDataBlocks).not.toMatch(/<(script|iframe|object|embed|base)\b|\bon\w+\s*=|javascript:|document\.cookie|(?:google-analytics|googletagmanager|gtag\s*\(|fbq\s*\(|tracking.?pixel)/i);
      const forms = [...withoutDataBlocks.matchAll(/<form\b([^>]*)>/gi)];
      if (route === '/') {
        expect(forms, 'the homepage carries exactly one form').toHaveLength(1);
        expect(forms[0]?.[1]).toMatch(/method="post"/i);
        expect(forms[0]?.[1]).toMatch(/action="\/waitlist"/i);
      } else {
        expect(forms, `no form is allowed on ${route}`).toHaveLength(0);
      }
      const urls = [...html.matchAll(/\b(?:src|href)="([^"]+)"/g)].map(match => match[1]);
      expect(urls.every(url => isAllowedSiteUrl(url))).toBe(true);
    }
    expect(readFileSync('website/public/styles.css', 'utf8')).not.toMatch(/@import|url\(\s*["']?(?:https?:|\/\/|data:)/i);
  });
});

/** Every page the Worker renders, so the whole site is covered by one check. */
const workerPages: readonly WaitlistPage[] = [
  'thanks', 'invalid_email', 'missing_consent', 'forbidden',
  'method', 'content_type', 'too_large', 'server_error',
];

/** The body of one `<section id="…">`, so a placement assertion is scoped. */
function sectionOf(html: string, id: string): string {
  const match = html.match(new RegExp(`<section id="${id}"[^>]*>[\\s\\S]*?</section>`));
  expect(match, `missing section: ${id}`).toBeTruthy();
  return match?.[0] ?? '';
}

/** Every file under a directory, so the whole site source can be searched. */
function siteFiles(directory: string): string[] {
  return readdirSync(directory, { recursive: true, encoding: 'utf8' })
    .filter(entry => statSync(join(directory, entry)).isFile())
    .map(entry => join(directory, entry));
}

/**
 * A mailto link whose visible text is an address must point at that address.
 * A swapped display with a stale href clicks silently to the old address, so
 * the two are asserted together. A href that carries a query parameter is
 * compared on its address, the part before the `?`, and a link whose visible
 * text is a label rather than an address is not compared at all.
 */
function expectVisibleTextMatchesHref(html: string): void {
  for (const match of html.matchAll(/<a[^>]*href="(mailto:[^"]+)"[^>]*>([^<]*)<\/a>/g)) {
    const href = match[1];
    const visibleText = match[2].trim();
    if (/^[^@\s]+@[^@\s]+$/.test(visibleText)) {
      expect(visibleText, `the visible text of ${href} must be the address it points at`)
        .toBe(href.replace(/^mailto:/, '').split('?')[0]);
    }
  }
}

describe('the published contact addresses', () => {
  it('permits exactly the three published addresses and rejects everything else', () => {
    expect(ALLOWED_MAILTO_LOCAL_PARTS).toEqual(['support', 'privacy', 'security']);
    for (const allowed of [
      'mailto:support@strandcue.co.za',
      'mailto:privacy@strandcue.co.za',
      'mailto:security@strandcue.co.za',
      'mailto:support@strandcue.co.za?subject=StrandCue%20account%20deletion%20request',
      'mailto:privacy@strandcue.co.za?subject=StrandCue%20account%20deletion%20request',
    ]) {
      expect(isAllowedSiteUrl(allowed), allowed).toBe(true);
    }
    // The five unpublished addresses on the same domain, a foreign domain,
    // a lookalike domain and a non-mailto scheme all stay refused.
    for (const rejected of [
      'mailto:alerts@strandcue.co.za',
      'mailto:noreply@strandcue.co.za',
      'mailto:hello@strandcue.co.za',
      'mailto:accounts@strandcue.co.za',
      'mailto:marketing@strandcue.co.za',
      'mailto:someone@example.com',
      'mailto:support@strandcue.co.za.evil.test',
      'https://evil.test/x',
      'javascript:alert(1)',
    ]) {
      expect(isAllowedSiteUrl(rejected), rejected).toBe(false);
    }
    // The site-relative and absolute forms the site already uses stay allowed.
    for (const allowed of ['/privacy', '#waitlist', 'https://strandcue.co.za/privacy']) {
      expect(isAllowedSiteUrl(allowed), allowed).toBe(true);
    }
  });

  it('publishes exactly three addresses and no more', async () => {
    const links: string[] = [];
    const bodies: string[] = [];
    for (const route of [...routes, '/not-found']) {
      const html = pageFor(route);
      bodies.push(html);
      links.push(...[...html.matchAll(/href="(mailto:[^"]+)"/g)].map(match => match[1]));
    }
    for (const page of workerPages) {
      const html = await renderWaitlistPage(page).text();
      bodies.push(html);
      links.push(...[...html.matchAll(/href="(mailto:[^"]+)"/g)].map(match => match[1]));
    }
    expect(links.length, 'the site must publish at least one contact address').toBeGreaterThan(0);
    const published = new Set<string>();
    for (const link of links) {
      const localPart = /^mailto:([^@?]+)@/.exec(link)?.[1];
      expect(localPart, `the site publishes an unexpected address: ${link}`).toBeTruthy();
      expect(ALLOWED_MAILTO_LOCAL_PARTS, `the site publishes an unexpected address: ${link}`)
        .toContain(localPart);
      published.add(localPart ?? '');
    }
    // Exactly three, not one and not four.
    expect([...published].sort()).toEqual([...ALLOWED_MAILTO_LOCAL_PARTS].sort());
    // A swapped display with a stale href clicks silently to the old
    // address, so every published address is checked against its own href.
    for (const body of bodies) expectVisibleTextMatchesHref(body);
    // No unpublished address appears anywhere in the site's source.
    for (const file of [...siteFiles('website/public'), ...siteFiles('website/src')]) {
      const text = readFileSync(file, 'utf8');
      for (const localPart of ['hello', 'accounts', 'marketing', 'noreply', 'alerts']) {
        expect(text, `${file} publishes ${localPart}@strandcue.co.za`)
          .not.toContain(`${localPart}@strandcue.co.za`);
      }
    }
  });

  it('rejects a mailto whose visible text is a different address, with or without a query parameter', () => {
    // A label is not an address, so there is nothing to compare: the
    // delete-account button must keep passing.
    expect(() => expectVisibleTextMatchesHref(
      '<a href="mailto:privacy@strandcue.co.za?subject=StrandCue%20account%20deletion%20request">Email an account deletion request</a>',
    )).not.toThrow();
    expect(() => expectVisibleTextMatchesHref(
      '<a href="mailto:support@strandcue.co.za">support@strandcue.co.za</a>',
    )).not.toThrow();
    // A swapped display on a href that carries a query parameter is the
    // failure the guard exists to catch.
    expect(() => expectVisibleTextMatchesHref(
      '<a href="mailto:privacy@strandcue.co.za?subject=Data%20request">support@strandcue.co.za</a>',
    )).toThrow(/must be the address/);
    // The same swap without a query parameter is refused too: the guard
    // compares the address, not the whole href.
    expect(() => expectVisibleTextMatchesHref(
      '<a href="mailto:privacy@strandcue.co.za">support@strandcue.co.za</a>',
    )).toThrow(/must be the address/);
  });

  it('routes a data-subject request to the privacy address and everything else to support', () => {
    const privacy = pageFor('/privacy');
    // Export, access and correction help.
    const choices = sectionOf(privacy, 'choices');
    expect(choices).toContain('mailto:privacy@strandcue.co.za');
    expect(choices).not.toContain('mailto:support@strandcue.co.za');
    // The POPIA rights and the waitlist rights.
    const waitlist = sectionOf(privacy, 'waitlist');
    expect(waitlist).toContain('mailto:privacy@strandcue.co.za');
    expect(waitlist).not.toContain('mailto:support@strandcue.co.za');
    // Privacy requests and contact: privacy for a request, support for anything else.
    const contact = sectionOf(privacy, 'contact');
    expect(contact).toContain('mailto:privacy@strandcue.co.za');
    expect(contact).toContain('mailto:support@strandcue.co.za');
    // The operator contact stays in the footer of every page.
    expect(privacy).toContain('<a href="mailto:support@strandcue.co.za">support@strandcue.co.za</a>');
  });

  it('sends a security concern to the security address and keeps support for everything else', () => {
    const support = pageFor('/support');
    const security = sectionOf(support, 'privacy');
    expect(security).toContain('<h2 id="privacy-title">Security or privacy concerns</h2>');
    expect(security).toContain('mailto:security@strandcue.co.za');
    expect(security).toContain('mailto:privacy@strandcue.co.za');
    expect(security).not.toContain('mailto:support@strandcue.co.za');
    // The general support sections and the footer keep the operator contact.
    expect(sectionOf(support, 'contact')).toContain('mailto:support@strandcue.co.za');
    expect(support).toContain('<a href="mailto:support@strandcue.co.za">support@strandcue.co.za</a>');
  });

  it('sends a deletion request to the privacy address with the subject intact', () => {
    const deletion = pageFor('/delete-account');
    expect(deletion).toContain('href="mailto:privacy@strandcue.co.za?subject=StrandCue%20account%20deletion%20request"');
    expect(deletion).toContain('<strong>privacy@strandcue.co.za</strong>');
    // The operator contact stays in the footer.
    expect(deletion).toContain('<a href="mailto:support@strandcue.co.za">support@strandcue.co.za</a>');
  });

  it('publishes an RFC 9116 security contact file that is advertised nowhere', () => {
    const path = resolve('website/public/.well-known/security.txt');
    expect(existsSync(path), 'missing /.well-known/security.txt').toBe(true);
    const content = normalizeLineEndings(readFileSync(path, 'utf8'));
    expect(content).toContain('Contact: mailto:security@strandcue.co.za');
    const expires = /^Expires:\s*(.+)$/m.exec(content)?.[1]?.trim();
    expect(expires, 'security.txt must carry an Expires field').toBeTruthy();
    const expiry = Date.parse(expires ?? '');
    expect(Number.isNaN(expiry), 'the Expires field must parse as a date').toBe(false);
    expect(expiry, 'the Expires field must be in the future').toBeGreaterThan(Date.now());
    // It is not a route: the sitemap stays at exactly five, and robots.txt
    // does not name it.
    const sitemap = normalizeLineEndings(readFileSync('website/public/sitemap.xml', 'utf8'));
    expect(sitemap).not.toContain('security.txt');
    expect(sitemap).not.toContain('.well-known');
    expect(sitemap.match(/<url>/g)).toHaveLength(5);
    const robots = normalizeLineEndings(readFileSync('website/public/robots.txt', 'utf8'));
    expect(robots).not.toContain('security.txt');
    expect(robots).not.toContain('.well-known');
  });
});

describe('website HTTP checker', () => {
  it('rejects unsafe website origins', async () => {
    const { checkWebsite } = await loadChecker();
    for (const origin of ['garbage', 'http://strandcue.co.za', 'ftp://localhost',
      'http://localhost.evil.test', 'https://user:secret@strandcue.co.za',
      'https://strandcue.co.za/privacy', 'https://strandcue.co.za/?token=secret',
      'https://strandcue.co.za/#secret']) {
      await expect(checkWebsite(origin)).rejects.toThrow('Use an HTTPS origin');
    }
  });

  it('checks real local pages and a random branded 404 without requiring deployed headers', async () => {
    const { checkWebsite } = await loadChecker();
    await withServer((request, response) => {
      const route = request.url!;
      response.writeHead(routes.includes(route as typeof routes[number]) ? 200 : 404, { 'content-type': 'text/html' });
      response.end(pageFor(route));
    }, async origin => {
      const results = await checkWebsite(origin);
      expect(results).toHaveLength(6);
      expect(results.map(result => result.ok)).toEqual([true, true, true, true, true, true]);
      expect(results.slice(0, 5).map(result => result.route)).toEqual(routes);
      expect(results[5].route).toMatch(/^\/__strandcue-check-[a-f\d-]+$/);
      expect(Object.isFrozen(results)).toBe(true);
      expect(results.every(result => Object.isFrozen(result) && Object.isFrozen(result.errors))).toBe(true);
    });
  });

  it('reports bad status, HTML type, canonical content, and unbranded 404', async () => {
    const { checkWebsite } = await loadChecker();
    await withServer((_, response) => {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end('{}');
    }, async origin => {
      const results = await checkWebsite(origin);
      expect(results.every(result => !result.ok)).toBe(true);
      expect(results[0].errors.join(' ')).toContain('HTML content type');
      expect(results[0].errors.join(' ')).toContain('canonical metadata');
      expect(results[5].errors.join(' ')).toContain('HTTP 404');
      expect(results[5].errors.join(' ')).toContain('branded not-found');
    });
  });

  it.each(['/privacy?token=secret', 'https://other.test/?token=secret'])('does not follow redirects or expose queries: %s', async location => {
    const { checkWebsite } = await loadChecker();
    await withServer((_, response) => {
      response.writeHead(302, { location });
      response.end();
    }, async origin => {
      const results = await checkWebsite(origin);
      expect(results.every(result => !result.ok)).toBe(true);
      expect(JSON.stringify(results)).not.toMatch(/secret|token/);
      expect(results[0].errors).toEqual(['Request failed (network, redirect, or timeout).']);
    });
  });

  it('verifies deployed security headers and preview noindex', async () => {
    const { checkWebsite } = await loadChecker();
    vi.stubGlobal('fetch', async (input: URL, options: RequestInit) => {
      expect(options.redirect).toBe('error');
      expect(options.signal).toBeInstanceOf(AbortSignal);
      const route = input.pathname;
      return new Response(pageFor(route), {
        status: routes.includes(route as typeof routes[number]) ? 200 : 404,
        headers: { ...secureHeaders, 'x-robots-tag': 'noindex' },
      });
    });
    expect((await checkWebsite('https://strandcue-website.example.workers.dev')).every(result => result.ok)).toBe(true);
    const production = await checkWebsite('https://strandcue.co.za');
    expect(production[0].errors.join(' ')).toContain('must allow indexing');
    vi.stubGlobal('fetch', async (input: URL) => new Response(pageFor(input.pathname), {
      status: routes.includes(input.pathname as typeof routes[number]) ? 200 : 404,
      headers: { 'content-type': 'text/html' },
    }));
    const missing = await checkWebsite('https://strandcue.co.za');
    expect(missing[0].errors.join(' ')).toContain('content-security-policy');
    expect(missing[0].errors.join(' ')).toContain('permissions-policy');
    expect((await checkWebsite('https://strandcue-website.example.workers.dev'))[0].errors.join(' ')).toContain('noindex');
  });

  it('redacts remote errors and rejects unexpected final origins', async () => {
    const { checkWebsite } = await loadChecker();
    vi.stubGlobal('fetch', async () => { throw new Error('https://other.test/?token=private'); });
    expect(JSON.stringify(await checkWebsite('https://strandcue.co.za'))).not.toMatch(/private|token/);
    vi.stubGlobal('fetch', async () => {
      const response = new Response(pageFor('/'), { headers: secureHeaders });
      Object.defineProperty(response, 'url', { value: 'https://other.test/?token=private' });
      return response;
    });
    const results = await checkWebsite('https://strandcue.co.za');
    expect(results[0].errors).toEqual(['Unexpected response origin or redirect.']);
    expect(JSON.stringify(results)).not.toMatch(/private|token/);
  });

  it('requires the Worker to answer a browser navigation to /waitlist', async () => {
    const { checkWaitlistNavigation } = await loadChecker();
    // The probe is driven against a real local server because `fetch` cannot
    // send the navigation header: `Sec-` is a forbidden header name in the
    // fetch specification and undici replaces `Sec-Fetch-Mode` with its own
    // value, so the header would never reach the origin.
    const probe = async (status: number) => {
      const received: string[] = [];
      const outcomes: { ok: boolean; status: number | null; errors: readonly string[] }[] = [];
      await withServer((request, response) => {
        received.push(String(request.headers['sec-fetch-mode']));
        response.writeHead(status, status === 303 ? { location: '/#waitlist' } : {});
        response.end();
      }, async origin => {
        outcomes.push(await checkWaitlistNavigation(origin));
      });
      expect(received, 'the navigation header must actually reach the origin').toEqual(['navigate']);
      return outcomes[0];
    };
    const answered = await probe(303);
    expect(answered.ok).toBe(true);
    expect(answered.status).toBe(303);
    const assetRouter404 = await probe(404);
    expect(assetRouter404.ok).toBe(false);
    expect(assetRouter404.errors.join(' ')).toContain('404');
    const assetRouter405 = await probe(405);
    expect(assetRouter405.ok).toBe(false);
    expect(assetRouter405.errors.join(' ')).toContain('405');
  });

  it('probes the null-origin rule without writing a row and without echoing the body', async () => {
    const { checkWaitlistNullOrigin } = await loadChecker();
    // `fetch` cannot send the navigation headers: `Sec-` is a forbidden
    // header name in the fetch specification and undici replaces
    // `Sec-Fetch-Mode` with its own value, so the header would never reach
    // the origin. The probe uses the raw Node request API instead.
    const received: { origin?: string; site?: string; mode?: string; body: string }[] = [];
    await withServer((request, response) => {
      const chunks: string[] = [];
      request.setEncoding('utf8');
      request.on('data', chunk => { chunks.push(String(chunk)); });
      request.on('end', () => {
        received.push({
          origin: request.headers.origin,
          site: request.headers['sec-fetch-site'],
          mode: request.headers['sec-fetch-mode'],
          body: chunks.join(''),
        });
        response.writeHead(request.headers['sec-fetch-site'] === 'cross-site' ? 403 : 303, { location: '/waitlist/thanks' });
        response.end();
      });
    }, async origin => {
      const results = await checkWaitlistNullOrigin(origin);
      expect(results.map(result => result.ok)).toEqual([true, true]);
      expect(results.map(result => result.status)).toEqual([303, 403]);
      expect(received).toHaveLength(2);
      expect(received[0]?.origin).toBe('null');
      expect(received[0]?.site).toBe('same-origin');
      expect(received[0]?.mode).toBe('navigate');
      expect(received[1]?.site).toBe('cross-site');
      expect(received[1]?.mode).toBe('navigate');
      // The honeypot field is filled, so the Worker stores nothing.
      expect(received[0]?.body).toMatch(/company=[^&]+/);
      // Neither the body nor a submitted value is ever echoed back.
      expect(JSON.stringify(results)).not.toContain('company');
      expect(JSON.stringify(results)).not.toContain('example.invalid');
    });
  });

  it('probes the ordinary browser path from the production origin without writing a row', async () => {
    const { checkWaitlistProductionOrigin } = await loadChecker();
    // Under the deployed `Referrer-Policy: same-origin` this — not the
    // null-origin path — is the request a real visitor makes, so the gate has
    // to exercise it or a Worker that refuses the site's own origin would
    // still pass every check.
    const received: {
      method?: string;
      origin?: string;
      site?: string;
      mode?: string;
      dest?: string;
      contentType?: string;
      body: string;
    }[] = [];
    await withServer((request, response) => {
      const chunks: string[] = [];
      request.setEncoding('utf8');
      request.on('data', chunk => { chunks.push(String(chunk)); });
      request.on('end', () => {
        received.push({
          method: request.method,
          origin: request.headers.origin,
          site: request.headers['sec-fetch-site'],
          mode: request.headers['sec-fetch-mode'],
          dest: request.headers['sec-fetch-dest'],
          contentType: request.headers['content-type'],
          body: chunks.join(''),
        });
        response.writeHead(303, { location: '/waitlist/thanks' });
        response.end();
      });
    }, async origin => {
      const result = await checkWaitlistProductionOrigin(origin);
      expect(result.ok).toBe(true);
      expect(result.status).toBe(303);
      expect(received).toHaveLength(1);
      expect(received[0]?.method).toBe('POST');
      expect(received[0]?.origin).toBe('https://strandcue.co.za');
      expect(received[0]?.site).toBe('same-origin');
      expect(received[0]?.mode).toBe('navigate');
      expect(received[0]?.dest).toBe('document');
      expect(received[0]?.contentType).toBe('application/x-www-form-urlencoded');
      // The honeypot field is filled, so the Worker stores nothing.
      expect(received[0]?.body).toMatch(/company=[^&]+/);
      // Neither the body nor a submitted value is ever echoed back.
      expect(JSON.stringify(result)).not.toContain('company');
      expect(JSON.stringify(result)).not.toContain('example.invalid');
    });
    // A 303 without a Location header is not the Worker's success answer.
    await withServer((request, response) => {
      const chunks: string[] = [];
      request.setEncoding('utf8');
      request.on('data', chunk => { chunks.push(String(chunk)); });
      request.on('end', () => {
        response.writeHead(303);
        response.end();
      });
    }, async origin => {
      const missingLocation = await checkWaitlistProductionOrigin(origin);
      expect(missingLocation.ok).toBe(false);
      expect(missingLocation.errors.join(' ')).toContain('Location');
    });
    // A Worker that refuses the site's own origin must fail the check.
    await withServer((request, response) => {
      request.resume();
      response.writeHead(403);
      response.end();
    }, async origin => {
      const refused = await checkWaitlistProductionOrigin(origin);
      expect(refused.ok).toBe(false);
      expect(refused.errors.join(' ')).toContain('403');
    });
  });

  it('requires the confirmation page to answer a browser navigation and to be noindex', async () => {
    const { checkWaitlistThanks } = await loadChecker();
    const received: { url?: string; method?: string; mode?: string }[] = [];
    await withServer((request, response) => {
      request.resume();
      received.push({
        url: request.url,
        method: request.method,
        mode: request.headers['sec-fetch-mode'],
      });
      response.writeHead(200, { 'content-type': 'text/html', 'x-robots-tag': 'noindex' });
      response.end('<html></html>');
    }, async origin => {
      const result = await checkWaitlistThanks(origin);
      expect(result.ok).toBe(true);
      expect(result.status).toBe(200);
      expect(received).toHaveLength(1);
      expect(received[0]?.url).toBe('/waitlist/thanks');
      expect(received[0]?.method).toBe('GET');
      expect(received[0]?.mode).toBe('navigate');
    });
    // A hardened robots tag carries more than one directive. The check asks
    // whether the response carries `noindex`, not whether it carries nothing
    // else, so `noindex, nofollow` must pass — a stricter equality test
    // would fail the gate with a misleading diagnosis.
    await withServer((request, response) => {
      request.resume();
      response.writeHead(200, { 'content-type': 'text/html', 'x-robots-tag': 'noindex, nofollow' });
      response.end('<html></html>');
    }, async origin => {
      const hardened = await checkWaitlistThanks(origin);
      expect(hardened.errors).toEqual([]);
      expect(hardened.ok).toBe(true);
      expect(hardened.status).toBe(200);
    });
    // The asset router's not-found answer must fail the check: that is what
    // a narrowed `run_worker_first` would produce.
    await withServer((request, response) => {
      request.resume();
      response.writeHead(404, { 'content-type': 'text/html' });
      response.end(pageFor('/not-found'));
    }, async origin => {
      const missing = await checkWaitlistThanks(origin);
      expect(missing.ok).toBe(false);
      expect(missing.errors.join(' ')).toContain('404');
    });
    // A confirmation page that can be indexed must fail the check too.
    await withServer((request, response) => {
      request.resume();
      response.writeHead(200, { 'content-type': 'text/html' });
      response.end('<html></html>');
    }, async origin => {
      const indexable = await checkWaitlistThanks(origin);
      expect(indexable.ok).toBe(false);
      expect(indexable.errors.join(' ')).toContain('noindex');
    });
  });

  it('runs the CLI against a local site and safely rejects unsafe CLI input', async () => {
    await loadChecker();
    const run = promisify(execFile);
    await withServer((request, response) => {
      const route = request.url!;
      request.resume();
      if (route === '/waitlist' && request.headers['sec-fetch-mode'] === 'navigate') {
        // A null origin from another site is refused; the same request from
        // this site's own page is admitted.
        if (request.method === 'POST' && request.headers['sec-fetch-site'] === 'cross-site') {
          response.writeHead(403);
          response.end();
          return;
        }
        // The Worker answers a browser navigation to /waitlist with a 303.
        response.writeHead(303, { location: '/#waitlist' });
        response.end();
        return;
      }
      if (route === '/waitlist/thanks' && request.headers['sec-fetch-mode'] === 'navigate') {
        // The Worker serves the confirmation page itself, and it is noindex.
        response.writeHead(200, { 'content-type': 'text/html', 'x-robots-tag': 'noindex' });
        response.end('<html></html>');
        return;
      }
      response.writeHead(routes.includes(route as typeof routes[number]) ? 200 : 404, { 'content-type': 'text/html' });
      response.end(pageFor(route));
    }, async origin => {
      const { stdout, stderr } = await run(process.execPath, ['scripts/check-website.ts'], {
        env: { ...process.env, STRANDCUE_WEBSITE_ORIGIN: origin },
      });
      expect(stdout.match(/WEBSITE-PASS/g)).toHaveLength(11);
      expect(stdout).toContain('WEBSITE-PASS /waitlist (browser navigation): HTTP 303');
      expect(stdout).toContain('WEBSITE-PASS /waitlist (null origin navigation): HTTP 303');
      expect(stdout).toContain('WEBSITE-PASS /waitlist (null origin cross-site): HTTP 403');
      expect(stdout).toContain('WEBSITE-PASS /waitlist (production origin navigation): HTTP 303');
      expect(stdout).toContain('WEBSITE-PASS /waitlist/thanks (browser navigation): HTTP 200');
      expect(stdout).toContain('WEBSITE-SUMMARY 11 checks, 11 passed, 0 on hold.');
      expect(stderr).toBe('');
    });
    const failure = await run(process.execPath, ['scripts/check-website.ts'], {
      env: { ...process.env, STRANDCUE_WEBSITE_ORIGIN: 'https://user:secret@strandcue.co.za/?token=private' },
    }).catch(error => error as { code: number; stdout: string; stderr: string });
    expect(failure).toMatchObject({ code: 1, stdout: '' });
    expect(failure.stderr).toContain('WEBSITE-HOLD: Invalid origin.');
    expect(failure.stderr).not.toMatch(/secret|token|private/);
  });
});

describe('website transport security headers', () => {
  it('scopes the staged HSTS header to the production host block', () => {
    expect(existsSync('website/public/_headers')).toBe(true);
    const headers = normalizeLineEndings(readFileSync('website/public/_headers', 'utf8'));
    expect(headers).toContain('https://strandcue.co.za/*\n  Strict-Transport-Security: max-age=86400');
    expect(headers.toLowerCase()).not.toContain('includesubdomains');
    expect(headers.toLowerCase()).not.toContain('preload');
  });

  it('keeps the general block unchanged and free of HSTS', () => {
    const headers = normalizeLineEndings(readFileSync('website/public/_headers', 'utf8'));
    const general = headers.split('\n\n')[0];
    expect(general.startsWith('/*\n')).toBe(true);
    expect(general).not.toMatch(/Strict-Transport-Security/i);
    for (const [name, value] of Object.entries(secureHeaders).filter(([name]) => name !== 'content-type')) {
      expect(general.toLowerCase()).toContain(`${name}: ${value.toLowerCase()}`);
    }
  });

  it('leaves the workers.dev preview block unchanged', () => {
    const headers = normalizeLineEndings(readFileSync('website/public/_headers', 'utf8'));
    expect(headers).toContain('https://:version.:subdomain.workers.dev/*\n  X-Robots-Tag: noindex');
  });
});

interface TransportResult {
  readonly check: string;
  readonly ok: boolean;
  readonly detail: string;
}

const transportHttpRedirect = new Response(null, { status: 301, headers: { location: 'https://strandcue.co.za/' } });
const transportHttpsOk = new Response('<html></html>', {
  status: 200,
  headers: { 'content-type': 'text/html; charset=utf-8', 'strict-transport-security': 'max-age=86400' },
});

async function loadTransportChecker() {
  expect(existsSync('scripts/check-website-transport.ts'), 'missing website transport checker').toBe(true);
  return import('../../scripts/check-website-transport.ts');
}

async function transportResults(http: Response | Error = transportHttpRedirect, https: Response | Error = transportHttpsOk): Promise<readonly TransportResult[]> {
  const { checkWebsiteTransport } = await loadTransportChecker();
  vi.stubGlobal('fetch', async (input: URL, options: RequestInit) => {
    expect(options.signal).toBeInstanceOf(AbortSignal);
    if (input.protocol === 'http:') {
      expect(options.redirect).toBe('manual');
      if (http instanceof Error) throw http;
      return http;
    }
    expect(options.redirect).toBe('error');
    if (https instanceof Error) throw https;
    return https;
  });
  return checkWebsiteTransport('http://strandcue.co.za', 'https://strandcue.co.za');
}

describe('website transport checker', () => {
  it.each(['xmax-age=86400', 'max-age=86400junk', 'max-age=86400.5', 'max-age=86400; max-age=0',
    'max-age=86400; MAX-AGE=86400', 'max-age=86400, max-age=0', 'max-age=86400; includeSubDomains=oops',
    'max-age=86400; bad directive', 'max-age=86400; preload; preload', 'max-age=-86400', 'max-age=+86400',
    'max-age=1e9', 'max-age=999999999999999999999', 'max-age="86400junk"', 'max-age=86400;'])('rejects malformed HSTS: %s', async header => {
    const results = await transportResults(transportHttpRedirect, new Response('', {
      headers: { 'content-type': 'text/html', 'strict-transport-security': header },
    }));
    expect(results[2].ok).toBe(false);
  });

  it.each(['MAX-AGE = 86400; includeSubDomains; preload', 'max-age="86400"; extension="valid value"'])('accepts complete valid HSTS directives: %s', async header => {
    const results = await transportResults(transportHttpRedirect, new Response('', {
      headers: {'content-type': 'text/html', 'strict-transport-security': header},
    }));
    expect(results[2].ok).toBe(true);
  });

  it.each(['https://strandcue.co.za:8080/', 'https://strandcue.co.za:8443/'])('rejects redirected port: %s', async location => {
    expect((await transportResults(new Response(null, {status: 301, headers: {location}})))[1].ok).toBe(false);
  });

  it.each([
    ['http://strandcue.co.za:8080', 'https://strandcue.co.za'],
    ['http://strandcue.co.za', 'https://strandcue.co.za:8443'],
  ])('rejects non-default remote probe ports %s %s', async (http, https) => {
    const {checkWebsiteTransport} = await loadTransportChecker();
    await expect(checkWebsiteTransport(http, https)).rejects.toThrow();
  });
  it('passes a redirect to the approved HTTPS host carrying the staged HSTS floor', async () => {
    const results = await transportResults();
    expect(results.map(result => result.check)).toEqual(['http-redirect', 'http-redirect-host', 'https-strict-transport-security']);
    expect(results.every(result => result.ok)).toBe(true);
    expect(Object.isFrozen(results)).toBe(true);
    expect(results.every(result => Object.isFrozen(result))).toBe(true);
  });

  it.each(['https://strandcue.co.za.evil.test/', 'https://evilstrandcue.co.za/', 'https://other.test/'])(
    'rejects a redirect that leaves the approved host: %s',
    async location => {
      const results = await transportResults(new Response(null, { status: 301, headers: { location } }));
      expect(results[1].ok).toBe(false);
      expect(JSON.stringify(results)).not.toMatch(/evil|other\.test/);
    },
  );

  it('rejects a redirect that drops the canonical path', async () => {
    const results = await transportResults(new Response(null, { status: 301, headers: { location: 'https://strandcue.co.za/privacy?token=secret' } }));
    expect(results[1].ok).toBe(false);
    expect(JSON.stringify(results)).not.toMatch(/secret|token|privacy/);
  });

  it('rejects a redirect destination that carries credentials', async () => {
    const results = await transportResults(new Response(null, { status: 301, headers: { location: 'https://user:secret@strandcue.co.za/' } }));
    expect(results[1].ok).toBe(false);
    expect(JSON.stringify(results)).not.toMatch(/secret/);
  });

  it('fails when the HTTP origin does not redirect or omits the location', async () => {
    const notRedirected = await transportResults(new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html' } }));
    expect(notRedirected[0].ok).toBe(false);
    expect(notRedirected[1].ok).toBe(false);
    const noLocation = await transportResults(new Response(null, { status: 301 }));
    expect(noLocation[0].ok).toBe(false);
    expect(noLocation[1].ok).toBe(false);
    const badLocation = await transportResults(new Response(null, { status: 301, headers: { location: 'http://' } }));
    expect(badLocation[0].ok).toBe(false);
  });

  it('fails when the secure response is missing, weak, or malformed', async () => {
    const missingHsts = await transportResults(transportHttpRedirect, new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html' } }));
    expect(missingHsts[2].ok).toBe(false);
    expect(missingHsts[2].detail).toContain('Strict-Transport-Security');
    const weakHsts = await transportResults(transportHttpRedirect, new Response('<html></html>', {
      status: 200, headers: { 'content-type': 'text/html', 'strict-transport-security': 'max-age=3600' },
    }));
    expect(weakHsts[2].ok).toBe(false);
    const badStatus = await transportResults(transportHttpRedirect, new Response('nope', {
      status: 500, headers: { 'content-type': 'text/html', 'strict-transport-security': 'max-age=86400' },
    }));
    expect(badStatus[2].ok).toBe(false);
    const badType = await transportResults(transportHttpRedirect, new Response('{}', {
      status: 200, headers: { 'content-type': 'application/json', 'strict-transport-security': 'max-age=86400' },
    }));
    expect(badType[2].ok).toBe(false);
  });

  it('redacts remote failures and never echoes destinations or credentials', async () => {
    const results = await transportResults(
      new Error('https://other.test/?token=private'),
      new Error('failed https://evil.test/?token=private'),
    );
    expect(results.every(result => !result.ok)).toBe(true);
    expect(JSON.stringify(results)).not.toMatch(/private|token|evil|other\.test/);
  });

  it('rejects unsafe transport origins but accepts localhost HTTP origins', async () => {
    const { checkWebsiteTransport } = await loadTransportChecker();
    const secure = 'https://strandcue.co.za';
    for (const origin of ['garbage', 'http://strandcue.co.za', 'ftp://localhost',
      'https://user:secret@strandcue.co.za', 'https://strandcue.co.za/privacy',
      'https://strandcue.co.za/?token=secret', 'https://strandcue.co.za/#secret']) {
      await expect(checkWebsiteTransport(secure, origin)).rejects.toThrow('Use an HTTPS origin');
    }
    for (const origin of ['garbage', 'https://strandcue.co.za', 'ftp://localhost',
      'http://user:secret@strandcue.co.za', 'http://strandcue.co.za/privacy',
      'http://strandcue.co.za/?token=secret', 'http://strandcue.co.za/#secret', 'http://other.test']) {
      await expect(checkWebsiteTransport(origin, secure)).rejects.toThrow();
    }
    vi.stubGlobal('fetch', async (_input: URL, options: RequestInit) => options.redirect === 'manual'
      ? new Response(null, { status: 308, headers: { location: 'http://127.0.0.1/' } })
      : new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html', 'strict-transport-security': 'max-age=86400' } }));
    expect((await checkWebsiteTransport('http://127.0.0.1', 'http://127.0.0.1')).every(result => result.ok)).toBe(true);
  });

  it('runs main in-process and reports pass, hold, and invalid input without leaking', async () => {
    const { main } = await loadTransportChecker();
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const previousExitCode = process.exitCode;
    try {
      vi.stubGlobal('fetch', async (_input: URL, options: RequestInit) => options.redirect === 'manual'
        ? new Response(null, { status: 301, headers: { location: 'https://strandcue.co.za/' } })
        : new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html', 'strict-transport-security': 'max-age=86400' } }));
      process.exitCode = undefined;
      await main();
      expect(log.mock.calls.flat().join('\n').match(/WEBSITE-TRANSPORT-PASS/g)).toHaveLength(3);
      expect(error).not.toHaveBeenCalled();
      expect(process.exitCode).toBeUndefined();

      vi.stubGlobal('fetch', async () => new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html' } }));
      process.exitCode = undefined;
      await main();
      expect(log.mock.calls.flat().join('\n')).toMatch(/WEBSITE-TRANSPORT-HOLD/);
      expect(process.exitCode).toBe(1);

      process.env.STRANDCUE_WEBSITE_TRANSPORT_HTTPS = 'https://user:secret@strandcue.co.za/?token=private';
      process.exitCode = undefined;
      await main();
      expect(error).toHaveBeenCalledWith(expect.stringContaining('WEBSITE-TRANSPORT-HOLD: Invalid origin.'));
      expect(process.exitCode).toBe(1);
      expect(error.mock.calls.flat().join('\n')).not.toMatch(/secret|token|private/);
    } finally {
      delete process.env.STRANDCUE_WEBSITE_TRANSPORT_HTTPS;
      process.exitCode = previousExitCode;
      log.mockRestore();
      error.mockRestore();
    }
  });

  it('runs the transport CLI against local servers and safely rejects unsafe input', async () => {
    await loadTransportChecker();
    const run = promisify(execFile);
    await withServer((_, response) => {
      response.writeHead(200, { 'content-type': 'text/html', 'strict-transport-security': 'max-age=86400' });
      response.end('<html></html>');
    }, async secureOrigin => {
      await withServer((_, response) => {
        response.writeHead(301, { location: `${secureOrigin}/` });
        response.end();
      }, async probeOrigin => {
        const { stdout, stderr } = await run(process.execPath, ['scripts/check-website-transport.ts'], {
          env: { ...process.env, STRANDCUE_WEBSITE_TRANSPORT_HTTP: probeOrigin, STRANDCUE_WEBSITE_TRANSPORT_HTTPS: secureOrigin },
        });
        expect(stdout.match(/WEBSITE-TRANSPORT-PASS/g)).toHaveLength(3);
        expect(stderr).toBe('');
      });
    });
    await withServer((_, response) => {
      response.writeHead(200, { 'content-type': 'text/html' });
      response.end('<html></html>');
    }, async secureOrigin => {
      await withServer((_, response) => {
        response.writeHead(301, { location: `${secureOrigin}/` });
        response.end();
      }, async probeOrigin => {
        const failure = await run(process.execPath, ['scripts/check-website-transport.ts'], {
          env: { ...process.env, STRANDCUE_WEBSITE_TRANSPORT_HTTP: probeOrigin, STRANDCUE_WEBSITE_TRANSPORT_HTTPS: secureOrigin },
        }).catch(error => error as { code: number; stdout: string });
        expect(failure).toMatchObject({ code: 1 });
        expect(failure.stdout).toMatch(/WEBSITE-TRANSPORT-HOLD/);
      });
    });
    const bad = await run(process.execPath, ['scripts/check-website-transport.ts'], {
      env: { ...process.env, STRANDCUE_WEBSITE_TRANSPORT_HTTPS: 'https://user:secret@strandcue.co.za/?token=private' },
    }).catch(error => error as { code: number; stdout: string; stderr: string });
    expect(bad).toMatchObject({ code: 1, stdout: '' });
    expect(bad.stderr).toContain('WEBSITE-TRANSPORT-HOLD: Invalid origin.');
    expect(bad.stderr).not.toMatch(/secret|token|private/);
  });
});
