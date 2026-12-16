import type { TemplateDocument } from '../../features/layouts';
import type { BoothTemplate } from './booth-types';

/**
 * Turns a stored template into what the Choose-template screen draws: photo boxes as percentages,
 * in shot order, plus whether there is a footer band to show. Slots are ordered the way the booth
 * shoots them — top to bottom, then left to right — so box "1" is the first photo the guest takes.
 */
export function templateToBooth(document: TemplateDocument, footerText: string | null): BoothTemplate {
  const { widthPx, heightPx, footerHeightPx } = document.page;
  const photos = document.elements
    .filter((element): element is Extract<typeof element, { kind: 'photo' }> => element.kind === 'photo')
    .sort((left, right) => (Math.round(left.y / 40) - Math.round(right.y / 40)) || (left.x - right.x) || (left.slotNumber - right.slotNumber));

  const footerTop = heightPx - footerHeightPx;
  const hasFooter = Boolean(footerText)
    && document.elements.some((element) => element.kind === 'text' && element.y >= footerTop);

  return {
    id: document.id,
    name: document.name,
    pageLabel: document.page.label,
    pageAspect: widthPx / heightPx,
    footer: hasFooter ? footerText : null,
    boxes: photos.map((element) => ({
      x: (element.x / widthPx) * 100,
      y: (element.y / heightPx) * 100,
      width: (element.width / widthPx) * 100,
      height: (element.height / heightPx) * 100,
      slotNumber: element.slotNumber,
    })),
  };
}

/** The four colours the numbered boxes cycle through, as the reference booth does. */
export const BOOTH_SLOT_COLORS = 4;

export function slotColorClass(slotNumber: number): string {
  return `n${((slotNumber - 1) % BOOTH_SLOT_COLORS) + 1}`;
}
