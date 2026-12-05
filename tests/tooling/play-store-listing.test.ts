import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const listingPath = resolve(repositoryRoot, 'docs/product/play-store-listing.md');
const matrixPath = resolve(repositoryRoot, 'docs/product/full-product-capability-matrix.md');
const appJsonPath = resolve(repositoryRoot, 'apps/mobile/app.json');

const requirementIdPattern = /\b[A-Z]{2}-\d{2}\b/;
const draftStatus = '**Status:** Draft — not ready for submission';
const readyStatus = '**Status:** Ready for submission';
const reviewedProductClaim = /it uses reviewed product information/i;

const forbiddenClaims = ['fixes', 'repairs', 'regrows', 'heals', 'restores', 'strengthens',
  'guarantee', 'cures', 'buy', 'purchase', 'shop', 'damaged hair', 'unhealthy', 'neglected',
  'diagnose your', 'prescribes'];

const negationPrefixes = ['no ', 'not ', 'never ', 'without '];
const negationFollowers = ['nothing', 'none', 'nobody'];

interface ClaimRow {
  claim: string;
  requirement: string;
  status: string;
  support: string;
}

interface MatrixRow {
  key: string;
  status: string;
}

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

function requirementIds(text: string): string[] {
  return [...text.matchAll(new RegExp(requirementIdPattern.source, 'g'))].map((match) => match[0]);
}

function readMatrixRows(): MatrixRow[] {
  return readFileSync(matrixPath, 'utf8')
    .split(/\r?\n/)
    .filter((line) => line.startsWith('|'))
    .map((line) => line.split('|').map((cell) => cell.trim()))
    .filter((cells) => cells.length > 2 && cells[1] !== '' && !/^-+$/.test(cells[1]))
    .filter((cells) => requirementIdPattern.test(cells[1]))
    .map((cells) => ({ key: cells[1], status: cells[2] }));
}

function readClaimRows(listing: string): ClaimRow[] {
  const start = listing.indexOf('## Claim verification');
  const end = listing.indexOf('## Submission gate');
  expect(start, 'missing claim-verification section').toBeGreaterThan(-1);
  expect(end, 'missing submission gate section').toBeGreaterThan(start);
  return listing.slice(start, end)
    .split(/\r?\n/)
    .filter((line) => line.trim().startsWith('|'))
    .map((line) => line.split('|').map((cell) => cell.trim()))
    .filter((cells) => cells.length > 4 && cells[1] !== '' && !/^-+$/.test(cells[1]) && cells[1] !== 'Claim')
    .map((cells) => ({ claim: cells[1], requirement: cells[2], status: cells[3], support: cells[4] }));
}

function reviewedProductRow(listing: string): ClaimRow | undefined {
  return readClaimRows(listing).find((candidate) => reviewedProductClaim.test(candidate.claim));
}

function claimedStatuses(row: ClaimRow, groupCount: number): string[] {
  const claimed = row.status.split('/').map((value) => value.trim()).filter(Boolean);
  if (claimed.length === 1) {
    return groupCount === 0 ? [] : new Array<string>(groupCount).fill(claimed[0]);
  }
  if (claimed.length === groupCount) {
    return claimed;
  }
  return [];
}

function claimTermIndexes(text: string, term: string): number[] {
  const indexes: number[] = [];
  let from = 0;
  for (;;) {
    const index = text.indexOf(term, from);
    if (index === -1) {
      break;
    }
    const startsWord = index === 0 || !/[a-z0-9]/.test(text.charAt(index - 1));
    if (startsWord) {
      indexes.push(index);
    }
    from = index + 1;
  }
  return indexes;
}

function isNegatedClaim(text: string, index: number, term: string): boolean {
  const before = text.slice(0, index);
  if (negationPrefixes.some((prefix) => before.endsWith(prefix))) {
    return true;
  }
  const follower = /^\w*\s*([a-z]+)/.exec(text.slice(index + term.length))?.[1]?.toLowerCase() ?? '';
  return negationFollowers.includes(follower);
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
    const listing = readListing();
    const parts: [string, string][] = [
      ['short description', section(listing, 'Short description', 'Full description')],
      ['full description', section(listing, 'Full description', 'Claim verification')],
    ];
    for (const [name, part] of parts) {
      const text = part.toLowerCase();
      for (const term of forbiddenClaims) {
        for (const index of claimTermIndexes(text, term)) {
          expect(isNegatedClaim(text, index, term),
            `forbidden claim in the ${name}: ${term}`).toBe(true);
        }
      }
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
    if (listing.includes(readyStatus)) {
      expect(table, 'a Ready listing must have no unsupported claim').not.toMatch(/Not supported/);
    }
  });

  it('resolves every claim row against the capability matrix', () => {
    const matrixRows = readMatrixRows();
    expect(matrixRows.length, 'the capability matrix has no requirement rows').toBeGreaterThan(0);
    const rows = readClaimRows(readListing());
    expect(rows.length, 'the claim-verification table has no data rows').toBeGreaterThan(0);

    for (const row of rows) {
      const groups = row.requirement.split(',').map((group) => group.trim()).filter(Boolean);
      expect(groups.length, `claim row has no requirement reference: ${row.claim}`).toBeGreaterThan(0);
      for (const group of groups) {
        expect(requirementIds(group).length, `claim row references no requirement id: ${row.claim}`).toBeGreaterThan(0);
      }

      const claimed = row.status.split('/').map((value) => value.trim()).filter(Boolean);
      expect(claimed.length, `claim row has no matrix status: ${row.claim}`).toBeGreaterThan(0);
      const expected = claimedStatuses(row, groups.length);
      expect(expected.length,
        `claim row has ${groups.length} requirement reference(s) but ${claimed.length} status value(s): ${row.claim}`)
        .toBe(groups.length);

      groups.forEach((group, index) => {
        for (const id of requirementIds(group)) {
          const matching = matrixRows.filter((matrixRow) => matrixRow.key.includes(id));
          expect(matching.length, `requirement ${id} is not in the capability matrix: ${row.claim}`).toBeGreaterThan(0);
          const matrixStatuses = [...new Set(matching.map((matrixRow) => matrixRow.status))];
          expect(matrixStatuses, `the matrix rows for ${id} disagree on status`).toHaveLength(1);
          expect(matrixStatuses[0], `requirement ${id} status does not match the matrix: ${row.claim}`)
            .toBe(expected[index]);
        }
      });
    }
  });

  it('keeps the reviewed-product claim row in the table in every state', () => {
    const listing = readListing();
    const row = reviewedProductRow(listing);
    expect(row, 'the claim table must name the reviewed-product-information claim').toBeDefined();
    expect(row?.support ?? '', 'the reviewed-product claim must record a supported-today answer').not.toBe('');
  });

  it('marks the reviewed-product claim as not supported while the listing is a draft', () => {
    const listing = readListing();
    if (!listing.includes(draftStatus)) {
      return;
    }
    const row = reviewedProductRow(listing);
    expect(row, 'the draft listing must name the unsupported reviewed-product claim').toBeDefined();
    expect(row?.support ?? '', 'the unsupported reviewed-product claim must be marked not supported')
      .toMatch(/not supported/i);
  });

  it('marks the reviewed-product claim as supported once the listing is ready', () => {
    const listing = readListing();
    if (!listing.includes(readyStatus)) {
      return;
    }
    const row = reviewedProductRow(listing);
    expect(row, 'a Ready listing must keep the reviewed-product claim row').toBeDefined();
    expect(row?.support ?? '', 'a Ready listing must mark the reviewed-product claim as supported')
      .toMatch(/^yes/i);
  });

  it('does not wire the short description into app.json while the listing is a draft', () => {
    const listing = readListing();
    if (!listing.includes(draftStatus)) {
      return;
    }
    const short = section(listing, 'Short description', 'Full description');
    const appJson = readFileSync(appJsonPath, 'utf8');
    expect(appJson, 'the short description must not be wired into app.json before submission')
      .not.toContain(short);
  });
});
