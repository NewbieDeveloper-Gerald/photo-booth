import React from 'react';

export type AdminSecurityCardProps = {
  pinConfigured: boolean;
  pinDraft: string;
  pinConfirm: string;
  currentPinDraft: string;
  pinError: string;
  onPinDraftChange: (value: string) => void;
  onPinConfirmChange: (value: string) => void;
  onCurrentPinChange: (value: string) => void;
  onSavePin: () => void;
  onLockGuestMode: () => void;
  onOpenHelp: () => void;
  onRequestExit: () => void;
};

export function AdminSecurityCard(props: AdminSecurityCardProps): React.JSX.Element {
  return (
    <section className="admin-security-card admin-setup" aria-label="Operator security">
      {!props.pinConfigured ? <>
        <h2>Create admin PIN</h2>
        <p className="consent-retention-note">Set a 6–12 digit PIN before starting guest sessions. Keep it private.</p>
        <label>New PIN<input aria-label="New admin PIN" type="password" inputMode="numeric" maxLength={12} autoComplete="new-password" value={props.pinDraft} onChange={(e) => props.onPinDraftChange(e.target.value.replace(/\D/g, ''))} /></label>
        <label>Confirm PIN<input aria-label="Confirm admin PIN" type="password" inputMode="numeric" maxLength={12} autoComplete="new-password" value={props.pinConfirm} onChange={(e) => props.onPinConfirmChange(e.target.value.replace(/\D/g, ''))} /></label>
        <div className="admin-actions"><button type="button" onClick={props.onSavePin}>Save admin PIN</button></div>
      </> : <>
        <h2>Admin PIN</h2>
        <label>Current PIN<input aria-label="Current admin PIN" type="password" inputMode="numeric" maxLength={12} autoComplete="current-password" value={props.currentPinDraft} onChange={(e) => props.onCurrentPinChange(e.target.value.replace(/\D/g, ''))} /></label>
        <label>New PIN<input aria-label="Replacement admin PIN" type="password" inputMode="numeric" maxLength={12} autoComplete="new-password" value={props.pinDraft} onChange={(e) => props.onPinDraftChange(e.target.value.replace(/\D/g, ''))} /></label>
        <label>Confirm new PIN<input aria-label="Confirm replacement PIN" type="password" inputMode="numeric" maxLength={12} autoComplete="new-password" value={props.pinConfirm} onChange={(e) => props.onPinConfirmChange(e.target.value.replace(/\D/g, ''))} /></label>
        <div className="admin-actions"><button type="button" onClick={props.onSavePin}>Change admin PIN</button></div>
        <div className="admin-actions">
          <button type="button" onClick={props.onLockGuestMode}>Lock guest mode</button>
          <button type="button" className="secondary-button" onClick={props.onOpenHelp}>Keyboard shortcuts</button>
          <button type="button" className="secondary-button" onClick={props.onRequestExit}>Exit booth…</button>
        </div>
      </>}
      {props.pinError && <p className="pin-error" role="alert">{props.pinError}</p>}
    </section>
  );
}
