import React from 'react';

export type AdminSecurityCardProps = {
  pinConfigured: boolean;
  pinDraft: string;
  pinConfirm: string;
  currentPinDraft: string;
  pinError: string;
  consentText: string;
  onPinDraftChange: (value: string) => void;
  onPinConfirmChange: (value: string) => void;
  onCurrentPinChange: (value: string) => void;
  onSavePin: () => void;
  onConsentChange: (value: string) => void;
  onConsentBlur: () => void;
  onLockGuestMode: () => void;
  onOpenHelp: () => void;
  onRequestExit: () => void;
};

export function AdminSecurityCard(props: AdminSecurityCardProps): React.JSX.Element {
  return (
    <details className="admin-security-card admin-setup" aria-label="Operator security" {...(props.pinConfigured ? {} : { open: true })}>
      {props.pinConfigured && <summary className="admin-setup-summary"><div><p className="eyebrow">OPERATOR</p><h2>Admin access &amp; consent</h2></div></summary>}
      {!props.pinConfigured ? <>
        <p className="eyebrow">FIRST-TIME SETUP</p>
        <h2>Create admin PIN</h2>
        <p>Set a PIN before starting guest sessions. Use 6 to 12 digits and keep it private.</p>
        <label>New PIN<input aria-label="New admin PIN" type="password" inputMode="numeric" maxLength={12} autoComplete="new-password" value={props.pinDraft} onChange={(e) => props.onPinDraftChange(e.target.value.replace(/\D/g, ''))} /></label>
        <label>Confirm PIN<input aria-label="Confirm admin PIN" type="password" inputMode="numeric" maxLength={12} autoComplete="new-password" value={props.pinConfirm} onChange={(e) => props.onPinConfirmChange(e.target.value.replace(/\D/g, ''))} /></label>
        <button type="button" onClick={props.onSavePin}>Save admin PIN</button>
      </> : <>
        <label>Current PIN<input aria-label="Current admin PIN" type="password" inputMode="numeric" maxLength={12} autoComplete="current-password" value={props.currentPinDraft} onChange={(e) => props.onCurrentPinChange(e.target.value.replace(/\D/g, ''))} /></label>
        <label>New PIN<input aria-label="Replacement admin PIN" type="password" inputMode="numeric" maxLength={12} autoComplete="new-password" value={props.pinDraft} onChange={(e) => props.onPinDraftChange(e.target.value.replace(/\D/g, ''))} /></label>
        <label>Confirm new PIN<input aria-label="Confirm replacement PIN" type="password" inputMode="numeric" maxLength={12} autoComplete="new-password" value={props.pinConfirm} onChange={(e) => props.onPinConfirmChange(e.target.value.replace(/\D/g, ''))} /></label>
        <button type="button" onClick={props.onSavePin}>Change admin PIN</button>
        <label>Consent notice shown before every session<textarea aria-label="Consent notice wording" maxLength={1200} value={props.consentText} onChange={(e) => props.onConsentChange(e.target.value)} onBlur={props.onConsentBlur} /></label>
        <p className="consent-retention-note">This is the booth-wide notice. An event with its own consent wording uses that instead.</p>
        <button type="button" onClick={props.onLockGuestMode}>Lock guest mode</button>
        <button type="button" className="secondary-button" onClick={props.onOpenHelp}>Keyboard shortcuts</button>
        <button type="button" className="secondary-button" onClick={props.onRequestExit}>Exit booth…</button>
      </>}
      {props.pinError && <p className="pin-error" role="alert">{props.pinError}</p>}
    </details>
  );
}
