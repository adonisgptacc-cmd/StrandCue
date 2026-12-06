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

  it('keeps the private commitment in the trust layer of the sign-in screen', async () => {
    const auth = await source('apps/mobile/src/auth.tsx');
    const boundaryLine = /For adults in South Africa\.[^<]*/.exec(auth)?.[0] ?? '';
    expect(boundaryLine, 'the sign-in screen must state its boundary').toBe(
      'For adults in South Africa. A private cosmetic hair-care record, without diagnosis or medical advice.',
    );
    expect(boundaryLine.toLowerCase(), 'the boundary line must carry the private commitment').toContain('private');

    const promiseLayer = [
      'YOUR HAIR. YOUR PRODUCTS. YOUR NEXT BEST STEP.',
      'Your hair’s story,',
      'and what to do next.',
      'Colour, salon visits, heat, the products you own — all of it kept straight, all of it yours. Start wherever you are.',
    ];
    for (const line of promiseLayer) {
      expect(auth, `the promise layer must stay unchanged: ${line}`).toContain(line);
      expect(line.toLowerCase(),
        'the privacy qualifier belongs to the trust layer, not the promise layer').not.toContain('private');
    }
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

  it('names the My Hair destination the same way everywhere the user reads it', async () => {
    const guidanceCopy = await source('apps/mobile/src/guidance/guidance-copy.ts');
    expect(guidanceCopy).toContain("services: 'your colour & treatments'");
    expect(guidanceCopy).toContain("label: 'Review your colour & treatments'");
    expect(guidanceCopy).toContain("accessibilityLabel: 'Review your colour & treatments in My Hair'");
    expect(guidanceCopy).toContain("'chemical-processing-concern': 'Worried about colour or relaxers'");
    expect(guidanceCopy).not.toContain('chemical services');

    const services = await source('apps/mobile/src/services.tsx');
    expect(services).toContain('Colour and treatments you have recorded');
    expect(services).not.toContain('Chemical services');

    const editor = await source('apps/mobile/src/service-editor.tsx');
    expect(editor).toContain('Record a colour or treatment you received.');
    expect(editor).not.toContain('Record a chemical service');

    const exportScreen = await source('apps/mobile/src/screens/ExportScreen.tsx');
    expect(exportScreen).toContain('colour and treatments');
    expect(exportScreen).not.toContain('chemical services');
  });

  it('keeps the internal identifiers that are not user-facing copy', async () => {
    const guidanceCopy = await source('apps/mobile/src/guidance/guidance-copy.ts');
    expect(guidanceCopy, 'the resolver action id is a stable internal key').toContain("id: 'review_chemical_services'");
    expect(guidanceCopy, 'the concern key is a stable internal key').toContain("'chemical-processing-concern':");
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
