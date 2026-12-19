import React, { useEffect, useState } from 'react';
import type { BoothGalleryItem } from '../booth/booth-types';
import { ConfirmAction } from './ConfirmAction';

export type StudioGalleryDrawerProps = {
  open: boolean;
  eventName: string;
  items: BoothGalleryItem[];
  busy: boolean;
  maxCopies: number;
  canPrint: boolean;
  onClose: () => void;
  onRefresh: () => void;
  onPrint: (sessionId: string, copies: number) => void;
  onDelete?: (sessionId: string) => void;
};

function formatTime(createdAt: string): string {
  const date = new Date(createdAt);
  return Number.isNaN(date.getTime()) ? createdAt : date.toLocaleTimeString();
}

/**
 * Operator session gallery drawer: browse recent prints from the Studio tab without locking into
 * kiosk mode, adjust copy count up to the event cap, reprint, or remove a session.
 */
export function StudioGalleryDrawer({
  open,
  eventName,
  items,
  busy,
  maxCopies,
  canPrint,
  onClose,
  onRefresh,
  onPrint,
  onDelete,
}: StudioGalleryDrawerProps): React.JSX.Element | null {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [copies, setCopies] = useState(1);

  useEffect(() => {
    if (!open) {
      setSelectedId(null);
      setCopies(1);
      return;
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const copyCap = Math.max(1, Math.floor(Number.isFinite(maxCopies) ? maxCopies : 1));
  const selected = items.find((item) => item.id === selectedId) ?? null;
  const effectiveCopies = Math.min(copies, copyCap);

  const selectItem = (id: string): void => {
    setSelectedId(id);
    setCopies(1);
  };

  return (
    <div
      className="modal-backdrop studio-gallery-backdrop"
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <section className="studio-gallery-drawer" role="dialog" aria-modal="true" aria-label="Session gallery">
        <header className="studio-gallery-header">
          <div className="studio-gallery-title">
            <h2>{eventName}</h2>
            <span className="studio-gallery-count">
              {items.length} {items.length === 1 ? 'photo' : 'photos'}
            </span>
          </div>
          <div className="studio-gallery-header-actions">
            <button type="button" className="secondary-button" onClick={onRefresh} disabled={busy}>
              Refresh
            </button>
            <button type="button" className="secondary-button" onClick={onClose}>
              Close
            </button>
          </div>
        </header>

        <div className="studio-gallery-body">
          {busy && items.length === 0 && (
            <p className="studio-gallery-empty" role="status">Loading gallery…</p>
          )}
          {!busy && items.length === 0 && (
            <p className="studio-gallery-empty">No finished photos for this event yet.</p>
          )}
          {items.length > 0 && (
            <div className="studio-gallery-grid">
              {items.map((item) => {
                const isSelected = selected?.id === item.id;
                const time = formatTime(item.createdAt);
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`studio-gallery-thumb${isSelected ? ' selected' : ''}`}
                    aria-pressed={isSelected}
                    aria-label={`Photo from ${time}`}
                    onClick={() => selectItem(item.id)}
                  >
                    <img src={item.url} alt="" loading="lazy" />
                    <span className="studio-gallery-time">{time}</span>
                  </button>
                );
              })}
            </div>
          )}

          {selected && (
            <div className="studio-gallery-detail">
              <img
                className="studio-gallery-preview"
                src={selected.url}
                alt={`Photo from ${formatTime(selected.createdAt)}`}
              />
              <div className="studio-gallery-actions">
                <div className="copy-stepper" role="group" aria-label="Print copies">
                  <button
                    type="button"
                    className="secondary-button copy-stepper-btn"
                    aria-label="Decrease copies"
                    onClick={() => setCopies(Math.max(1, effectiveCopies - 1))}
                    disabled={busy || effectiveCopies <= 1}
                  >
                    -
                  </button>
                  <span className="copy-stepper-value" aria-live="polite">
                    {effectiveCopies} {effectiveCopies === 1 ? 'copy' : 'copies'}
                  </span>
                  <button
                    type="button"
                    className="secondary-button copy-stepper-btn"
                    aria-label="Increase copies"
                    onClick={() => setCopies(Math.min(copyCap, effectiveCopies + 1))}
                    disabled={busy || effectiveCopies >= copyCap}
                  >
                    +
                  </button>
                </div>
                <button
                  type="button"
                  className="start-button"
                  onClick={() => onPrint(selected.sessionId, effectiveCopies)}
                  disabled={busy || !canPrint}
                >
                  Print
                </button>
                {onDelete && (
                  <ConfirmAction
                    key={selected.id}
                    label="Delete"
                    question="Delete this session and its photos?"
                    confirmLabel="Yes, delete"
                    onConfirm={() => onDelete(selected.sessionId)}
                    disabled={busy}
                  />
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
