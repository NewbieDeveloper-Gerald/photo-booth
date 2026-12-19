// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';

describe('App minimalist tabbed workspace', () => {
  it('opens on Studio and keeps the camera video mounted across tab switches', async () => {
    render(<App />);

    expect(screen.getByRole('tab', { name: 'Studio' }).getAttribute('aria-selected')).toBe('true');
    await waitFor(() => expect(screen.getByText('Default Event')).toBeTruthy());

    const video = screen.getByLabelText('Mirrored live camera preview');
    expect(video.closest('[hidden]')).toBeNull();
    expect(screen.getByRole('button', { name: /start session/i })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Live phone monitor' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /set up pin/i })).toBeNull();
    expect(screen.queryByText(/admin pin/i)).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Sharing' }));
    expect(screen.getByRole('tab', { name: 'Sharing' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('heading', { name: /sharing & phone screen/i })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Live phone activity' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /create admin pin/i })).toBeNull();
    expect(screen.getByLabelText('Mirrored live camera preview')).toBe(video);
    expect(video.closest('[hidden]')).not.toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Event' }));
    expect(screen.getByRole('heading', { name: /event details/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Hardware' }));
    expect(screen.getByRole('heading', { name: 'Hardware' })).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Studio' }));
    expect(screen.getByRole('radio', { name: 'Photo' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('radio', { name: 'Boomerang' }));
    expect(screen.getByRole('radio', { name: 'Boomerang' }).getAttribute('aria-checked')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: /mirror on/i }));
    expect(video.className).toContain('unmirrored');

    fireEvent.click(screen.getByRole('button', { name: /^gallery/i }));
    expect(screen.getByRole('dialog', { name: 'Session gallery' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Session gallery' })).toBeNull();
  });
});
