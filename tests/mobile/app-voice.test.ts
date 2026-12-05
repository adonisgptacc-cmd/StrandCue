import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

const source = (path: string) => readFile(path, 'utf8');

describe('app framing copy', () => {
  it('states the benefit before the boundary on the sign-in screen', async () => {
    const auth = await source('apps/mobile/src/auth.tsx');
    expect(auth).toContain('YOUR HAIR. YOUR PRODUCTS. YOUR NEXT BEST STEP.');
    expect(auth).toContain('Your hair’s story,');
    expect(auth).toContain('and what to do next.');
    expect(auth).toContain('Colour, salon visits, heat, the products you own — all of it kept straight, all of it yours. Start wherever you are.');
    expect(auth).toContain('Start your hair record');
    expect(auth).not.toContain('A LITTLE MORE UNDERSTANDING');
    expect(auth).not.toContain('as you know it');
    expect(auth).not.toContain('Begin your hair record');
  });

  it('carries the new framing on the no-backend development placeholder', async () => {
    const placeholder = await source('apps/mobile/app/index.tsx');
    expect(placeholder).toContain('Your hair’s story,');
    expect(placeholder).toContain('and what to do next.');
    expect(placeholder).not.toContain('as you know it');
  });

  it('names hair sections in the shell and stops repeating the boundary on every screen', async () => {
    const records = await source('apps/mobile/src/records.tsx');
    expect(records).toContain('Your colour & treatments');
    expect(records).toContain('Your treatment plans');
    expect(records).toContain('Your hair record, not a diagnosis.');
    expect(records).not.toContain('Your chemical services');
    expect(records).not.toContain('Your treatment programmes');
    expect(records).not.toContain('StrandCue records cosmetic hair-care information.');
  });

  it('drops the stale no-recommendations sentence from the activity log', async () => {
    const activities = await source('apps/mobile/src/activities.tsx');
    expect(activities).toContain('Every wash, styling session and other activity you have recorded.');
    expect(activities).not.toContain('No recommendations are generated');

    const editor = await source('apps/mobile/src/activity-editor.tsx');
    expect(editor).toContain('Record a wash, styling session or other activity.');
    expect(editor).not.toContain('No recommendations are generated');
  });
});
