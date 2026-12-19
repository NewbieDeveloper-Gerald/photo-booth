import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CAPTURE_MODES, type CaptureMode } from '../../shared/types/capture-mode';
import { BoothTemplateArt } from './BoothTemplateArt';
import type { BoothGalleryItem, BoothScreen, BoothTemplate } from './booth-types';

export type BoothFlowProps = {
  screen: BoothScreen;
  /** The event name shown in the title bar, the footer band and the Browse heading. */
  eventName: string;
  templates: BoothTemplate[];
  selectedTemplateId: string;
  onSelectTemplate: (layoutId: string) => void;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  cameraReady: boolean;
  countdown: number | null;
  flash: boolean;
  /** The photo just taken, shown for a moment before the next countdown. */
  lastShotUrl: string | null;
  currentSlot: number;
  slotCount: number;
  capturedSlots: number;
  finishedUrl: string | null;
  shareQrUrl: string | null;
  shareStatus: string;
  printStatus: string;
  /** Seconds left before the share screen returns to Start; 0 hides the bar. */
  shareSecondsLeft: number;
  busy: boolean;
  /** The current finished session, so Print and the link actions know what they act on. */
  sessionId: string;
  gallery: BoothGalleryItem[];
  galleryBusy: boolean;
  /** The phone-remote QR shown on START, when the operator has switched the remote on. */
  remoteQrUrl: string | null;
  menuOpen: boolean;
  onToggleMenu: () => void;
  message: string;
  onStart: () => void;
  onNext: () => void;
  onDone: () => void;
  onPrint: (sessionId: string, copies?: number) => void;
  onSendLink: (sessionId: string, channel: 'email' | 'sms', target: string) => Promise<void>;
  onOpenBrowse: () => void;
  onCloseBrowse: () => void;
  onOpenSettings: () => void;
  onExit: () => void;
  /** Captured session photos shown on the Review screen for per-slot Retake or Keep. */
  reviewPhotos?: Array<{ slotNumber: number; url: string }>;
  onRetakeSlot?: (slotNumber: number) => void;
  onContinueReview?: () => void;
  /** When false, hides Email and SMS link actions on Share and Browse screens. */
  sendLinkEnabled?: boolean;
  /** Optional look/filter picker rendered on the Template screen when enabled for the event. */
  filterPicker?: React.ReactNode;
  onBackTemplate?: () => void;
  onSharePromptChange?: (open: boolean) => void;
  captureMode?: CaptureMode;
  onSelectCaptureMode?: (mode: CaptureMode) => void;
  mirrorPreview?: boolean;
  liveFilterCss?: string;
  framingAspect?: number | null;
  maxPrintCopies?: number;
  animationUrl?: string | null;
  shareFilterPicker?: React.ReactNode;
};

const CAMERA_GLYPH = (
  <svg viewBox="0 0 48 36" aria-hidden="true" focusable="false">
    <rect x="1.5" y="7.5" width="45" height="27" rx="5" fill="none" stroke="currentColor" strokeWidth="3" />
    <path d="M16 7.5 18.5 2.5h11L32 7.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
    <circle cx="24" cy="21" r="7.5" fill="none" stroke="currentColor" strokeWidth="3" />
  </svg>
);

const ICON_MAIL = (
  <svg viewBox="0 0 32 24" aria-hidden="true" focusable="false">
    <rect x="1.5" y="1.5" width="29" height="21" rx="3" fill="none" stroke="currentColor" strokeWidth="2.4" />
    <path d="m3 4 13 9 13-9" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
  </svg>
);

const ICON_CHAT = (
  <svg viewBox="0 0 32 30" aria-hidden="true" focusable="false">
    <path d="M4 4h24a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H14l-7 6v-6H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
  </svg>
);

const ICON_PRINT = (
  <svg viewBox="0 0 32 30" aria-hidden="true" focusable="false">
    <path d="M8 11V2h16v9" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
    <rect x="2" y="11" width="28" height="12" rx="3" fill="none" stroke="currentColor" strokeWidth="2.4" />
    <path d="M8 20h16v8H8z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
  </svg>
);

const ICON_GEAR = (
  <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">
    <circle cx="16" cy="16" r="5" fill="none" stroke="currentColor" strokeWidth="2.6" />
    <circle cx="16" cy="16" r="11" fill="none" stroke="currentColor" strokeWidth="2.6" strokeDasharray="3 4.2" />
  </svg>
);

const ICON_GRID = (
  <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">
    <g fill="currentColor"><rect x="3" y="3" width="11" height="11" rx="2" /><rect x="18" y="3" width="11" height="11" rx="2" /><rect x="3" y="18" width="11" height="11" rx="2" /><rect x="18" y="18" width="11" height="11" rx="2" /></g>
  </svg>
);

const ICON_CHEVRON = (
  <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
    <path d="M5.5 7.5 10 12l4.5-4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const ICON_CLOSE = (
  <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
    <path d="M5.5 5.5 14.5 14.5M14.5 5.5l-9 9" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
  </svg>
);

const ICON_POWER = (
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M12 3v9M7.2 6.2a7.5 7.5 0 1 0 9.6 0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

const SCREEN_TITLES: Record<BoothScreen, string> = {
  start: 'START',
  template: 'START · CHOOSE TEMPLATE',
  capture: 'START · PHOTO',
  review: 'REVIEW',
  processing: 'PROCESSING',
  share: 'SHARE + PRINT',
  browse: 'BROWSE',
};

type TitleBarProps = {
  screen: BoothScreen;
  eventName: string;
  menuOpen: boolean;
  onToggleMenu: () => void;
  onClose: () => void;
};

/**
 * The booth's own title strip. Close triggers the main process's PIN exit prompt; minimise and
 * full-screen toggles stay out of the guest chrome so a guest cannot drop to the Windows desktop.
 */
function BoothTitleBar({ screen, eventName, menuOpen, onToggleMenu, onClose }: TitleBarProps): React.JSX.Element {
  return (
    <header className="booth-titlebar">
      <div className="booth-titlebar-brand">
        <span className="booth-mark" aria-hidden="true">B</span>
        <span className="booth-titlebar-name">{eventName.toUpperCase()} · {SCREEN_TITLES[screen]}</span>
      </div>
      <div className="booth-titlebar-actions">
        <button type="button" aria-label="Close the booth" className="booth-titlebar-close" onClick={onClose}>
          {ICON_CLOSE}
        </button>
        <button
          type="button"
          className={`booth-menu-button ${menuOpen ? 'open' : ''}`}
          aria-label="Booth menu"
          aria-expanded={menuOpen}
          onClick={onToggleMenu}
        >
          {ICON_CHEVRON}
        </button>
      </div>
    </header>
  );
}

type StartScreenProps = {
  cameraReady: boolean;
  /** The remote-control QR: scan it with a phone and the phone becomes the booth's screen. */
  remoteQrUrl: string | null;
  onStart: () => void;
  message: string;
  captureMode: CaptureMode;
  onSelectCaptureMode?: (mode: CaptureMode) => void;
};

function StartScreen(props: StartScreenProps): React.JSX.Element {
  return (
    <div className="booth-body booth-start">
      {!props.cameraReady && (
        <div className="booth-standby"><strong>Waiting for the camera…</strong><span>Ask the operator to check it.</span></div>
      )}
      <div className="booth-start-center">
        {props.onSelectCaptureMode && (
          <div className="booth-mode-switcher" role="radiogroup" aria-label="Capture mode">
            {CAPTURE_MODES.map((option) => {
              const active = props.captureMode === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={`booth-mode-option${active ? ' active' : ''}`}
                  onClick={() => props.onSelectCaptureMode?.(option.id)}
                >
                  <span className="booth-mode-label">{option.label}</span>
                  <span className="booth-mode-sub">{option.subtitle}</span>
                </button>
              );
            })}
          </div>
        )}
        <button type="button" className="booth-shutter" onClick={props.onStart} aria-label="Start a photo session">
          {CAMERA_GLYPH}
        </button>
      </div>
      {props.remoteQrUrl && (
        <figure className="booth-qr">
          <img src={props.remoteQrUrl} alt="QR code to open the booth's phone remote" />
          <figcaption>Scan with your camera app to control from your phone</figcaption>
        </figure>
      )}
      {props.message && <p className="booth-message" role="alert">{props.message}</p>}
    </div>
  );
}

type TemplateScreenProps = {
  templates: BoothTemplate[];
  selectedTemplateId: string;
  onSelectTemplate: (layoutId: string) => void;
  onNext: () => void;
  onBack?: () => void;
  filterPicker?: React.ReactNode;
  busy: boolean;
};

/** Choose a template: one big preview of what is picked, a carousel of the rest, one Next. */
function TemplateScreen({ templates, selectedTemplateId, onSelectTemplate, onNext, onBack, filterPicker, busy }: TemplateScreenProps): React.JSX.Element {
  const track = useRef<HTMLDivElement | null>(null);
  const selectedIndex = Math.max(0, templates.findIndex((template) => template.id === selectedTemplateId));
  const selected = templates[selectedIndex] ?? null;

  const step = useCallback((direction: -1 | 1) => {
    if (templates.length === 0) return;
    const next = (selectedIndex + direction + templates.length) % templates.length;
    onSelectTemplate(templates[next]!.id);
    const card = track.current?.children[next] as HTMLElement | undefined;
    // jsdom and a few embedded browsers have no scrollIntoView; the carousel still works.
    card?.scrollIntoView?.({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [onSelectTemplate, selectedIndex, templates]);

  // Arrow keys work too: the operator's keyboard stays useful on a touch screen booth.
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'ArrowLeft') step(-1);
      if (event.key === 'ArrowRight') step(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step]);

  return (
    <div className="booth-body booth-template">
      <div className="booth-template-stage">
        {selected ? <BoothTemplateArt template={selected} className="booth-art-large" /> : <p className="booth-empty">No templates yet.</p>}
      </div>
      <h2 className="booth-heading">Choose a template</h2>
      <div className="booth-carousel">
        <button type="button" className="booth-arrow" aria-label="Previous template" onClick={() => step(-1)} disabled={templates.length < 2}>‹</button>
        <div className="booth-carousel-track" ref={track} role="listbox" aria-label="Templates">
          {templates.map((template, index) => {
            const shotCount = new Set(template.boxes.map((box, boxIndex) => box.slotNumber ?? boxIndex + 1)).size;
            return (
              <button
                key={template.id}
                type="button"
                role="option"
                aria-selected={template.id === selectedTemplateId}
                aria-label={`${template.name}, ${shotCount} ${shotCount === 1 ? 'photo' : 'photos'}`}
                className={`booth-card ${template.id === selectedTemplateId ? 'selected' : ''}`}
                onClick={() => onSelectTemplate(template.id)}
                disabled={busy}
              >
                <BoothTemplateArt template={template} className="booth-art-card" showNumbers={shotCount <= 4} />
                <span className="booth-card-name">{index + 1} · {template.pageLabel}</span>
              </button>
            );
          })}
        </div>
        <button type="button" className="booth-arrow" aria-label="Next template" onClick={() => step(1)} disabled={templates.length < 2}>›</button>
      </div>
      <div className="booth-scroll-hint" aria-hidden="true">
        <span style={{ width: `${Math.round(((selectedIndex + 1) / Math.max(templates.length, 1)) * 100)}%` }} />
      </div>
      {filterPicker}
      <div className="booth-template-actions">
        {onBack && <button type="button" className="booth-secondary" onClick={onBack} disabled={busy}>Back</button>}
        <button type="button" className="booth-primary booth-next" onClick={onNext} disabled={busy || !selected}>Next</button>
      </div>
      {busy && <p className="booth-hint" role="status">Starting your session…</p>}
    </div>
  );
}

type CaptureScreenProps = {
  currentSlot: number;
  slotCount: number;
  capturedSlots: number;
  countdown: number | null;
  flash: boolean;
  /** The photo just taken, shown for a moment before the next countdown. */
  lastShotUrl: string | null;
};

/** Countdown and capture: the whole screen is the picture, so the guest watches themselves. */
function CaptureScreen({ currentSlot, slotCount, capturedSlots, countdown, flash, lastShotUrl }: CaptureScreenProps): React.JSX.Element {
  const poseCue = countdown === null ? null : countdown === 1 ? 'SMILE!' : countdown > 1 ? 'GET READY' : null;
  return (
    <div className="booth-body booth-capture">
      {lastShotUrl && <img className="booth-last-shot" src={lastShotUrl} alt="The photo just taken" />}
      <p className="booth-step" aria-live="polite">Photo {currentSlot} of {slotCount}</p>
      <div className="booth-dots" aria-hidden="true">
        {Array.from({ length: slotCount }, (_, index) => (
          <span key={index} className={index < capturedSlots ? 'done' : index === currentSlot - 1 ? 'current' : ''} />
        ))}
      </div>
      {poseCue && <p className="booth-pose-cue" aria-live="polite">{poseCue}</p>}
      {countdown !== null && <div className="booth-countdown" aria-live="assertive">{countdown}</div>}
      {flash && <div className="booth-flash" aria-hidden="true" />}
    </div>
  );
}

/** Review: show every photo taken in this session; tap any photo to Retake or Keep, then Done/Continue. */
function BoothReviewScreen({
  photos, busy, onRetakeSlot, onContinue,
}: {
  photos: Array<{ slotNumber: number; url: string }>;
  busy: boolean;
  onRetakeSlot?: (slotNumber: number) => void;
  onContinue?: () => void;
}): React.JSX.Element {
  const [selected, setSelected] = useState<{ slotNumber: number; url: string } | null>(null);
  return (
    <div className="booth-body booth-review">
      <h2 className="booth-heading">Review your photos</h2>
      <div className="booth-review-grid">
        {photos.map((photo) => (
          <button
            key={photo.slotNumber}
            type="button"
            className="booth-review-tile"
            disabled={busy}
            aria-label={`Review photo ${photo.slotNumber}`}
            onClick={() => setSelected(photo)}
          >
            <img src={photo.url} alt={`Photo ${photo.slotNumber}`} />
            <span className="booth-review-badge">Photo {photo.slotNumber}</span>
          </button>
        ))}
      </div>
      <div className="booth-review-footer">
        <p className="booth-hint">Tap any photo to Retake or Keep</p>
        <button type="button" className="booth-primary" disabled={busy || photos.length === 0} onClick={onContinue}>
          Done / Continue
        </button>
      </div>
      {selected && (
        <div className="booth-dialog-backdrop" role="dialog" aria-modal="true" aria-label={`Photo ${selected.slotNumber} options`}>
          <div className="booth-dialog booth-dialog-wide">
            <h2>Photo {selected.slotNumber}</h2>
            <img className="booth-dialog-photo" src={selected.url} alt={`Photo ${selected.slotNumber}`} />
            <div className="booth-dialog-actions">
              <button type="button" className="booth-secondary" onClick={() => setSelected(null)}>Keep</button>
              <button
                type="button"
                className="booth-primary"
                disabled={busy}
                onClick={() => {
                  const slotNumber = selected.slotNumber;
                  setSelected(null);
                  onRetakeSlot?.(slotNumber);
                }}
              >
                Retake
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Processing: the layout is being drawn and saved. Short, but never a silent blank screen. */
function ProcessingScreen({ busy }: { busy: boolean }): React.JSX.Element {
  return (
    <div className="booth-body booth-processing" role="status" aria-live="polite">
      <div className="booth-spinner" aria-hidden="true" />
      <h2 className="booth-heading">Putting your photos together…</h2>
      <p className="booth-hint">{busy ? 'Saving your print. Please stay for a moment.' : 'Almost done.'}</p>
    </div>
  );
}

/** How long the Share screen waits before it goes back to Start. One number, one place. */
export const SHARE_SECONDS = 30;

type ContactPromptProps = {
  channel: 'email' | 'sms';
  busy: boolean;
  error: string;
  onCancel: () => void;
  onSubmit: (value: string) => void;
};

function isValidSmsInput(raw: string): boolean {
  const trimmed = raw.trim();
  if (!/^\+?[0-9\s().-]+$/.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 15;
}

/** Email or phone, on a keyboard a guest can actually use: big field, one button, one way back. */
function ContactPrompt({ channel, busy, error, onCancel, onSubmit }: ContactPromptProps): React.JSX.Element {
  const [value, setValue] = useState('');
  const label = channel === 'email' ? 'Email address' : 'Mobile number';
  const valid = channel === 'email' ? /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim()) : isValidSmsInput(value);
  return (
    <div className="booth-dialog-backdrop" role="dialog" aria-modal="true" aria-label={`Send the photo by ${channel === 'email' ? 'email' : 'SMS'}`}>
      <form
        className="booth-dialog"
        onSubmit={(event) => { event.preventDefault(); if (valid && !busy) onSubmit(value.trim()); }}
      >
        <h2>{channel === 'email' ? 'Where should we email it?' : 'Which number should get it?'}</h2>
        <label>
          {label}
          <input
            autoFocus
            type={channel === 'email' ? 'email' : 'tel'}
            inputMode={channel === 'email' ? 'email' : 'tel'}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder={channel === 'email' ? 'name@example.com' : '+63 900 000 0000'}
            aria-label={label}
          />
        </label>
        {error && <p className="booth-error" role="alert">{error}</p>}
        <div className="booth-dialog-actions">
          <button type="button" className="booth-secondary" onClick={onCancel} disabled={busy}>Cancel</button>
          <button type="submit" className="booth-primary" disabled={!valid || busy}>{busy ? 'Sending…' : 'Send'}</button>
        </div>
        <p className="booth-hint">We use it once, for this photo. It is not added to a mailing list.</p>
      </form>
    </div>
  );
}

type ShareScreenProps = {
  finishedUrl: string | null;
  shareQrUrl: string | null;
  shareStatus: string;
  printStatus: string;
  secondsLeft: number;
  sessionId: string;
  busy: boolean;
  sendLinkEnabled: boolean;
  message: string;
  maxPrintCopies: number;
  animationUrl?: string | null;
  shareFilterPicker?: React.ReactNode;
  onPrint: (sessionId: string, copies?: number) => void;
  onSendLink: (sessionId: string, channel: 'email' | 'sms', target: string) => Promise<void>;
  onDone: () => void;
  onPromptOpenChange?: (open: boolean) => void;
};

/** Share + print: the finished layout, the three things a guest actually wants, and a way out. */
function ShareScreen(props: ShareScreenProps): React.JSX.Element {
  const [channel, setChannel] = useState<'email' | 'sms' | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [copies, setCopies] = useState(1);
  const [previewTab, setPreviewTab] = useState<'print' | 'animated'>('print');
  const { onPromptOpenChange } = props;

  useEffect(() => {
    onPromptOpenChange?.(channel !== null);
    return () => { onPromptOpenChange?.(false); };
  }, [channel, onPromptOpenChange]);

  useEffect(() => {
    setCopies(1);
  }, [props.sessionId]);

  useEffect(() => {
    setPreviewTab('print');
  }, [props.sessionId, props.animationUrl]);

  const send = async (target: string): Promise<void> => {
    if (!channel) return;
    setSending(true);
    setError('');
    try {
      await props.onSendLink(props.sessionId, channel, target);
      setChannel(null);
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : 'It could not be sent. Ask the operator.');
    } finally {
      setSending(false);
    }
  };

  const copyCap = Math.max(1, Math.floor(Number.isFinite(props.maxPrintCopies) ? props.maxPrintCopies : 1));
  const effectiveCopies = Math.min(copies, copyCap);
  const showAnimated = Boolean(props.animationUrl) && (previewTab === 'animated' || !props.finishedUrl);
  const percent = Math.max(0, Math.min(100, (props.secondsLeft / SHARE_SECONDS) * 100));

  const handlePrint = (): void => {
    if (effectiveCopies > 1) props.onPrint(props.sessionId, effectiveCopies);
    else props.onPrint(props.sessionId);
  };

  return (
    <div className="booth-body booth-share">
      <div className="booth-timer" aria-hidden="true"><span style={{ width: `${percent}%` }} /></div>
      <div className="booth-share-stage">
        {props.animationUrl && props.finishedUrl && (
          <div className="booth-preview-toggle" role="tablist" aria-label="Preview mode">
            <button
              type="button"
              role="tab"
              aria-selected={!showAnimated}
              className={`booth-preview-tab${!showAnimated ? ' active' : ''}`}
              onClick={() => setPreviewTab('print')}
            >
              Print
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={showAnimated}
              className={`booth-preview-tab${showAnimated ? ' active' : ''}`}
              onClick={() => setPreviewTab('animated')}
            >
              Animated
            </button>
          </div>
        )}
        {showAnimated && props.animationUrl ? (
          <img className="booth-final booth-final-animated" src={props.animationUrl} alt="Your animated loop" />
        ) : props.finishedUrl ? (
          <img className="booth-final" src={props.finishedUrl} alt="Your finished layout" />
        ) : (
          <p className="booth-empty">Your layout is still saving…</p>
        )}
        {props.shareFilterPicker && <div className="booth-share-filters">{props.shareFilterPicker}</div>}
      </div>
      <div className="booth-share-actions">
        {props.sendLinkEnabled && <>
          <button type="button" className="booth-action" onClick={() => setChannel('email')} disabled={props.busy}>
            <span className="booth-action-dot mail">{ICON_MAIL}</span><span>Email</span>
          </button>
          <button type="button" className="booth-action" onClick={() => setChannel('sms')} disabled={props.busy}>
            <span className="booth-action-dot sms">{ICON_CHAT}</span><span>SMS</span>
          </button>
        </>}
        <div className="booth-print-group">
          <button type="button" className="booth-action" onClick={handlePrint} disabled={props.busy}>
            <span className="booth-action-dot print">{ICON_PRINT}</span><span>Print</span>
          </button>
          {copyCap > 1 && (
            <div className="booth-copy-stepper" role="group" aria-label="Print copies">
              <button
                type="button"
                className="booth-stepper-btn"
                aria-label="Decrease copies"
                onClick={() => setCopies(Math.max(1, effectiveCopies - 1))}
                disabled={props.busy || effectiveCopies <= 1}
              >
                -
              </button>
              <span className="booth-stepper-value" aria-live="polite">
                {effectiveCopies} {effectiveCopies === 1 ? 'copy' : 'copies'}
              </span>
              <button
                type="button"
                className="booth-stepper-btn"
                aria-label="Increase copies"
                onClick={() => setCopies(Math.min(copyCap, effectiveCopies + 1))}
                disabled={props.busy || effectiveCopies >= copyCap}
              >
                +
              </button>
            </div>
          )}
        </div>
      </div>
      <button type="button" className="booth-primary booth-done" onClick={props.onDone}>Done</button>
      <div className="booth-share-status">
        {props.shareQrUrl && <img className="booth-share-qr" src={props.shareQrUrl} alt="QR code to download your photos" />}
        {props.printStatus && <p role="status">{props.printStatus}</p>}
        {props.shareStatus && <p>{props.shareStatus}</p>}
        {props.message && <p className="booth-error" role="alert">{props.message}</p>}
      </div>
      {channel && (
        <ContactPrompt
          channel={channel}
          busy={sending}
          error={error}
          onCancel={() => { setChannel(null); setError(''); }}
          onSubmit={(value) => void send(value)}
        />
      )}
    </div>
  );
}

type BrowseScreenProps = {
  eventName: string;
  gallery: BoothGalleryItem[];
  galleryBusy: boolean;
  busy: boolean;
  sendLinkEnabled: boolean;
  printStatus: string;
  shareStatus: string;
  message: string;
  onBack: () => void;
  onPrint: (sessionId: string) => void;
  onSendLink: (sessionId: string, channel: 'email' | 'sms', target: string) => Promise<void>;
};

/** Browse: every finished layout of this event, newest first, five across. */
function BrowseScreen({ eventName, gallery, galleryBusy, busy, sendLinkEnabled, printStatus, shareStatus, message, onBack, onPrint, onSendLink }: BrowseScreenProps): React.JSX.Element {
  const [open, setOpen] = useState<BoothGalleryItem | null>(null);
  const [channel, setChannel] = useState<'email' | 'sms' | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sentNote, setSentNote] = useState('');

  const send = async (target: string): Promise<void> => {
    if (!channel || !open) return;
    setSending(true);
    setError('');
    try {
      await onSendLink(open.sessionId, channel, target);
      setSentNote(channel === 'email' ? 'Email link sent.' : 'SMS link sent.');
      setChannel(null);
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : 'It could not be sent.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="booth-body booth-browse">
      <header className="booth-browse-head">
        <button type="button" className="booth-back" onClick={onBack} aria-label="Back to the booth">←</button>
        <h2>{eventName}</h2>
        <span className="booth-browse-count">{gallery.length} {gallery.length === 1 ? 'photo' : 'photos'}</span>
      </header>
      {galleryBusy && <p className="booth-hint" role="status">Loading the gallery…</p>}
      {!galleryBusy && gallery.length === 0 && <p className="booth-empty">No finished photos for this event yet.</p>}
      <div className="booth-grid">
        {gallery.map((item) => (
          <button key={item.id} type="button" className="booth-grid-item" onClick={() => { setOpen(item); setSentNote(''); setError(''); }} aria-label={`Photo from ${new Date(item.createdAt).toLocaleTimeString()}`}>
            <img src={item.url} alt="" loading="lazy" />
          </button>
        ))}
      </div>
      {open && (
        <div className="booth-dialog-backdrop" role="dialog" aria-modal="true" aria-label="Selected photo">
          <div className="booth-dialog booth-dialog-wide">
            <img className="booth-dialog-photo" src={open.url} alt="Selected photo" />
            {(sentNote || printStatus || shareStatus) && <p className="booth-hint" role="status">{sentNote || [printStatus, shareStatus].filter(Boolean).join(' · ')}</p>}
            {message && <p className="booth-error" role="alert">{message}</p>}
            <div className="booth-dialog-actions">
              <button type="button" className="booth-secondary" onClick={() => { setOpen(null); setChannel(null); setSentNote(''); }}>Close</button>
              {sendLinkEnabled && <>
                <button type="button" className="booth-secondary" onClick={() => setChannel('email')} disabled={busy}>Email</button>
                <button type="button" className="booth-secondary" onClick={() => setChannel('sms')} disabled={busy}>SMS</button>
              </>}
              <button type="button" className="booth-primary" onClick={() => onPrint(open.sessionId)} disabled={busy}>Print</button>
            </div>
          </div>
          {channel && (
            <ContactPrompt channel={channel} busy={sending} error={error} onCancel={() => { setChannel(null); setError(''); }} onSubmit={(value) => void send(value)} />
          )}
        </div>
      )}
    </div>
  );
}

/**
 * The booth flow: six screens, one live camera, nothing else. It is deliberately a plain props
 * component — the session, the camera and the printer live in the app — so every screen here can
 * be tested by handing it a state and watching what it does.
 */
export function BoothFlow(props: BoothFlowProps): React.JSX.Element {
  const { screen } = props;
  const cameraVisible = screen === 'start' || screen === 'capture' || screen === 'template';
  const sendLinkEnabled = props.sendLinkEnabled ?? true;
  const mirrorPreview = props.mirrorPreview ?? true;
  const liveFilterCss = props.liveFilterCss ?? 'none';
  const showFramingGuide =
    typeof props.framingAspect === 'number' &&
    Number.isFinite(props.framingAspect) &&
    props.framingAspect > 0 &&
    (screen === 'start' || screen === 'capture');

  return (
    <div className={`booth-flow booth-flow-${screen}`}>
      <video
        ref={props.videoRef}
        className={`booth-video ${cameraVisible ? 'visible' : 'hidden'}${mirrorPreview ? '' : ' unmirrored'}`}
        style={{ filter: liveFilterCss && liveFilterCss !== 'none' ? liveFilterCss : undefined }}
        autoPlay
        playsInline
        muted
        aria-label={mirrorPreview ? 'Mirrored live camera preview' : 'Live camera preview'}
      />
      {showFramingGuide && (
        <div
          className="booth-framing-guide"
          aria-hidden="true"
          style={{ aspectRatio: String(props.framingAspect), pointerEvents: 'none' }}
        />
      )}
      <div className="booth-scrim" aria-hidden="true" />
      <BoothTitleBar
        screen={screen}
        eventName={props.eventName}
        menuOpen={props.menuOpen}
        onToggleMenu={props.onToggleMenu}
        onClose={() => { window.close(); }}
      />
      {props.menuOpen && (
        <div className="booth-menu" role="menu">
          <button type="button" role="menuitem" onClick={props.onOpenBrowse}>{ICON_GRID}<span>Browse photos</span></button>
          <button type="button" role="menuitem" onClick={props.onOpenSettings}>{ICON_GEAR}<span>Settings</span></button>
          <button type="button" role="menuitem" onClick={props.onExit}>{ICON_POWER}<span>Exit booth</span></button>
        </div>
      )}
      {screen === 'start' && (
        <StartScreen
          cameraReady={props.cameraReady}
          remoteQrUrl={props.remoteQrUrl}
          onStart={props.onStart}
          message={props.message}
          captureMode={props.captureMode ?? 'photo'}
          onSelectCaptureMode={props.onSelectCaptureMode}
        />
      )}
      {screen === 'template' && (
        <TemplateScreen
          templates={props.templates}
          selectedTemplateId={props.selectedTemplateId}
          onSelectTemplate={props.onSelectTemplate}
          onNext={props.onNext}
          onBack={props.onBackTemplate}
          filterPicker={props.filterPicker}
          busy={props.busy}
        />
      )}
      {screen === 'capture' && (
        <CaptureScreen
          currentSlot={props.currentSlot}
          slotCount={props.slotCount}
          capturedSlots={props.capturedSlots}
          countdown={props.countdown}
          flash={props.flash}
          lastShotUrl={props.lastShotUrl}
        />
      )}
      {screen === 'review' && (
        <BoothReviewScreen
          photos={props.reviewPhotos ?? []}
          busy={props.busy}
          onRetakeSlot={props.onRetakeSlot}
          onContinue={props.onContinueReview}
        />
      )}
      {screen === 'processing' && <ProcessingScreen busy={props.busy} />}
      {screen === 'share' && (
        <ShareScreen
          finishedUrl={props.finishedUrl}
          shareQrUrl={props.shareQrUrl}
          shareStatus={props.shareStatus}
          printStatus={props.printStatus}
          secondsLeft={props.shareSecondsLeft}
          sessionId={props.sessionId}
          busy={props.busy}
          sendLinkEnabled={sendLinkEnabled}
          message={props.message}
          maxPrintCopies={props.maxPrintCopies ?? 1}
          animationUrl={props.animationUrl}
          shareFilterPicker={props.shareFilterPicker}
          onPrint={props.onPrint}
          onSendLink={props.onSendLink}
          onDone={props.onDone}
          onPromptOpenChange={props.onSharePromptChange}
        />
      )}
      {screen === 'browse' && (
        <BrowseScreen
          eventName={props.eventName}
          gallery={props.gallery}
          galleryBusy={props.galleryBusy}
          busy={props.busy}
          sendLinkEnabled={sendLinkEnabled}
          printStatus={props.printStatus}
          shareStatus={props.shareStatus}
          message={props.message}
          onBack={props.onCloseBrowse}
          onPrint={props.onPrint}
          onSendLink={props.onSendLink}
        />
      )}
    </div>
  );
}
