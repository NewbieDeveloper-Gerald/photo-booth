import { describe, expect, it } from 'vitest';
import { slotColorClass, templateToBooth } from './booth-templates';
import { getPagePreset, type TemplateDocument } from '../../features/layouts/domain/template-document';

function document(overrides: Partial<TemplateDocument> = {}): TemplateDocument {
  const page = getPagePreset('2x6-strip');
  return {
    id: 'double-strip-3',
    name: 'Double strip · 3 photos',
    shots: 3,
    copies: 2,
    page,
    elements: [
      { id: 'p1', kind: 'photo', x: 40, y: 100, width: 520, height: 500, layer: 1, slotNumber: 1, frameGutter: 6 },
      { id: 'p2', kind: 'photo', x: 40, y: 620, width: 520, height: 500, layer: 1, slotNumber: 2, frameGutter: 6 },
      { id: 'p3', kind: 'photo', x: 40, y: 1140, width: 520, height: 500, layer: 1, slotNumber: 3, frameGutter: 6 },
      { id: 'footer', kind: 'text', x: 40, y: 1755, width: 520, height: 40, layer: 2, text: '{event}', color: '#fff', fontSize: 24, fontWeight: 400, align: 'center' },
    ],
    ...overrides,
  };
}

describe('templates for the booth screen', () => {
  it('draws photo boxes as percentages, in shot order from the top', () => {
    const booth = templateToBooth(document(), 'Solid Café');
    expect(booth.boxes).toHaveLength(3);
    expect(booth.boxes[0]).toEqual({ x: (40 / 600) * 100, y: (100 / 1800) * 100, width: (520 / 600) * 100, height: (500 / 1800) * 100, slotNumber: 1 });
    expect(booth.boxes[1]!.y).toBeGreaterThan(booth.boxes[0]!.y);
    expect(booth.pageAspect).toBeCloseTo(600 / 1800, 4);
  });

  it('orders two side-by-side photos left to right before the one below them', () => {
    const page = getPagePreset('4x6');
    const booth = templateToBooth(document({
      page,
      elements: [
        { id: 'b', kind: 'photo', x: 620, y: 200, width: 500, height: 500, layer: 1, slotNumber: 2, frameGutter: 0 },
        { id: 'a', kind: 'photo', x: 80, y: 200, width: 500, height: 500, layer: 1, slotNumber: 1, frameGutter: 0 },
        { id: 'c', kind: 'photo', x: 80, y: 760, width: 500, height: 500, layer: 1, slotNumber: 3, frameGutter: 0 },
      ],
    }), null);
    expect(booth.boxes[0]!.x).toBeLessThan(booth.boxes[1]!.x);
    expect(booth.boxes[2]!.y).toBeGreaterThan(booth.boxes[0]!.y);
  });

  it('shows the event footer only when the layout actually has one', () => {
    expect(templateToBooth(document(), 'Solid Café').footer).toBe('Solid Café');
    const noFooter = document({ elements: [] });
    expect(templateToBooth(noFooter, 'Solid Café').footer).toBeNull();
    expect(templateToBooth(document(), '').footer).toBeNull();
  });

  it('cycles the four slot colours the reference booth uses', () => {
    expect([1, 2, 3, 4, 5].map(slotColorClass)).toEqual(['n1', 'n2', 'n3', 'n4', 'n1']);
  });
});
