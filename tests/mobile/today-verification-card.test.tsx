/**
 * Item 8 Task 4: the Today verification-gap card.
 *
 * Synthetic advisories only. The card may show the neutral owner copy and the
 * gap count, and nothing else — no outcome kinds, identifiers, diagnostics or
 * product names. It is deliberately not a completion or purchase claim.
 */
import { createElement } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { TodayVerificationCard } from '../../apps/mobile/src/TodayVerificationCard';
import {
  VERIFICATION_CARD_HEADING,
  VERIFICATION_GAP_COUNT,
  VERIFICATION_SCOPE,
  VERIFICATION_ZERO_GAP,
} from '../../apps/mobile/src/guidance/guidance-copy';
import type { TodayAdvisory } from '../../apps/mobile/src/guidance/today-guidance-server-api';

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

vi.mock('react-native', () => {
  const host = (tag: string) => {
    function HostComponent({ children, ...props }: { children?: unknown } & Record<string, unknown>) {
      return createElement(tag, props, children as never);
    }
    HostComponent.displayName = `Mock${tag}`;
    return HostComponent;
  };
  return {
    Platform: { OS: 'web' },
    Pressable: host('button'),
    ScrollView: host('main'),
    StyleSheet: { create: (value: unknown) => value },
    Text: host('span'),
    View: host('div'),
  };
});

const GAPS: TodayAdvisory = {
  ownerCopy: {
    summary: 'Some items need attention in Product verification.',
    items: ['Product version cannot be verified.', 'Missing verified capability.'],
    categories: ['product'],
  },
  gapCount: 2,
};

function renderCard(audit: TodayAdvisory): ReactTestRenderer {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(createElement(TodayVerificationCard, { audit }));
  });
  return renderer;
}

function text(renderer: ReactTestRenderer): string {
  return JSON.stringify(renderer.toJSON()).toLowerCase();
}

function labeled(renderer: ReactTestRenderer, label: string) {
  return renderer.root.find(
    node => node.type === 'span' && node.props.accessibilityLabel === label,
  );
}

describe('Today verification-gap card', () => {
  it('has one accessible heading and renders the neutral gap copy', () => {
    const renderer = renderCard(GAPS);
    const headings = renderer.root.findAll(
      node => node.type === 'span' && node.props.accessibilityRole === 'header',
    );
    expect(headings).toHaveLength(1);
    expect(headings[0].props.accessibilityLabel).toBe(VERIFICATION_CARD_HEADING);

    const rendered = text(renderer);
    expect(rendered).toContain('product version cannot be verified.');
    expect(rendered).toContain('missing verified capability.');
    expect(labeled(renderer, VERIFICATION_SCOPE)).toBeTruthy();
  });

  it('uses a large-text layout that can grow without clipping', () => {
    const renderer = renderCard(GAPS);
    const heading = labeled(renderer, VERIFICATION_CARD_HEADING);
    const item = labeled(renderer, 'Product version cannot be verified.');
    const headingStyle = heading.props.style as { fontSize?: number };
    const bodyStyle = item.props.style as { fontSize?: number };
    expect(headingStyle.fontSize).toBeGreaterThanOrEqual(20);
    expect(bodyStyle.fontSize).toBeGreaterThanOrEqual(15);
    for (const node of renderer.root.findAll(node => node.type === 'span')) {
      expect(node.props.numberOfLines).toBeUndefined();
      expect(node.props.allowFontScaling).not.toBe(false);
      expect((node.props.style as { height?: number; maxHeight?: number }).height).toBeUndefined();
      expect((node.props.style as { height?: number; maxHeight?: number }).maxHeight).toBeUndefined();
    }
  });

  it('uses cautious wording when no gaps were found', () => {
    const renderer = renderCard({
      ownerCopy: { summary: 'No verification gaps identified.', items: [], categories: [] },
      gapCount: 0,
    });
    const rendered = text(renderer);
    expect(rendered).toContain(VERIFICATION_ZERO_GAP.toLowerCase());
    expect(rendered).not.toContain('routine complete');
    expect(rendered).not.toContain('all products verified');
  });

  it('renders only owner copy and gap count, never diagnostics or outcome kinds', () => {
    const injected = {
      ...GAPS,
      outcomeKinds: ['keep'],
      internalDiagnostics: [{ code: 'PRODUCT_MANUAL', detail: 'secret-owner-item' }],
      secret: '11111111-1111-4111-8111-111111111111',
    } as unknown as TodayAdvisory;
    const renderer = renderCard(injected);
    const rendered = text(renderer);
    expect(rendered).not.toContain('keep');
    expect(rendered).not.toContain('secret-owner-item');
    expect(rendered).not.toContain('11111111-1111-4111-8111-111111111111');
    expect(rendered).not.toContain('product_manual');
  });

  it('states the gap count from the advisory only', () => {
    const renderer = renderCard(GAPS);
    expect(labeled(renderer, VERIFICATION_GAP_COUNT(2))).toBeTruthy();
  });
});
