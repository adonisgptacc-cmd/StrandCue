import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { applyExecutionCommand, startProtocolExecution } from '../../packages/domain/src/protocol-execution';
import { CueCheckChanges } from '../../apps/mobile/src/CueCheckChanges';
import { ExecutionActions } from '../../apps/mobile/src/ProtocolExecutionActions';
import { ExecutionProgress } from '../../apps/mobile/src/ProtocolExecutionProgress';

vi.mock('react-native', async () => (await import('./support/rn-mock')).rnMock);
const original = console.error.bind(console);
beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.spyOn(console, 'error').mockImplementation((message?: unknown, ...rest: unknown[]) => {
    if (!String(message).includes('react-test-renderer is deprecated')) original(message, ...rest);
  });
});
afterAll(() => vi.restoreAllMocks());

const SHELF = '33333333-3333-4333-8333-333333333333';
const AT = '2026-12-23T10:00:00.000Z';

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
  return renderer;
}

const titles = (renderer: ReactTestRenderer) =>
  renderer.root.findAll(node => typeof node.props.title === 'string').map(node => node.props.title as string);

function running() {
  return startProtocolExecution({
    executionId: 'execution-1',
    startedAt: AT,
    decision: {
      status: 'ready', requestId: 'run-1',
      steps: [{ stepId: 'step-1', position: 1, action: 'apply', productId: null, productVersionId: null,
        toolId: null, toolVersionId: null, waitSeconds: null, rinse: null, reasons: [] }],
    } as never,
  });
}

const extra = { kind: 'add-extra', item: { shelfItemId: SHELF }, reason: 'ends felt dry' } as const;

describe('extra use', () => {
  it('is recorded beside the plan, only while the routine is running', () => {
    const before = running();
    const after = applyExecutionCommand(before, extra, { at: AT });
    expect(after.steps).toEqual(before.steps);
    expect(after.extras).toEqual([{ shelfItemId: SHELF, reason: 'ends felt dry', recordedAt: AT }]);
    const paused = applyExecutionCommand(after, { kind: 'pause' }, { at: AT });
    expect(paused.extras).toHaveLength(1);
    expect(() => applyExecutionCommand(paused, extra, { at: AT })).toThrow(/in progress/i);
  });

  it('is bounded', () => {
    let execution = running();
    for (let index = 0; index < 20; index += 1) execution = applyExecutionCommand(execution, extra, { at: AT });
    expect(() => applyExecutionCommand(execution, extra, { at: AT })).toThrow(/at most 20/);
  });

  it('is listed with what the owner did', async () => {
    const execution = applyExecutionCommand(running(), extra, { at: AT });
    const renderer = await render(createElement(ExecutionProgress, {
      execution, busy: false, terminal: false, actionsHidden: false,
      stepsHeadingRef: { current: null }, onArmStep: vi.fn(),
    }));
    const rendered = textContent(renderer.toJSON());
    expect(rendered).toContain('Also used something from your shelf: ends felt dry');
    expect(rendered).not.toContain('Nothing confirmed yet');
    await act(async () => { renderer.unmount(); });
  });
});

describe('a plan whose content was withdrawn', () => {
  it('offers only skip among the step actions', async () => {
    const renderer = await render(createElement(ExecutionProgress, {
      execution: running(), busy: false, terminal: false, actionsHidden: false,
      stepsHeadingRef: { current: null }, onArmStep: vi.fn(), withdrawn: true,
    }));
    const shown = titles(renderer).join(' | ');
    expect(shown).toContain('Skip');
    expect(shown).not.toMatch(/done|substitute|change/i);
    await act(async () => { renderer.unmount(); });
  });

  it('cannot be resumed, and can still be stopped', async () => {
    const execution = applyExecutionCommand(running(), { kind: 'pause' }, { at: AT });
    const renderer = await render(createElement(ExecutionActions, {
      execution, busy: false, terminal: false, saveFailed: false, saveError: null, withdrawn: true,
      onPause: vi.fn(), onResume: vi.fn(), onFinish: vi.fn(), onArmAbandon: vi.fn(), onArmExtra: vi.fn(), onRetry: vi.fn(),
    }));
    const shown = titles(renderer).join(' | ');
    expect(shown).not.toMatch(/resume/i);
    expect(shown).toMatch(/stop/i);
    await act(async () => { renderer.unmount(); });
  });
});

describe('what differed from the plan in a Cue Check', () => {
  it('lists deviations and extra use', async () => {
    const load = vi.fn(async () => [
      { kind: 'skip' as const, position: 2, reason: 'ran out', detail: null },
      { kind: 'extra' as const, position: null, reason: 'ends felt dry', detail: null },
    ]);
    const renderer = await render(createElement(CueCheckChanges, { executionId: 'execution-1', load }));
    const rendered = textContent(renderer.toJSON());
    expect(rendered).toContain('What differed from the plan');
    expect(rendered).toContain('Skipped step 2: ran out');
    expect(rendered).toContain('Extra use: ends felt dry');
    await act(async () => { renderer.unmount(); });
  });

  it('shows nothing for a routine that followed its plan, and says so when the read fails', async () => {
    const empty = await render(createElement(CueCheckChanges, { executionId: 'a', load: async () => [] }));
    expect(empty.toJSON()).toBeNull();
    const failed = await render(createElement(CueCheckChanges, {
      executionId: 'b', load: async () => { throw new Error('offline'); },
    }));
    expect(textContent(failed.toJSON())).toContain('could not be loaded');
    expect(textContent(failed.toJSON())).not.toContain('offline');
    await act(async () => { empty.unmount(); failed.unmount(); });
  });
});
