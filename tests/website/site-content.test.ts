import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { findForbiddenClaims, findOutrightBannedPhrases } from '../helpers/forbidden-claims';
import { normalizeLineEndings } from '../helpers/normalize-line-endings';

const publicDirectory = resolve('website/public');
const pages = [
  { route: '/', file: 'index.html' },
  { route: '/privacy', file: 'privacy/index.html' },
  { route: '/delete-account', file: 'delete-account/index.html' },
  { route: '/support', file: 'support/index.html' },
  { route: '/terms', file: 'terms/index.html' },
] as const;

/** Every static page the site serves, the branded 404 included. */
const sweepPages: readonly { route: string; file: string }[] = [
  ...pages,
  { route: '/404', file: '404.html' },
];

/**
 * The one non-claim use of a forbidden word, per route.
 *
 * The privacy notice and the delete-account page both describe a **data**
 * restore: a restricted deletion record that stops deleted records from coming
 * back. The sweep matches the word, not the sense, so it reads "restore" in
 * those two sentences as a promise to restore hair. The exemption is narrow:
 * the term `restore`, inside a clause that says "records from returning after a
 * restore", on those two routes only. Any other term, and any other use of
 * `restore`, still fails the sweep — and if that copy is ever reworded so the
 * exemption no longer applies, the sweep fails loudly instead of quietly
 * keeping a hole.
 */
const nonClaimUses: Readonly<Record<string, readonly RegExp[]>> = {
  '/privacy': [/records from returning after a restore/],
  '/delete-account': [/records from returning after a restore/],
};

function readPage(file: string): string {
  return normalizeLineEndings(readFileSync(resolve(publicDirectory, file), 'utf8'));
}

interface StructuredDataNode {
  '@type': string;
  '@id'?: string;
  [key: string]: unknown;
}

/** The one structured data block a page must carry, as a schema.org graph. */
function readStructuredData(html: string): StructuredDataNode[] {
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map(match => match[1]);
  expect(blocks, 'the page must carry exactly one structured data block').toHaveLength(1);
  const parsed = JSON.parse(blocks[0]) as { '@graph': StructuredDataNode[] };
  expect(Array.isArray(parsed['@graph']), 'structured data must use an @graph').toBe(true);
  return parsed['@graph'];
}

describe('public website content', () => {
  it('defines every canonical route', () => {
    for (const page of pages) {
      expect(existsSync(resolve(publicDirectory, page.file)), page.route).toBe(true);
    }
    expect(existsSync(resolve(publicDirectory, '404.html')), 'branded 404 route').toBe(true);
  });

  it('provides the shared public assets', () => {
    for (const asset of ['styles.css', 'brand/favicon.png', 'brand/apple-touch-icon.png',
      'brand/strandcue-mark.png', 'brand/strandcue-social.png', 'robots.txt', 'sitemap.xml', '_headers']) {
      expect(existsSync(resolve(publicDirectory, asset)), `missing public asset: ${asset}`).toBe(true);
    }
  });

  it('presents the complete person-first StrandCue loop', () => {
    const home = readPage('index.html');
    expect(home).toContain('strandcue');
    expect(home).toContain('Your hair. Your products. Your next best step.');
    expect(home).toContain('id="how-it-works"');
    const loop = home.match(/<ol class="journey-loop">([\s\S]*?)<\/ol>/)?.[1] ?? '';
    for (const stage of ['Know your hair', 'Add what you own', 'Tell us about today',
      'Review your routine', 'Record what happened', 'Notice what works for you']) {
      expect(loop, `missing StrandCue stage: ${stage}`).toContain(stage);
    }
    for (const principle of ['Person first', 'Owned first', 'Unknown is valid', 'Exact reviewed facts', 'Honest personal observations']) {
      expect(home, `missing product principle: ${principle}`).toContain(principle);
    }
  });

  it('speaks to real hair situations and names the next step', () => {
    const home = readPage('index.html');
    expect(home).toContain('Your hair has a story — the colour, the salon visits, the heat, the products, the changes. StrandCue remembers all of it, so you can decide what to do next — and why.');
    expect(home).not.toContain('StrandCue is becoming a private, evidence-aware hair-care companion');
    expect(home).toContain('id="hair-life"');
    expect(home).toContain('Real hair, real situations');
    expect(home).toContain('For hair that has been through it.');
    expect(home).toContain('Colour changes, relaxers, braids, salon visits, heat every week.');
  });

  it('renders every hair-life situation as an article with a heading', () => {
    const home = readPage('index.html');
    const cardTitles = ['Colour and growing out', 'Relaxers, braids and salon visits', 'Heat and styling',
      'What you already own', 'Your hair, over time'];
    const cards = [...home.matchAll(/<article class="hair-life-card">([\s\S]*?)<\/article>/g)]
      .map(match => match[1]);
    expect(cards, 'the hair-life grid must hold five hair-life cards').toHaveLength(cardTitles.length);
    for (const title of cardTitles) {
      const card = cards.find(body => body.includes(`<h3>${title}</h3>`));
      expect(card, `hair-life card must be an article with that heading: ${title}`).toBeDefined();
    }
  });

  it('keeps every page free of efficacy, diagnosis and purchase claims', () => {
    for (const page of sweepPages) {
      const html = readPage(page.file);
      const exemptions = nonClaimUses[page.route] ?? [];
      const claims = findForbiddenClaims(html).filter(hit =>
        hit.term !== 'restore' || !exemptions.some(pattern => pattern.test(hit.clause)));
      expect(claims.map(hit => `${hit.term} in "${hit.clause.trim()}"`),
        `forbidden claim on ${page.route}`).toEqual([]);
      const banned = findOutrightBannedPhrases(html);
      expect(banned.map(hit => hit.phrase), `banned vocabulary on ${page.route}`).toEqual([]);
    }
  });

  it('separates available, in-development and planned capabilities', () => {
    const home = readPage('index.html');
    expect(home).toContain('id="status"');
    expect(home).toContain('Available in the technical alpha');
    expect(home).toContain('In development');
    expect(home).toContain('Planned after the core loop');
    for (const available of ['Structured Hair Passport', 'My Shelf and My Tools foundations', 'Export and account deletion foundations']) {
      expect(home, `missing alpha capability: ${available}`).toContain(available);
    }
    const development = home.split('<h3>In development</h3>')[1]?.split('</article>')[0];
    const later = home.split('<h3>Planned after the core loop</h3>')[1]?.split('</article>')[0];
    for (const developing of ['Condition-aware Today check-in', 'Explainable routine preview and execution', 'Cue Checks', 'Weather context', 'Routine Audit']) {
      expect(development, `missing in-development capability: ${developing}`).toContain(developing);
    }
    for (const planned of ['Private progress photos', 'Barcode and label-assisted product discovery', 'Travel context', 'Product comparison']) {
      expect(later, `missing planned capability: ${planned}`).toContain(planned);
    }
  });

  it('states the release, cosmetic, photo and personal-observation boundaries', () => {
    const home = readPage('index.html');
    expect(home).toContain('Technical alpha');
    expect(home).toMatch(/Google Play[^<]*not yet available/i);
    expect(home).not.toMatch(/href="[^"\s]*play\.google\.com/i);
    expect(home).toContain('does not diagnose');
    expect(home).toContain('does not prescribe');
    expect(home).toMatch(/photos[^.]*private progress[^.]*not[^.]*diagnosis/i);
    expect(home).toMatch(/Cue Checks[^.]*observations[^.]*do not prove/i);
    expect(home).toContain('no analytics, advertising, or cookies');
    expect(home).toContain('The waitlist form collects your email address');
    expect(home).not.toContain('contact forms');
    expect(home).toContain('Request an export in the app');
    expect(home).toContain('href="/support#export"');
  });

  it('carries the waitlist form on the homepage', () => {
    const home = readPage('index.html');
    expect(home).toContain('id="waitlist"');
    expect(home).toMatch(/<form\b[^>]*method="post"[^>]*action="\/waitlist"/);
    expect(home).toMatch(/<input\b[^>]*name="email"[^>]*type="email"[^>]*required/);
    expect(home).toMatch(/<input\b[^>]*name="consent_email"[^>]*type="checkbox"[^>]*value="yes"[^>]*required/);
    expect(home).not.toMatch(/<input\b[^>]*name="consent_email"[^>]*checked/i);
    expect(home).toMatch(/<select\b[^>]*name="source"/);
    expect(home).toMatch(/<input\b[^>]*name="company"[^>]*tabindex="-1"/);
    expect(home).toContain('href="/privacy#waitlist"');
    expect(home).toContain('Email me when StrandCue is ready to test');
    expect(home).not.toMatch(/<input\b[^>]*name="name"/i);
    expect(home, 'the honeypot must be hidden from assistive technology').toMatch(/<div\b[^>]*class="honeypot"[^>]*aria-hidden="true"/);
    expect(home, 'no free-text field may be added').not.toMatch(/<textarea\b/i);
    expect(home, 'no phone field may be added').not.toMatch(/type="tel"/i);
    expect(home, 'no identity field may be added').not.toMatch(/name="(?:phone|mobile|fullname|firstname|lastname)"/i);
    const css = readFileSync(resolve(publicDirectory, 'styles.css'), 'utf8');
    const honeypotRule = css.match(/\.honeypot\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(honeypotRule, 'the honeypot must be positioned off-screen, not display:none').toContain('position: absolute');
    expect(honeypotRule).not.toContain('display: none');
    for (const option of ['instagram', 'tiktok', 'facebook', 'whatsapp', 'google', 'friend', 'other']) {
      expect(home, `missing waitlist source option: ${option}`).toContain(`value="${option}"`);
    }
  });

  it('uses the app visual tokens', () => {
    const cssPath = resolve(publicDirectory, 'styles.css');
    expect(existsSync(cssPath), 'missing shared stylesheet').toBe(true);
    const css = readFileSync(cssPath, 'utf8');
    for (const colour of ['#FDF2E6', '#2C172A', '#E8EDDF', '#63295E', '#F37368', '#8C2F39']) {
      expect(css.toUpperCase()).toContain(colour);
    }
    expect(css, 'line token must match the app palette').toMatch(/--line:\s*#DDCEDA\s*;/i);
    expect(readPage('index.html')).toMatch(/<link\b[^>]*href="\/styles\.css"/);
    expect(existsSync(resolve(publicDirectory, 'brand/favicon.png'))).toBe(true);
    expect(readPage('index.html')).toMatch(/<link\b[^>]*rel="icon"[^>]*href="\/brand\/favicon\.png"/);
  });

  it('provides complete navigation without JavaScript', () => {
    for (const file of ['index.html', '404.html']) {
      const html = readPage(file);
      const header = html.match(/<header\b[^>]*>[\s\S]*?<\/header>/)?.[0] ?? '';
      const footer = html.match(/<footer\b[^>]*>[\s\S]*?<\/footer>/)?.[0] ?? '';
      for (const route of ['/', '/privacy', '/delete-account', '/support', '/terms']) {
        expect(header, `missing header link ${route} on ${file}`).toContain(`href="${route}"`);
        expect(footer, `missing footer link ${route} on ${file}`).toContain(`href="${route}"`);
      }
      expect(html).not.toMatch(/<script\b(?![^>]*type="application\/ld\+json")/i);
      // The one permitted script element is a JSON-LD data block: it is never executed
      // and it loads nothing, so the site still works with no JavaScript at all.
      const scriptElements = [...html.matchAll(/<script\b([^>]*)>/gi)].map(match => match[1]);
      for (const attributes of scriptElements) {
        expect(attributes, 'the only permitted script is a JSON-LD data block')
          .toMatch(/type="application\/ld\+json"/i);
        expect(attributes, 'no script may load an external resource').not.toMatch(/\bsrc\s*=/i);
      }
    }
    expect(readPage('index.html')).toMatch(/<a\b[^>]*href="\/"[^>]*aria-current="page"/);
  });

  it('marks Play availability honestly', () => {
    const home = readPage('index.html');
    expect(home).toContain('Google Play');
    expect(home).toMatch(/not yet available/i);
    expect(home).not.toMatch(/href="[^"\s]*play\.google\.com/i);
    // The only button on the page is the waitlist submit. No button may imply
    // that the app is available to download.
    expect(home).not.toMatch(/<button\b[^>]*>[^<]*(?:Play|Download|Install|Get it)[^<]*<\/button>/i);
  });

  it('supports keyboard and reduced-motion users', () => {
    for (const file of ['index.html', '404.html']) {
      const html = readPage(file);
      expect(html).toMatch(/<a\b[^>]*class="skip-link"[^>]*href="#main-content"/);
      expect(html).toMatch(/<main\b[^>]*id="main-content"/);
    }
    const cssPath = resolve(publicDirectory, 'styles.css');
    expect(existsSync(cssPath), 'missing keyboard and motion styles').toBe(true);
    const css = readFileSync(cssPath, 'utf8');
    expect(css).toContain(':focus-visible');
    // The waitlist form adds focusable controls that are neither anchors nor
    // tabindex elements, so the focus rule has to name them explicitly. Without
    // this they fall back to the browser default ring.
    const focusSelectors = css.match(/([^{}]*:focus-visible[^{}]*)\{/)?.[1] ?? '';
    for (const control of ['input', 'select', 'button']) {
      expect(focusSelectors, `the focus rule must cover the ${control} control`).toContain(`${control}:focus-visible`);
    }
    expect(css).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)/);
    expect(css).toMatch(/min-height:\s*44px/);
    expect(css).toMatch(/min-width:\s*44px/);
  });

  it('renders a useful 404', () => {
    const html = readPage('404.html');
    expect(html).toContain('strandcue');
    expect(html).toContain('Page not found');
    const main = html.match(/<main\b[^>]*>[\s\S]*?<\/main>/)?.[0] ?? '';
    expect(main).toMatch(/href="\/"[^>]*>[^<]*Home/i);
    expect(main).toMatch(/href="\/support"[^>]*>[^<]*Support/i);
    expect(html).toMatch(/<meta\b[^>]*name="robots"[^>]*content="noindex"/);
  });

  it('identifies the operator and contact consistently', () => {
    const effectiveDates: Readonly<Record<string, string>> = {
      '/privacy': '26 December 2026',
      '/delete-account': '26 December 2026',
      '/support': '8 October 2026',
      '/terms': '8 October 2026',
    };
    for (const page of pages) {
      const html = readPage(page.file);
      expect(html, `missing operator on ${page.route}`).toContain('Common Sense Inc.');
      expect(html, `missing support contact on ${page.route}`).toContain('support@strandcue.co.za');
      if (page.route !== '/') {
        // A missing map entry must fail the test, not silently switch the
        // check off: `toContain('')` always passes, so the old fallback turned
        // an absent date into a no-op.
        const effectiveDate = effectiveDates[page.route] ?? '';
        expect(effectiveDate, `no effective date is recorded for ${page.route}`).not.toBe('');
        expect(html, `missing effective date on ${page.route}`).toContain(effectiveDate);
        expect(html).toContain(`href="${page.route}" aria-current="page"`);
        expect(html).toContain('aria-label="On this page"');
        expect(html).toContain('href="#main-content"');
      }
    }
  });

  it('provides a safe deletion request path', () => {
    const deletion = readPage('delete-account/index.html');
    expect(deletion, 'missing in-app deletion instructions').toContain('Settings → Account → Delete account');
    expect(deletion, 'missing email fallback').toContain('mailto:privacy@strandcue.co.za?subject=');
    expect(deletion.toLowerCase(), 'missing credential warning').toContain('password');
    for (const category of ['Hair Passport', 'services', 'activities', 'shelf', 'tools', 'history', 'Auth identity']) {
      expect(deletion).toContain(category);
    }
    expect(deletion).toContain('Non-personal catalogue facts remain');
    expect(deletion).toContain('email address associated with your account');
    expect(deletion).toContain('verify that the account belongs to you');
    expect(deletion).toContain('This website does not delete accounts');
    for (const credential of ['recovery code', 'access token', 'exported record']) expect(deletion).toContain(credential);
    const emailLinks = [...deletion.matchAll(/href="(mailto:[^"]+)"/g)].map(match => match[1]);
    expect(emailLinks).toContain('mailto:privacy@strandcue.co.za?subject=StrandCue%20account%20deletion%20request');
    expect(emailLinks.every(link => link === 'mailto:support@strandcue.co.za'
      || link === 'mailto:privacy@strandcue.co.za?subject=StrandCue%20account%20deletion%20request')).toBe(true);
  });

  it('states the 30-day cancellation window wherever deletion is explained', () => {
    for (const file of ['delete-account/index.html', 'privacy/index.html']) {
      expect(readPage(file), `missing cancellation window on ${file}`).toContain('cancel the request for 30 days');
    }
  });

  it('describes only verified privacy behavior', () => {
    const privacy = readPage('privacy/index.html');
    for (const fact of ['Account details', 'Hair records', 'Operational and security records', 'Support correspondence',
      'Supabase', 'authentication and database', 'Cloudflare', 'website', 'account deletion',
      'JSON', 'CSV', '24 hours', '7 days', 'correction', 'username', 'deletion reason']) {
      expect(privacy, `missing privacy fact: ${fact}`).toContain(fact);
    }
    expect(privacy).toContain('no analytics, advertising, or cookies');
    expect(privacy).not.toContain('contact forms');
    expect(privacy).not.toMatch(/GDPR.compliant|POPIA.compliant|end.to.end encrypt|stored only in|delete.{0,20}within \d+|guarantee/i);
  });

  it('describes the waitlist truthfully', () => {
    const privacy = readPage('privacy/index.html');
    expect(privacy).toContain('id="waitlist"');
    expect(privacy).toContain('href="#waitlist"');
    expect(privacy).toContain('your email address');
    expect(privacy).toContain('We do not collect your name, your IP address, or any device information');
    expect(privacy).toContain('Cloudflare D1 database');
    expect(privacy).toContain('until 12 months after the technical alpha closes');
    expect(privacy).toContain('Information Regulator');
    expect(privacy).not.toMatch(/POPIA.compliant|POPIA compliant/i);
    // Each of the waitlist's own disclosures was deletable while the whole
    // suite stayed green. They are the notice's promise to the reader, so each
    // one is now pinned here.
    expect(privacy, 'the website paragraph must say the waitlist form asks for details')
      .toContain('The waitlist form is the one place this site asks for your details.');
    expect(privacy, 'the provider paragraph must name the waitlist database')
      .toContain('and the waitlist database');
    expect(privacy, 'the provider paragraph must say what the waitlist holds')
      .toContain('The waitlist holds an email address and a consent record.');
    expect(privacy, 'the notice must name who reads a waitlist entry')
      .toContain('Common Sense Inc. is the only party that reads them.');
    // The waitlist section is a labelled section with a heading, exactly like
    // every other policy section, so assistive technology can find and name it.
    expect(privacy, 'the waitlist must be a labelled section, not a bare container')
      .toContain('<section id="waitlist" aria-labelledby="waitlist-title">');
    expect(privacy, 'the waitlist section must carry a labelled heading')
      .toContain('<h2 id="waitlist-title">The waitlist</h2>');
  });

  it('covers the support journeys', () => {
    const support = readPage('support/index.html');
    for (const topic of ['Sign-in', 'Email confirmation', 'Password recovery', 'Export', 'Account deletion', 'Security or privacy']) {
      expect(support).toContain(topic);
    }
    expect(support).toContain('href="/delete-account"');
    expect(support).toContain('href="/privacy"');
    expect(support).toContain('Never send your password');
    expect(support).toContain('If the confirmation email is missing or its link cannot be used, contact support');
  });

  it('states the cosmetic-record terms boundary', () => {
    const terms = readPage('terms/index.html');
    for (const boundary of ['adults', 'lawful', 'does not diagnose', 'does not prescribe',
      'other users', 'disrupt', 'responsible', 'intellectual property', 'unavailable']) {
      expect(terms).toContain(boundary);
    }
    expect(terms).not.toMatch(/governing law|liability.{0,20}(cap|limit)|registered (office|number)|warrant/i);
  });

  it('supplies canonical page metadata', () => {
    for (const page of pages) {
      const html = readPage(page.file);
      const canonical = `https://strandcue.co.za${page.route === '/' ? '/' : page.route}`;
      expect(html, `missing canonical URL for ${page.route}`).toMatch(
        new RegExp(`<link\\b[^>]*rel=["']canonical["'][^>]*href=["']${canonical.replaceAll('.', '\\.')}["']`, 'i'),
      );
      expect(html, `missing description on ${page.route}`).toMatch(/<meta\b[^>]*name=["']description["'][^>]*content=["'][^"']+["']/i);
    }
  });

  it('uses unique canonical metadata', () => {
    const titles: string[] = [];
    const descriptions: string[] = [];
    for (const page of pages) {
      const html = readPage(page.file);
      const title = html.match(/<title>([^<]+)<\/title>/)?.[1];
      const description = html.match(/<meta name="description" content="([^"]+)"/)?.[1];
      const canonical = `https://strandcue.co.za${page.route}`;
      expect(title).toBeTruthy();
      expect(description).toBeTruthy();
      expect(html).toContain(`<meta property="og:title" content="${title}"`);
      expect(html).toContain(`<meta property="og:description" content="${description}"`);
      expect(html).toContain(`<meta property="og:url" content="${canonical}"`);
      expect(html).toContain(`<link rel="canonical" href="${canonical}"`);
      expect(html).toContain('href="/styles.css"');
      expect(html).toContain('href="/brand/favicon.png"');
      expect(html).toContain('<meta property="og:image" content="https://strandcue.co.za/brand/strandcue-social.png">');
      expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
      titles.push(title!);
      descriptions.push(description!);
    }
    expect(new Set(titles).size).toBe(5);
    expect(new Set(descriptions).size).toBe(5);
  });

  it('includes the visible brand caption in each accessible home link', () => {
    for (const file of [...pages.map(page => page.file), '404.html']) {
      const links = [...readPage(file).matchAll(/<a class="brand-lockup"[^>]+>/g)].map(match => match[0]);
      expect(links).toHaveLength(2);
      expect(links.every(link => link.includes('aria-label="StrandCue — Your hair record — home"'))).toBe(true);
      expect(readPage(file).match(/class="brand-mark"/g)).toHaveLength(2);
    }
  });

  it('publishes only canonical sitemap routes', () => {
    expect(existsSync(resolve(publicDirectory, 'sitemap.xml'))).toBe(true);
    const sitemap = readPage('sitemap.xml');
    expect(sitemap).toContain('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"');
    expect([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1])).toEqual([
      'https://strandcue.co.za/', 'https://strandcue.co.za/privacy',
      'https://strandcue.co.za/delete-account', 'https://strandcue.co.za/support',
      'https://strandcue.co.za/terms',
    ]);
    expect(readPage('robots.txt')).toBe('User-agent: *\nAllow: /\nSitemap: https://strandcue.co.za/sitemap.xml\n');
  });

  it('gives every sitemap entry a real lastmod date', () => {
    const sitemap = readPage('sitemap.xml');
    const entries = [...sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(match => match[1]);
    expect(entries).toHaveLength(5);
    const lastModified = entries.map(entry => entry.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1] ?? '');
    for (const value of lastModified) {
      expect(value, 'every sitemap entry must carry a lastmod date').toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    for (const value of lastModified) {
      expect(Date.parse(value), 'a lastmod date must never be in the future')
        .toBeLessThanOrEqual(Date.parse(today));
    }
    expect(lastModified, 'the sitemap lastmod dates must match the pinned set').toEqual([
      '2026-12-06', '2026-12-06', '2026-12-06', '2026-12-06', '2026-12-06',
    ]);
  });

  it('publishes structured data that describes the product without over-claiming', () => {
    for (const page of pages) {
      const graph = readStructuredData(readPage(page.file));
      const types = graph.map(node => node['@type']);
      for (const required of ['Organization', 'WebSite', 'WebPage']) {
        expect(types, `structured data on ${page.route} must declare ${required}`).toContain(required);
      }
      expect(types.includes('SoftwareApplication'),
        'the app is declared once, on the home page only').toBe(page.route === '/');

      const organization = graph.find(node => node['@type'] === 'Organization');
      expect(organization?.['name']).toBe('Common Sense Inc.');

      // The app is in technical alpha and is in no store. It has no rating, no review,
      // no price and no download, and none of those may be claimed here.
      for (const node of graph) {
        for (const forbidden of ['aggregateRating', 'review', 'offers', 'installUrl', 'downloadUrl']) {
          expect(Object.keys(node), `structured data on ${page.route} must not claim ${forbidden}`)
            .not.toContain(forbidden);
        }
      }

      const app = graph.find(node => node['@type'] === 'SoftwareApplication');
      if (app) {
        expect(app['operatingSystem']).toBe('Android');
        expect(app['applicationCategory']).toBe('LifestyleApplication');
        expect(app['publisher']).toEqual({ '@id': 'https://strandcue.co.za/#organization' });
      }
    }
  });
});
