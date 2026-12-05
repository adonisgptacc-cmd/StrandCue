import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const listingPath = resolve('docs/product/play-store-listing.md');

function readListing(): string {
  return readFileSync(listingPath, 'utf8');
}

function section(listing: string, heading: string, next: string): string {
  const start = listing.indexOf(`## ${heading}`);
  const end = listing.indexOf(`## ${next}`);
  expect(start, `missing section: ${heading}`).toBeGreaterThan(-1);
  expect(end, `missing section: ${next}`).toBeGreaterThan(start);
  return listing.slice(start + heading.length + 3, end).trim();
}

describe('Play Store listing artefact', () => {
  it('keeps the short description within the store limit', () => {
    const listing = readListing();
    const short = section(listing, 'Short description', 'Full description');
    expect(short.length).toBeGreaterThan(0);
    expect(short.length).toBeLessThanOrEqual(80);
  });

  it('keeps the full description within the store limit', () => {
    const listing = readListing();
    const full = section(listing, 'Full description', 'Claim verification');
    expect(full.length).toBeGreaterThan(0);
    expect(full.length).toBeLessThanOrEqual(4000);
  });

  it('keeps the three approved listing blocks', () => {
    const full = section(readListing(), 'Full description', 'Claim verification');
    for (const block of ['WHAT STRANDCUE KNOWS', 'WHAT IT DOES FOR YOU', 'BUILT DIFFERENTLY']) {
      expect(full, `missing listing block: ${block}`).toContain(block);
    }
  });

  it('makes no efficacy, diagnosis, purchase or shame claim', () => {
    const full = section(readListing(), 'Full description', 'Claim verification').toLowerCase();
    for (const forbidden of ['fixes ', 'repairs ', 'regrows ', 'heals ', 'restores ', 'strengthens ',
      'guarantee', 'cures ', 'buy ', 'purchase ', 'shop ', 'damaged hair', 'unhealthy', 'neglected',
      'diagnose your', 'prescribes']) {
      expect(full, `forbidden claim in the listing: ${forbidden}`).not.toContain(forbidden);
    }
  });

  it('verifies every present-tense claim against the capability matrix', () => {
    const listing = readListing();
    const start = listing.indexOf('## Claim verification');
    const end = listing.indexOf('## Submission gate');
    expect(start, 'missing claim-verification section').toBeGreaterThan(-1);
    expect(end, 'missing submission gate section').toBeGreaterThan(start);
    const table = listing.slice(start, end);
    expect(table, 'missing claim-verification table').toContain('| Claim | Requirement | Matrix status | Supported today |');
    expect(table, 'claim-verification table has no requirement IDs').toMatch(/\b(HP|SH|TL|TD|TR|CC|EV|SF|PV|ID|EN)-\d/);
    expect(listing).toMatch(/\*\*Status:\*\* (Draft — not ready for submission|Ready for submission)/);
    if (listing.includes('**Status:** Ready for submission')) {
      expect(table, 'a Ready listing must have no unsupported claim').not.toMatch(/Not supported/);
    }
  });
});
