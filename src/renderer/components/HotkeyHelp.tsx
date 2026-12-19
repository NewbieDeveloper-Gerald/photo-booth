import React from 'react';
import { HOTKEYS, hotkeyLabel } from '../lib/hotkeys';

type HotkeyHelpProps = {
  onClose: () => void;
};

/**
 * The help screen: one row per keyboard shortcut. Reads the same list the keyboard handler uses
 * so it cannot promise a key that does nothing.
 */
export function HotkeyHelp({ onClose }: HotkeyHelpProps): React.JSX.Element {
  return (
    <div className="dialog-backdrop" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts">
      <div className="hotkey-help">
        <h2>Keyboard shortcuts</h2>
        <p className="hotkey-hint">Every shortcut needs Ctrl and Shift together, so accidental keypresses are ignored.</p>
        <ul className="hotkey-list">
          {HOTKEYS.map((hotkey) => (
            <li key={hotkey.action}>
              <kbd>{hotkeyLabel(hotkey)}</kbd>
              <span className="hotkey-label">{hotkey.label}</span>
              <span className="hotkey-description">{hotkey.description}</span>
            </li>
          ))}
        </ul>
        <button type="button" className="start-button" onClick={onClose}>Close help</button>
      </div>
    </div>
  );
}
