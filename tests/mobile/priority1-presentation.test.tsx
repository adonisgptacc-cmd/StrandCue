import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { CueCheckDetail } from '../../apps/mobile/src/CueCheckDetail';
import type { CueCheckReceipt } from '../../apps/mobile/src/cue-check-api';
import { ExecutionSubstitutionPicker } from '../../apps/mobile/src/ProtocolExecutionSubstitutionPicker';
import type { ShelfItem } from '../../apps/mobile/src/shelf-api';

const mocks = vi.hoisted(() => ({
  userProduct: vi.fn(),
  productDetail: vi.fn(),
  toolDetail: vi.fn(),
}));

vi.mock('react-native', async () => (await import('./support/rn-mock')).rnMock);
vi.mock('../../apps/mobile/src/client', () => ({ supabase: null }));
vi.mock('../../apps/mobile/src/shelf-api', () => ({ getUserProduct: mocks.userProduct }));
vi.mock('../../apps/mobile/src/catalogue-detail-api', () => ({ getCatalogueProductDetail: mocks.productDetail }));
vi.mock('../../apps/mobile/src/tool-catalogue-api', () => ({ getToolCatalogueDetail: mocks.toolDetail }));

const original = console.error.bind(console);
beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.spyOn(console, 'error').mockImplementation((message?: unknown, ...rest: unknown[]) => {
    if (!String(message).includes('react-test-renderer is deprecated')) original(message, ...rest);
  });
});
afterAll(() => vi.restoreAllMocks());

const ITEM = '33333333-3333-4333-8333-333333333333';
const VERSION = '44444444-4444-4444-8444-444444444444';

function textContent(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) return value.map(textContent).join('');
  if (typeof value === 'object' && value !== null && 'children' in value) {
    return textContent((value as { children?: unknown }).children);
  }
  return '';
}

async function render(element: Parameters<typeof create>[0]): Promise<ReactTestRenderer> {
  let renderer!: ReactTestRenderer;
  await act(async () => { renderer = create(element); });
  // The readers are imported on demand, so let the module loader settle too.
  await act(async () => { await vi.dynamicImportSettled(); });
  await act(async () => { await vi.dynamicImportSettled(); });
  return renderer;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.userProduct.mockResolvedValue({ id: ITEM, versionId: VERSION, manualName: null });
  mocks.productDetail.mockResolvedValue({ identity: { productName: 'Catalogue shampoo' } });
  mocks.toolDetail.mockResolvedValue({ identity: { toolName: 'Catalogue dryer' } });
});

function item(manualName: string | null): ShelfItem {
  return { id: ITEM, revision: 1, availability: 'available', manualName } as ShelfItem;
}

function picker(items: ShelfItem[]) {
  return createElement(ExecutionSubstitutionPicker, {
    shelfItems: items, shelfError: null, shelfItemId: ITEM, shelfDetail: null, busy: false, onSelect: vi.fn(),
  });
}

const buttons = (renderer: ReactTestRenderer) => renderer.root.findAll(node => node.type === 'button');

describe('catalogue-linked items in the shelf picker (J01-14)', () => {
  it('names an item with no manual name from its exact catalogue version', async () => {
    const renderer = await render(picker([item(null)]));
    expect(textContent(renderer.toJSON())).toContain('Catalogue shampoo');
    expect(textContent(renderer.toJSON())).not.toContain('Unnamed shelf item');
    expect(buttons(renderer)[0].props.accessibilityLabel).toContain('Catalogue shampoo');
    expect(mocks.productDetail).toHaveBeenCalledWith({ versionId: VERSION, userProductId: ITEM });
  });

  it('keeps the name the owner recorded, without a catalogue read', async () => {
    const renderer = await render(picker([item('My wash')]));
    expect(textContent(renderer.toJSON())).toContain('My wash');
    expect(mocks.userProduct).not.toHaveBeenCalled();
  });

  it('says it is catalogue-linked when the catalogue name cannot be read', async () => {
    mocks.productDetail.mockRejectedValue(new Error('offline'));
    const renderer = await render(picker([item(null)]));
    expect(textContent(renderer.toJSON())).toContain('Catalogue-linked product');
    expect(textContent(renderer.toJSON())).not.toContain('offline');
  });

  it('leaves an item with neither a name nor a catalogue link unnamed', async () => {
    mocks.userProduct.mockResolvedValue({ id: ITEM, versionId: null, manualName: null });
    const renderer = await render(picker([item(null)]));
    expect(textContent(renderer.toJSON())).toContain('Unnamed shelf item');
    expect(mocks.productDetail).not.toHaveBeenCalled();
  });
});

function step(position: number, action: string, extra: Record<string, unknown> = {}) {
  return {
    stepId: `step-${position}`, position, action, confirmedAt: '2026-12-23T10:00:00+00:00',
    productId: null, productVersionId: null, toolId: null, toolVersionId: null, ...extra,
  };
}

function detail(confirmedSteps: unknown[]) {
  return createElement(CueCheckDetail, {
    detail: {
      recordId: 'record-1', executionId: 'execution-1', goal: 'basic_wash', timing: 'immediate', lifecycle: 'active',
      executionStatus: 'completed', observedAt: '2026-12-23T10:00:00+00:00', receivedAt: '2026-12-23T10:00:00+00:00',
      observation: { timing: 'immediate', observedAt: '2026-12-23T10:00:00+00:00' }, confirmedSteps,
    } as unknown as CueCheckReceipt,
    canAddLater: false, onCorrect: vi.fn(), onRemove: vi.fn(), onBack: vi.fn(), onAddLater: vi.fn(),
  });
}

describe('confirmed steps in a Cue Check (J01-22)', () => {
  it('names the exact product and tool versions that were used', async () => {
    const renderer = await render(detail([
      step(1, 'apply', { productId: ITEM, productVersionId: VERSION }),
      step(2, 'heat', { toolId: 'tool-1', toolVersionId: 'tool-version-1' }),
      step(3, 'rinse'),
    ]));
    const out = textContent(renderer.toJSON());
    expect(out).toContain('1. Apply Catalogue shampoo');
    expect(out).toContain('2. Use heat: Catalogue dryer');
    expect(out).toContain('3. Rinse out');
    // The exact version, never a current shelf entry that may have changed.
    expect(mocks.productDetail).toHaveBeenCalledWith({ versionId: VERSION });
    expect(mocks.toolDetail).toHaveBeenCalledWith({ versionId: 'tool-version-1' });
    expect(mocks.userProduct).not.toHaveBeenCalled();
    expect(out).not.toContain(VERSION);
  });

  it('never shows a bare Apply when the name is unknown', async () => {
    mocks.productDetail.mockRejectedValue(new Error('offline'));
    const renderer = await render(detail([step(1, 'apply', { productId: ITEM, productVersionId: VERSION })]));
    expect(textContent(renderer.toJSON())).toContain('1. Apply a product');
  });
});
