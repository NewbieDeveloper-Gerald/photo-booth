import React from 'react';
import { PHOTO_FILTERS, type PhotoFilterId, type WatermarkPosition } from '../../features/capture';
import type { AnimatedOutput } from '../../features/animation';
import { defaultLayoutIdForShots } from '../../features/events';
import type { TemplateSummary } from '../../features/layouts';
import {
  MAX_ATTRACT_IDLE_SECONDS, MAX_EVENT_PAPER_COUNT, MAX_PRINT_LIMIT_PER_SESSION,
  MAX_WATERMARK_OPACITY, MAX_WATERMARK_SCALE_PERCENT, MIN_ATTRACT_IDLE_SECONDS,
  MIN_PRINT_LIMIT_PER_SESSION, MIN_WATERMARK_OPACITY, MIN_WATERMARK_SCALE_PERCENT,
} from '../../shared/constants/limits';
import type { AttractMedia } from '../../shared/types/attract';
import type { ActiveEvent, EventSettings } from '../../shared/types/event';
import { AttractMediaField } from './AttractMediaField';
import { ConfirmAction } from './ConfirmAction';
import { GuestLayoutField } from './GuestLayoutField';

export type EventSetupCardProps = {
  event: ActiveEvent | null;
  events: EventSettings[];
  eventDraft: EventSettings | null;
  eventLogoDataUrl: string | null;
  eventMessage: string;
  templates: TemplateSummary[];
  attractMedia: AttractMedia[];
  galleryPasswordDraft: string;
  galleryLink: string;
  busy: boolean;
  hasUnfinishedSessions: boolean;
  hasDesktopBridge: boolean;
  onDraftChange: (draft: EventSettings) => void;
  onSelectEvent: (eventId: string) => void;
  onNewEvent: () => void;
  onDuplicateEvent: () => void;
  onDeleteEvent: () => void;
  onOpenLayoutEditor: () => void;
  onGalleryPasswordChange: (value: string) => void;
  onShowGalleryLink: () => void;
  onRemoveGalleryPassword: () => void;
  onPreviewAttract: () => void;
  onAddAttractMedia: () => void;
  onRemoveAttractMedia: (mediaId: string) => void;
  onChooseEventLogo: () => void;
  onExportEvent: () => void;
  onSaveEvent: () => void;
};

export function EventSetupCard(props: EventSetupCardProps): React.JSX.Element {
  const { event, events, eventDraft, eventLogoDataUrl, hasUnfinishedSessions, hasDesktopBridge } = props;
  return (
    <section className="event-manager-card event-setup" aria-label="Event setup and branding">
      <div className="event-manager-heading">
        <div>
          <p className="eyebrow">EVENT SETUP</p>
          <h2>Event details &amp; branding</h2>
        </div>
        <div className="event-manager-actions">
          <select aria-label="Active event" disabled={hasUnfinishedSessions} value={event?.id ?? ''} onChange={(e) => props.onSelectEvent(e.target.value)}>
            {events.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
          <button type="button" className="secondary-button" onClick={props.onNewEvent} disabled={hasUnfinishedSessions}>New event</button>
          <button type="button" className="secondary-button" onClick={props.onDuplicateEvent} disabled={!event || hasUnfinishedSessions}>Duplicate</button>
          <button type="button" className="secondary-button" onClick={props.onOpenLayoutEditor} disabled={!hasDesktopBridge}>Layouts…</button>
          <button type="button" className="secondary-button" onClick={props.onExportEvent} disabled={props.busy || !event || !hasDesktopBridge}>Export event</button>
          <ConfirmAction className="secondary-button" label="Delete event" question="Delete this event, its sessions and their photos?" confirmLabel="Yes, delete event" onConfirm={props.onDeleteEvent} disabled={!event || events.length < 2 || hasUnfinishedSessions} />
        </div>
      </div>
      {eventDraft && <div className="event-form-grid">
        <label>Event name<input aria-label="Event name" maxLength={80} value={eventDraft.name} onChange={(e) => props.onDraftChange({ ...eventDraft, name: e.target.value })} /></label>
        <label>Event date<input aria-label="Event date" type="date" value={eventDraft.eventDate ?? ''} onChange={(e) => props.onDraftChange({ ...eventDraft, eventDate: e.target.value || null })} /></label>
        <label>Photo count<select aria-label="Event photo count" value={eventDraft.shots} onChange={(e) => {
          const nextShots = Number(e.target.value);
          const nextDefault = defaultLayoutIdForShots(nextShots);
          const nextOffered = eventDraft.offeredLayoutIds.includes(nextDefault)
            ? eventDraft.offeredLayoutIds
            : [nextDefault, ...eventDraft.offeredLayoutIds.filter((id) => id !== nextDefault)].slice(0, 12);
          props.onDraftChange({ ...eventDraft, shots: nextShots, defaultLayoutId: nextDefault, offeredLayoutIds: nextOffered });
        }}>{[1, 2, 3, 4, 5, 6].map((shots) => <option key={shots} value={shots}>{shots} {shots === 1 ? 'photo' : 'photos'}</option>)}</select></label>
        <label>QR link expires after (days)<input aria-label="QR link expiry days" type="number" min={1} max={365} value={eventDraft.expiryDays} onChange={(e) => props.onDraftChange({ ...eventDraft, expiryDays: Number(e.target.value) })} /></label>
        <label className="attract-toggle"><input aria-label="Let guests receive the link by email or SMS" type="checkbox" checked={eventDraft.sendLinkEnabled} onChange={(e) => props.onDraftChange({ ...eventDraft, sendLinkEnabled: e.target.checked })} /> <span>Let guests receive the link by email or SMS</span></label>
        <p className="gallery-hint">{eventDraft.sendLinkEnabled ? 'The finished screen offers email and SMS next to the QR code. Addresses are never stored.' : 'Guests can only scan the QR code; nothing is sent.'}</p>
        <label>Prints per session<input aria-label="Prints per session" type="number" min={MIN_PRINT_LIMIT_PER_SESSION} max={MAX_PRINT_LIMIT_PER_SESSION} value={eventDraft.printLimitPerSession} onChange={(e) => props.onDraftChange({ ...eventDraft, printLimitPerSession: Number(e.target.value) })} /></label>
        <label>Paper sheets loaded (0 = not counted)<input aria-label="Paper count" type="number" min={0} max={MAX_EVENT_PAPER_COUNT} value={eventDraft.paperCount} onChange={(e) => props.onDraftChange({ ...eventDraft, paperCount: Number(e.target.value) })} /></label>
        <label>Primary color (hex)<input aria-label="Primary color hex" value={eventDraft.primaryColor} maxLength={7} onChange={(e) => props.onDraftChange({ ...eventDraft, primaryColor: e.target.value })} /></label>
        <label>Accent color (hex)<input aria-label="Accent color hex" value={eventDraft.accentColor} maxLength={7} onChange={(e) => props.onDraftChange({ ...eventDraft, accentColor: e.target.value })} /></label>
        <label>Welcome text<input aria-label="Event welcome text" maxLength={160} value={eventDraft.welcomeText} onChange={(e) => props.onDraftChange({ ...eventDraft, welcomeText: e.target.value })} /></label>
        <label>Thank-you text<input aria-label="Event thank-you text" maxLength={160} value={eventDraft.thankYouText} onChange={(e) => props.onDraftChange({ ...eventDraft, thankYouText: e.target.value })} /></label>
        <label>Contact details on expired links<input aria-label="Event contact details" maxLength={200} placeholder="e.g. Message @partybooth or hello@example.com" value={eventDraft.contactText} onChange={(e) => props.onDraftChange({ ...eventDraft, contactText: e.target.value })} /></label>
        <div className="watermark-field">
          <label className="watermark-toggle"><input type="checkbox" aria-label="Watermark guest downloads" checked={eventDraft.watermarkEnabled} disabled={!eventLogoDataUrl} onChange={(e) => props.onDraftChange({ ...eventDraft, watermarkEnabled: e.target.checked })} /> <span>Watermark guest downloads</span></label>
          <p className="gallery-hint">{eventLogoDataUrl ? 'Applied to the downloadable copies and gallery thumbnails only — originals and prints stay clean.' : 'Add an event logo first; the watermark uses that logo.'}</p>
          <label>Watermark corner<select aria-label="Watermark corner" value={eventDraft.watermarkPosition} disabled={!eventDraft.watermarkEnabled} onChange={(e) => props.onDraftChange({ ...eventDraft, watermarkPosition: e.target.value as WatermarkPosition })}>{['top-left', 'top-right', 'bottom-left', 'bottom-right', 'center'].map((position) => <option key={position} value={position}>{position.replace('-', ' ')}</option>)}</select></label>
          <label>Watermark size <output>{eventDraft.watermarkScalePercent}% of the photo width</output><input aria-label="Watermark size percent" type="range" min={MIN_WATERMARK_SCALE_PERCENT} max={MAX_WATERMARK_SCALE_PERCENT} step={1} value={eventDraft.watermarkScalePercent} disabled={!eventDraft.watermarkEnabled} onChange={(e) => props.onDraftChange({ ...eventDraft, watermarkScalePercent: Number(e.target.value) })} /></label>
          <label>Watermark opacity <output>{Math.round(eventDraft.watermarkOpacity * 100)}%</output><input aria-label="Watermark opacity" type="range" min={MIN_WATERMARK_OPACITY} max={MAX_WATERMARK_OPACITY} step={0.05} value={eventDraft.watermarkOpacity} disabled={!eventDraft.watermarkEnabled} onChange={(e) => props.onDraftChange({ ...eventDraft, watermarkOpacity: Number(e.target.value) })} /></label>
        </div>
        <label>Consent notice for this event<textarea aria-label="Event consent notice" maxLength={1200} rows={3} placeholder="Leave blank to use the booth-wide notice" value={eventDraft.consentText} onChange={(e) => props.onDraftChange({ ...eventDraft, consentText: e.target.value })} /></label>
        <div className="gallery-field">
          <div>
            <p className="eyebrow">GUEST GALLERY</p>
            <p className="gallery-hint">One link to every session of this event. {eventDraft.galleryPasswordSet ? 'A password is set; leave the field blank to keep it.' : 'No password yet.'}</p>
          </div>
          <label>Gallery password<input aria-label="Gallery password" type="password" maxLength={64} autoComplete="new-password" placeholder={eventDraft.galleryPasswordSet ? 'Type to replace the password' : 'Optional, 4 to 64 characters'} value={props.galleryPasswordDraft} onChange={(e) => props.onGalleryPasswordChange(e.target.value)} /></label>
          <div className="gallery-actions">
            <button type="button" className="secondary-button" onClick={props.onShowGalleryLink} disabled={!eventDraft.id || !event || !hasDesktopBridge}>Show gallery link</button>
            {eventDraft.galleryPasswordSet && <button type="button" className="secondary-button" onClick={props.onRemoveGalleryPassword} disabled={!eventDraft.id}>Remove gallery password</button>}
          </div>
          {props.galleryLink && <input aria-label="Gallery link" readOnly value={props.galleryLink} onFocus={(e) => e.currentTarget.select()} />}
        </div>
        <div className="filter-field">
          <p className="eyebrow">PHOTO LOOK</p>
          <label>Look for this event<select aria-label="Event photo filter" value={eventDraft.filterId} onChange={(e) => props.onDraftChange({ ...eventDraft, filterId: e.target.value as PhotoFilterId })}>{PHOTO_FILTERS.map((filter) => <option key={filter.id} value={filter.id}>{filter.label}</option>)}</select></label>
          <label className="attract-toggle"><input type="checkbox" aria-label="Let guests choose a look" checked={eventDraft.filterChoiceEnabled} onChange={(e) => props.onDraftChange({ ...eventDraft, filterChoiceEnabled: e.target.checked })} /> <span>Let guests choose a look</span></label>
          <p className="gallery-hint">{eventDraft.filterChoiceEnabled ? 'Guests pick from the looks on the start screen; this one is preselected.' : 'Every session uses this look. Originals are always saved unfiltered; copies and prints get the look.'}</p>
          <label>Animated extra<select aria-label="Animated extra" value={eventDraft.animatedOutput} onChange={(e) => props.onDraftChange({ ...eventDraft, animatedOutput: e.target.value as AnimatedOutput })}>
            <option value="none">None</option>
            <option value="gif">GIF loop of the photos</option>
            <option value="boomerang">Boomerang of the burst</option>
            <option value="both">Both</option>
          </select></label>
        </div>
        <div className="attract-field">
          <div className="attract-field-heading">
            <label className="attract-toggle"><input type="checkbox" aria-label="Show attract screen when idle" checked={eventDraft.attractEnabled} onChange={(e) => props.onDraftChange({ ...eventDraft, attractEnabled: e.target.checked })} /> <span>Invite guests in on an idle attract screen</span></label>
            <button type="button" className="secondary-button" onClick={props.onPreviewAttract} disabled={!event || props.busy || hasUnfinishedSessions}>Preview attract screen</button>
          </div>
          <label>Wait before showing it (seconds)<input aria-label="Attract screen idle seconds" type="number" min={MIN_ATTRACT_IDLE_SECONDS} max={MAX_ATTRACT_IDLE_SECONDS} value={eventDraft.attractIdleSeconds} disabled={!eventDraft.attractEnabled} onChange={(e) => props.onDraftChange({ ...eventDraft, attractIdleSeconds: Number(e.target.value) })} /></label>
          <AttractMediaField media={eventDraft.id ? props.attractMedia : []} busy={props.busy} disabled={hasUnfinishedSessions || !eventDraft.id || !event} onAdd={props.onAddAttractMedia} onRemove={props.onRemoveAttractMedia} />
        </div>
        <GuestLayoutField templates={props.templates} defaultLayoutId={eventDraft.defaultLayoutId} offeredLayoutIds={eventDraft.offeredLayoutIds} onChange={(offeredLayoutIds) => props.onDraftChange({ ...eventDraft, offeredLayoutIds })} />
        <div className="event-logo-field">{eventLogoDataUrl ? <img src={eventLogoDataUrl} alt="Selected event logo preview" /> : <span>No logo selected</span>}<button type="button" className="secondary-button" onClick={props.onChooseEventLogo} disabled={hasUnfinishedSessions}>Choose PNG/JPEG logo</button><small>Files are copied locally; limit 5 MB.</small></div>
        <button type="button" className="start-button" onClick={props.onSaveEvent} disabled={hasUnfinishedSessions}>Save and use this event</button>
      </div>}
      {props.eventMessage && <p className="event-message" role="status">{props.eventMessage}</p>}
    </section>
  );
}
