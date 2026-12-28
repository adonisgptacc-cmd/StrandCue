import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { resolverItemFor } from '../../apps/mobile/src/guidance/guidance-gap-state';
import { planItemNames } from '../../apps/mobile/src/guidance/protocol-preview-model';
import { guidanceRouteTarget } from '../../apps/mobile/src/navigation';
import { ExecutionProgress } from '../../apps/mobile/src/ProtocolExecutionProgress';

function textContent(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) return value.map(textContent).join(' ');
  if (typeof value === 'object' && value !== null && 'children' in value) {
    return textContent((value as { children?: unknown }).children);
  }
  return '';
}

vi.mock('react-native', async () => (await import('./support/rn-mock')).rnMock);
const original = console.error.bind(console);
beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.spyOn(console, 'error').mockImplementation((message?: unknown, ...rest: unknown[]) => {
    if (!String(message).includes('react-test-renderer is deprecated')) original(message, ...rest);
  });
});
afterAll(() => vi.restoreAllMocks());

describe('restored assessed heat execution progress', () => {
  it('shows the stored prescription and says confirmation does not create an actual heat event', async () => {
    const step = {
      stepId: 'heat-step', position: 1,
      planned: { stepId: 'heat-step', position: 1, action: 'heat', productId: null, productVersionId: null,
        toolId: 'tool-1', toolVersionId: 'tool-version-1', waitSeconds: null, rinse: null, reasons: [],
        heatActionRef: { publicationId: 'publication-1', publicationDigest: `sha256:${'a'.repeat(64)}` },
        heatPrescription: { method: 'heated-air', temperature: { value: 150, unit: 'C' }, setting: 'Medium',
          passes: 2, durationMinutes: 15, zones: [{ region: 'crown', segment: 'ends' }] } },
      state: 'pending', confirmedAt: null, deviation: null,
    };
    const execution = { status: 'paused', steps: [step], closeReason: null };
    let renderer!: ReactTestRenderer;
    await act(async () => { renderer = create(createElement(ExecutionProgress, {
      execution: execution as never, busy: false, terminal: false, actionsHidden: false,
      stepsHeadingRef: { current: null }, onArmStep: vi.fn(),
    })); });
    const rendered = textContent(renderer.toJSON()).toLowerCase();
    expect(rendered).toMatch(/150\s*°\s*c/);
    expect(rendered).toContain('heated air');
    expect(rendered).toContain('medium');
    expect(rendered).toContain('does not record an actual heat event');
    expect(rendered).not.toContain('heat event recorded');
    await act(async () => { renderer.unmount(); });
  });
});

describe('planned step reasons on the running routine', () => {
  it('never paints the engine rule references carried in the stored snapshot', async () => {
    const step = {
      stepId: 'step-1', position: 1,
      planned: { stepId: 'step-1', position: 1, action: 'apply', productId: null, productVersionId: null,
        toolId: null, toolVersionId: null, waitSeconds: null, rinse: null,
        reasons: ["rule-wash@1 requires 'cleanse'", "Ordered by rule-wash@1: 'cleanse' before 'condition'",
          "Advisory preference from rule-soft@1 for 'soften'"] },
      state: 'pending', confirmedAt: null, deviation: null,
    };
    let renderer!: ReactTestRenderer;
    await act(async () => { renderer = create(createElement(ExecutionProgress, {
      execution: { status: 'in_progress', steps: [step], closeReason: null } as never, busy: false,
      terminal: false, actionsHidden: false, stepsHeadingRef: { current: null }, onArmStep: vi.fn(),
    })); });
    const rendered = textContent(renderer.toJSON());
    expect(rendered).toContain('Apply');
    expect(rendered).not.toContain('@1');
    await act(async () => { renderer.unmount(); });
  });
});

describe('a planned wait on the running routine', () => {
  it('says how long to wait', async () => {
    const step = {
      stepId: 'step-2', position: 2,
      planned: { stepId: 'step-2', position: 2, action: 'wait', productId: null, productVersionId: null,
        toolId: null, toolVersionId: null, waitSeconds: 300, rinse: null, reasons: ["rule-wash@1 requires a 300s wait"] },
      state: 'pending', confirmedAt: null, deviation: null,
    };
    let renderer!: ReactTestRenderer;
    await act(async () => { renderer = create(createElement(ExecutionProgress, {
      execution: { status: 'in_progress', steps: [step], closeReason: null } as never, busy: false,
      terminal: false, actionsHidden: false, stepsHeadingRef: { current: null }, onArmStep: vi.fn(),
    })); });
    const rendered = textContent(renderer.toJSON()).replace(/\s+/g, ' ');
    expect(rendered).toContain('Wait 300 seconds.');
    expect(rendered).not.toContain('@1');
    await act(async () => { renderer.unmount(); });
  });
});

describe('why a routine was stopped', () => {
  it.each([
    ['safety-stop', 'Stopped: your hair guidance was stopped'],
    ['Ran out of time', 'Stopped: Ran out of time'],
  ])('says %s as "%s"', async (closeReason, shown) => {
    let renderer!: ReactTestRenderer;
    await act(async () => { renderer = create(createElement(ExecutionProgress, {
      execution: { status: 'abandoned', steps: [], closeReason } as never, busy: false,
      terminal: true, actionsHidden: false, stepsHeadingRef: { current: null }, onArmStep: vi.fn(),
    })); });
    const rendered = textContent(renderer.toJSON());
    expect(rendered).toContain(shown);
    expect(rendered).not.toContain('safety-stop');
    await act(async () => { renderer.unmount(); });
  });
});

describe('item names on the running routine', () => {
  it('names the planned product on its step', async () => {
    const step = {
      stepId: 'step-1', position: 1,
      planned: { stepId: 'step-1', position: 1, action: 'apply', productId: 'product-1', productVersionId: 'v1',
        toolId: null, toolVersionId: null, waitSeconds: null, rinse: null, reasons: [] },
      state: 'pending', confirmedAt: null, deviation: null,
    };
    let renderer!: ReactTestRenderer;
    await act(async () => { renderer = create(createElement(ExecutionProgress, {
      execution: { status: 'in_progress', steps: [step], closeReason: null } as never, busy: false,
      terminal: false, actionsHidden: false, stepsHeadingRef: { current: null }, onArmStep: vi.fn(),
      itemNames: new Map([['product-1', 'Owned shampoo']]),
    })); });
    expect(textContent(renderer.toJSON()).replace(/\s+/g, ' ')).toContain('Use Owned shampoo.');
    await act(async () => { renderer.unmount(); });
  });
});

describe('plan item names', () => {
  it('never shows the placeholder given to an item saved without a name', () => {
    const names = planItemNames({ products: [
      { productId: 'a', name: 'Recorded item 11111111-1111-4111-8111-111111111111' },
    ], tools: [{ toolId: 'b', name: 'Owned dryer' }] });
    expect(names.get('a')).toBe('an item you saved');
    expect(names.get('b')).toBe('Owned dryer');
  });
});

describe('the gap for a Passport answer with unclear dates', () => {
  it('sends the owner to History to correct it, never to add it again', () => {
    const item = resolverItemFor({
      kind: 'hair_profile', subject: 'naturalPattern', state: 'contradictory', destination: 'my_hair',
      reason: 'passport_fact_ambiguous', subjectLabel: 'your natural hair pattern', detail: 'Dates overlap.',
    });
    expect(item.route).toBe('journey_history');
    expect(item.primaryAction?.label).toBe('Fix your natural hair pattern in History');
    expect(item.primaryAction?.label).not.toContain('Add');
    expect(guidanceRouteTarget('journey_history')).toEqual({ destination: 'journey', journeyView: 'History' });
  });
});
