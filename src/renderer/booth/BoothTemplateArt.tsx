import React from 'react';
import { slotColorClass } from './booth-templates';
import type { BoothTemplate } from './booth-types';

type BoothTemplateArtProps = {
  template: BoothTemplate;
  /** Extra class for the size the caller wants (browse card, carousel card, big preview). */
  className?: string;
  /** Hides the numbers on tiny previews where they would be unreadable. */
  showNumbers?: boolean;
};

/**
 * A template drawn the way the booth draws it: the page to scale, each photo box numbered and
 * colour-coded (1 orange, 2 green, 3 light blue, 4 dark blue) and the footer band where the event
 * line is printed. It is a drawing, not a rendered layout — that is what makes it instant to show
 * while a guest is tapping.
 */
export function BoothTemplateArt({ template, className = '', showNumbers = true }: BoothTemplateArtProps): React.JSX.Element {
  return (
    <div
      className={`booth-art ${className}`}
      style={{ aspectRatio: String(template.pageAspect) }}
      role="img"
      aria-label={`${template.name}, ${template.boxes.length} ${template.boxes.length === 1 ? 'photo' : 'photos'}, ${template.pageLabel}`}
    >
      {template.boxes.map((box, index) => (
        <span
          key={`${template.id}-${index}`}
          className={`booth-slot ${slotColorClass(index + 1)}`}
          style={{ left: `${box.x}%`, top: `${box.y}%`, width: `${box.width}%`, height: `${box.height}%` }}
        >
          {showNumbers && <b>{index + 1}</b>}
        </span>
      ))}
      {template.footer && <span className="booth-art-footer">{template.footer}</span>}
    </div>
  );
}
