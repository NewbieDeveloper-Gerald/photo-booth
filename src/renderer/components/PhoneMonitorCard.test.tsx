// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { buildRemoteView } from '../../features/remote-guest/domain/remote-view';
import { PhoneMonitorCard } from './PhoneMonitorCard';

const baseView = buildRemoteView({
  boothScreen: 'ready',
  paused: false,
  eventName: 'Launch Party',
  welcomeText: 'Welcome',
  thankYouText: 'Thanks',
  primaryColor: '#111111',
  accentColor: '#e5a93c',
  layoutCount: 2,
  shotCount: 3,
  currentShot: 0,
  countdown: null,
  slots: [],
  shareUrl: '',
  now: 1_000,
});

describe('PhoneMonitorCard', () => {
  it('shows off state and lets the user switch the phone screen on from Studio', () => {
    const onToggle = vi.fn();
    render(
      <PhoneMonitorCard
        info={{ enabled: false, url: null, clients: 0 }}
        view={baseView}
        qrUrl=""
        error=""
        reviewImages={[]}
        finishedUrl=""
        activity={[]}
        onToggle={onToggle}
        onRotate={() => {}}
      />,
    );

    expect(screen.getByText('Phone screen is off')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Switch on' }));
    expect(onToggle).toHaveBeenCalledWith(true);
  });

  it('mirrors live capture countdown, QR pairing, and timestamped phone actions', () => {
    const capturingView = buildRemoteView({
      boothScreen: 'capturing',
      paused: false,
      eventName: 'Launch Party',
      welcomeText: 'Welcome',
      thankYouText: 'Thanks',
      primaryColor: '#111111',
      accentColor: '#e5a93c',
      layoutCount: 2,
      shotCount: 3,
      currentShot: 2,
      countdown: 3,
      slots: [],
      shareUrl: '',
      now: 2_000,
    });

    render(
      <PhoneMonitorCard
        info={{ enabled: true, url: 'http://192.168.1.10:47626/remote/token/', clients: 1 }}
        view={capturingView}
        qrUrl="data:image/png;base64,abc"
        error=""
        reviewImages={[]}
        finishedUrl=""
        activity={[{ id: 1, time: '19:15:02', label: 'Tapped Start on phone' }]}
        onToggle={() => {}}
        onRotate={() => {}}
      />,
    );

    expect(screen.getByText('Live · 1 phone connected')).toBeTruthy();
    expect(screen.getByText('Photo 2 of 3 · 3s')).toBeTruthy();
    expect(screen.getByText('Tapped Start on phone')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Pair QR' }));
    expect(screen.getByAltText('QR code to pair Booth Screen on your phone')).toBeTruthy();
  });

  it('renders a compact live phone strip for secondary tabs', () => {
    render(
      <PhoneMonitorCard
        info={{ enabled: true, url: 'http://192.168.1.10:47626/remote/token/', clients: 1 }}
        view={baseView}
        qrUrl=""
        error=""
        reviewImages={[]}
        finishedUrl=""
        activity={[{ id: 2, time: '19:20:00', label: 'Picked template' }]}
        compact
        onToggle={() => {}}
        onRotate={() => {}}
      />,
    );

    expect(screen.getByText('Phone: Home')).toBeTruthy();
    expect(screen.getByText('19:20:00 · Picked template')).toBeTruthy();
  });
});
