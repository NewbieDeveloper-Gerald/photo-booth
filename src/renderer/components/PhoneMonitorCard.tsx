import React, { useState } from 'react';
import type { RemoteServerInfo, RemoteView } from '../../shared/types/remote-guest';

export type PhoneActivityEntry = {
  id: number;
  time: string;
  label: string;
};

export type PhoneMonitorCardProps = {
  info: RemoteServerInfo | null;
  view: RemoteView;
  qrUrl: string;
  error: string;
  busy?: boolean;
  reviewImages: Array<{ slotNumber: number; url: string }>;
  finishedUrl: string;
  activity: PhoneActivityEntry[];
  compact?: boolean;
  onToggle: (enabled: boolean) => void;
  onRotate: () => void;
};

const STAGE_LABELS: Record<RemoteView['stage'], string> = {
  off: 'Off',
  busy: 'Busy',
  ready: 'Home',
  template: 'Template picker',
  capturing: 'Capturing',
  review: 'Review',
  finished: 'Finished',
  paused: 'Paused',
};

function stageDetail(view: RemoteView): string {
  if (view.stage === 'capturing') {
    const shot = view.currentShot > 0 ? `Photo ${view.currentShot} of ${view.shotCount}` : 'Preparing shot';
    return view.countdown !== null ? `${shot} · ${view.countdown}s` : shot;
  }
  if (view.stage === 'template') {
    return `${view.templates.length} ${view.templates.length === 1 ? 'template' : 'templates'} on screen`;
  }
  if (view.stage === 'review') {
    const filled = view.slots.filter((slot) => slot.filled).length;
    return `${filled} ${filled === 1 ? 'photo' : 'photos'} ready to keep or retake`;
  }
  return view.message;
}

/**
 * Live Phone Monitor: shows the phone's real-time screen state, previews, and action feed inside
 * the laptop workspace so setup and phone activity stay visible side-by-side.
 */
export function PhoneMonitorCard({
  info, view, qrUrl, error, busy = false, reviewImages, finishedUrl, activity, compact = false, onToggle, onRotate,
}: PhoneMonitorCardProps): React.JSX.Element {
  const [showQr, setShowQr] = useState(false);
  const enabled = Boolean(info?.enabled);
  const clients = info?.clients ?? 0;
  const effectiveStage: RemoteView['stage'] = enabled ? view.stage : 'off';
  const statusLabel = !enabled
    ? 'Phone screen off'
    : clients > 0
      ? `Live · ${clients} ${clients === 1 ? 'phone' : 'phones'} connected`
      : 'Waiting for phone to connect';

  if (compact) {
    const latest = activity[0];
    return (
      <section className="phone-strip" aria-label="Live phone activity">
        <div className="phone-strip-main">
          <span className={`connection-dot ${enabled && clients > 0 ? 'online' : ''}`} aria-hidden="true" />
          <strong>Phone: {STAGE_LABELS[effectiveStage]}</strong>
          <span className="phone-strip-detail">{enabled ? stageDetail(view) : statusLabel}</span>
          {latest && <span className="phone-strip-event mono-readout">{latest.time} · {latest.label}</span>}
        </div>
        <div className="phone-strip-actions">
          <button type="button" className="secondary-button" disabled={busy} onClick={() => onToggle(!enabled)}>
            {enabled ? 'Switch off' : 'Switch on'}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="phone-monitor-card" aria-label="Live phone monitor">
      <div className="phone-monitor-head">
        <div className="phone-monitor-title">
          <span className={`connection-dot ${enabled && clients > 0 ? 'online' : ''}`} aria-hidden="true" />
          <h2>Live phone monitor</h2>
          <span className="phone-monitor-badge">{statusLabel}</span>
        </div>
        <div className="phone-monitor-actions">
          {enabled && qrUrl && (
            <button type="button" className="secondary-button" onClick={() => setShowQr((open) => !open)}>
              {showQr ? 'Hide QR' : 'Pair QR'}
            </button>
          )}
          {enabled && (
            <button type="button" className="secondary-button" disabled={busy} onClick={onRotate}>
              New link
            </button>
          )}
          <button type="button" className="secondary-button" disabled={busy} onClick={() => onToggle(!enabled)}>
            {enabled ? 'Switch off' : 'Switch on'}
          </button>
        </div>
      </div>

      {error && <p className="queue-error" role="alert">{error}</p>}

      {showQr && enabled && qrUrl && (
        <div className="phone-monitor-qr">
          <img src={qrUrl} alt="QR code to pair Booth Screen on your phone" />
          <div>
            <strong>Scan once in Booth Screen on your phone</strong>
            <span>Same Wi-Fi as this laptop. After scanning, the phone saves the link and stays live while you edit settings here.</span>
          </div>
        </div>
      )}

      <div className="phone-monitor-body">
        <div className={`phone-screen-frame stage-${effectiveStage}`} aria-label="Mirrored phone stage">
          <div className="phone-screen-bar">
            <span className="phone-screen-stage">{STAGE_LABELS[effectiveStage]}</span>
            <span className="mono-readout">{view.eventName || 'Boothwright'}</span>
          </div>
          {!enabled ? (
            <div className="phone-screen-empty">
              <strong>Phone screen is off</strong>
              <span>Click Switch on to connect your phone and mirror its live state here.</span>
            </div>
          ) : effectiveStage === 'capturing' ? (
            <div className="phone-screen-center">
              <strong className="phone-screen-countdown mono-readout">{view.countdown ?? '•'}</strong>
              <span>{stageDetail(view)}</span>
            </div>
          ) : effectiveStage === 'review' && reviewImages.length > 0 ? (
            <div className="phone-screen-thumbs">
              {reviewImages.map((image) => (
                <figure key={image.slotNumber} className="phone-screen-thumb">
                  <img src={image.url} alt={`Phone review photo ${image.slotNumber}`} />
                  <figcaption>{image.slotNumber}</figcaption>
                </figure>
              ))}
            </div>
          ) : effectiveStage === 'finished' && finishedUrl ? (
            <div className="phone-screen-finished">
              <img src={finishedUrl} alt="Finished layout shown on phone" />
              <span>{view.message}</span>
            </div>
          ) : (
            <div className="phone-screen-center">
              <strong>{STAGE_LABELS[effectiveStage]}</strong>
              <span>{stageDetail(view)}</span>
            </div>
          )}
        </div>

        <div className="phone-activity-feed" aria-label="Phone activity log">
          <h3>Recent phone activity</h3>
          {activity.length === 0 ? (
            <p className="phone-activity-empty">
              {enabled ? 'Waiting for taps on the phone…' : 'Switch on the phone screen to watch taps in real time.'}
            </p>
          ) : (
            <ul>
              {activity.map((entry) => (
                <li key={entry.id}>
                  <span className="mono-readout">{entry.time}</span>
                  <span>{entry.label}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
