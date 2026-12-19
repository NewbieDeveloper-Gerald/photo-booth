// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { HotkeyHelp } from './HotkeyHelp';
import { HOTKEYS, hotkeyLabel } from '../lib/hotkeys';

describe('HotkeyHelp', () => {
  it('lists every keyboard shortcut with its label, so the help cannot drift from the handler', () => {
    render(<HotkeyHelp onClose={() => {}} />);
    const dialog = screen.getByLabelText('Keyboard shortcuts');
    for (const hotkey of HOTKEYS) {
      expect(dialog.textContent).toContain(hotkeyLabel(hotkey));
      expect(dialog.textContent).toContain(hotkey.label);
    }
  });

  it('closes on request', () => {
    const onClose = vi.fn();
    render(<HotkeyHelp onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Close help' }));
    expect(onClose).toHaveBeenCalled();
  });
});
