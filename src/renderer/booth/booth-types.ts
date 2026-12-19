/** The guest screens the booth runs, in the order a guest meets them. */
export type BoothScreen = 'start' | 'template' | 'capture' | 'review' | 'processing' | 'share' | 'browse';

/** A photo box as a percentage of the page, so one component can draw any page size. */
export type BoothSlotBox = { x: number; y: number; width: number; height: number; slotNumber?: number };

/**
 * A template as the booth shows it: the page shape, the numbered photo boxes, and whether the
 * strip carries the event footer. The guest never sees a template's internal ids or fonts.
 */
export type BoothTemplate = {
  id: string;
  name: string;
  pageLabel: string;
  /** width / height, so the preview is drawn to scale whatever the paper. */
  pageAspect: number;
  /** The event line printed in the footer band, or null when this layout has none. */
  footer: string | null;
  boxes: BoothSlotBox[];
};

/** One finished layout in Browse. */
export type BoothGalleryItem = { id: string; sessionId: string; createdAt: string; url: string };
