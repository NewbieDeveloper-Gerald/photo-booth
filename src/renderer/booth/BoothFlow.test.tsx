// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BoothFlow, SHARE_SECONDS, type BoothFlowProps } from './BoothFlow';
import type { BoothTemplate } from './booth-types';

const templates: BoothTemplate[] = [
  { id: 'double-3', name: 'Double strip', pageLabel: '2 × 6 in strip', pageAspect: 1 / 3, footer: 'Solid Café', boxes: [{ x: 6, y: 6, width: 88, height: 26 }] },
  { id: 'stack-2', name: 'Two large', pageLabel: '2 × 6 in strip', pageAspect: 1 / 3, footer: null, boxes: [{ x: 6, y: 6, width: 88, height: 44 }, { x: 6, y: 50, width: 88, height: 44 }] },
];

function props(overrides: Partial<BoothFlowProps> = {}): BoothFlowProps {
  return {
    screen: 'start',
    eventName: 'Solid Café',
    templates,
    selectedTemplateId: 'double-3',
    onSelectTemplate: vi.fn(),
    videoRef: { current: null },
    cameraReady: true,
    countdown: null,
    flash: false,
    lastShotUrl: null,
    currentSlot: 1,
    slotCount: 2,
    capturedSlots: 0,
    finishedUrl: null,
    shareQrUrl: null,
    shareStatus: '',
    printStatus: '',
    shareSecondsLeft: SHARE_SECONDS,
    busy: false,
    sessionId: 'session-1',
    gallery: [],
    galleryBusy: false,
    remoteQrUrl: null,
    menuOpen: false,
    onToggleMenu: vi.fn(),
    message: '',
    onStart: vi.fn(),
    onNext: vi.fn(),
    onDone: vi.fn(),
    onPrint: vi.fn(),
    onSendLink: vi.fn(async () => undefined),
    onOpenBrowse: vi.fn(),
    onCloseBrowse: vi.fn(),
    onOpenSettings: vi.fn(),
    onExit: vi.fn(),
    ...overrides,
  };
}

describe('booth flow (six screens)', () => {
  it('STARTS with one big camera button and the phone QR', () => {
    const onStart = vi.fn();
    render(<BoothFlow {...props({ remoteQrUrl: 'data:image/png;base64,qr', onStart })} />);
    expect(screen.getByText('SOLID CAFÉ · START')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Start a photo session' }));
    expect(onStart).toHaveBeenCalled();
    expect(screen.getByText('Scan with your camera app to control from your phone')).toBeDefined();
  });

  it('says so when there is no camera instead of showing a dead button', () => {
    render(<BoothFlow {...props({ cameraReady: false })} />);
    expect(screen.getByText('Waiting for the camera…')).toBeDefined();
  });

  it('opens the menu with Browse, Settings and Exit', () => {
    const onOpenBrowse = vi.fn();
    const onOpenSettings = vi.fn();
    const onExit = vi.fn();
    render(<BoothFlow {...props({ menuOpen: true, onOpenBrowse, onOpenSettings, onExit })} />);
    fireEvent.click(screen.getByRole('menuitem', { name: /Browse photos/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Settings/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Exit booth/ }));
    expect([onOpenBrowse, onOpenSettings, onExit].map((fn) => fn.mock.calls.length)).toEqual([1, 1, 1]);
  });

  it('CHOOSES a template: a carousel, the selected one highlighted, and Next', () => {
    const onSelectTemplate = vi.fn();
    const onNext = vi.fn();
    render(<BoothFlow {...props({ screen: 'template', onSelectTemplate, onNext })} />);
    expect(screen.getByText('SOLID CAFÉ · START · CHOOSE TEMPLATE')).toBeDefined();
    expect(screen.getByRole('option', { name: /Double strip/ }).getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('option', { name: /Two large/ }));
    expect(onSelectTemplate).toHaveBeenCalledWith('stack-2');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(onNext).toHaveBeenCalled();
  });

  it('steps through templates with the arrows and the keyboard', () => {
    const onSelectTemplate = vi.fn();
    render(<BoothFlow {...props({ screen: 'template', onSelectTemplate })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Next template' }));
    expect(onSelectTemplate).toHaveBeenCalledWith('stack-2');
    onSelectTemplate.mockClear();
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(onSelectTemplate).toHaveBeenCalledWith('stack-2');
    onSelectTemplate.mockClear();
    // Wrapping backwards from the first template lands on the last one.
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(onSelectTemplate).toHaveBeenCalledWith('stack-2');
  });

  it('COUNTS DOWN over the live preview and shows which photo is next', () => {
    render(<BoothFlow {...props({ screen: 'capture', countdown: 2, currentSlot: 2, capturedSlots: 1 })} />);
    expect(screen.getByText('Photo 2 of 2')).toBeDefined();
    expect(screen.getByText('2')).toBeDefined();
    expect(document.querySelector('.booth-flash')).toBeNull();
  });

  it('flashes the screen when the shutter fires', () => {
    render(<BoothFlow {...props({ screen: 'capture', flash: true })} />);
    expect(document.querySelector('.booth-flash')).not.toBeNull();
  });

  it('PROCESSES with a message, never a blank screen', () => {
    render(<BoothFlow {...props({ screen: 'processing', busy: true })} />);
    expect(screen.getByText('Putting your photos together…')).toBeDefined();
    expect(screen.getByRole('status')).toBeDefined();
  });

  it('SHARES and prints: Email and Print reach the app, Done returns to Start', async () => {
    const onPrint = vi.fn();
    const onSendLink = vi.fn(async () => undefined);
    const onDone = vi.fn();
    render(<BoothFlow {...props({ screen: 'share', finishedUrl: 'blob:finished', onPrint, onSendLink, onDone, printStatus: 'Printing 1 copy…' })} />);

    fireEvent.click(screen.getByRole('button', { name: 'Print' }));
    expect(onPrint).toHaveBeenCalledWith('session-1');
    expect(screen.getByText('Printing 1 copy…')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Email' }));
    const field = screen.getByLabelText('Email address');
    fireEvent.change(field, { target: { value: 'guest@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(onSendLink).toHaveBeenCalledWith('session-1', 'email', 'guest@example.com'));

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onDone).toHaveBeenCalled();
  });

  it('refuses to send a link to something that is not an email address', () => {
    const onSendLink = vi.fn(async () => undefined);
    render(<BoothFlow {...props({ screen: 'share', finishedUrl: 'blob:finished', onSendLink })} />);
    expect(screen.queryByRole('button', { name: 'SMS' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Email' }));
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'not-an-email' } });
    expect((screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('BROWSES the finished layouts and can print or send one from there', () => {
    const onPrint = vi.fn();
    const gallery = [{ id: 'o1', sessionId: 'session-9', createdAt: new Date('2026-12-04T19:30:00Z').toISOString(), url: 'data:image/jpeg;base64,aa' }];
    render(<BoothFlow {...props({ screen: 'browse', gallery, onPrint })} />);
    expect(screen.getByText('Solid Café')).toBeDefined();
    expect(screen.getByText('1 photo')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: /Photo from/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Print' }));
    expect(onPrint).toHaveBeenCalledWith('session-9');
  });

  it('shows the share timer as a bar that shrinks', () => {
    const { container } = render(<BoothFlow {...props({ screen: 'share', shareSecondsLeft: SHARE_SECONDS / 2 })} />);
    const bar = container.querySelector('.booth-timer span') as HTMLElement;
    expect(bar.style.width).toBe('50%');
  });

  it('switches capture mode between Photo, GIF and Boomerang on Start', () => {
    const onSelectCaptureMode = vi.fn();
    render(<BoothFlow {...props({ screen: 'start', captureMode: 'photo', onSelectCaptureMode })} />);

    const group = screen.getByRole('radiogroup', { name: 'Capture mode' });
    expect(group).toBeDefined();
    expect(screen.getByRole('radio', { name: /Photo/ }).getAttribute('aria-checked')).toBe('true');

    fireEvent.click(screen.getByRole('radio', { name: /GIF/ }));
    expect(onSelectCaptureMode).toHaveBeenCalledWith('gif');

    fireEvent.click(screen.getByRole('radio', { name: /Boomerang/ }));
    expect(onSelectCaptureMode).toHaveBeenCalledWith('boomerang');
  });

  it('applies mirrorPreview, liveFilterCss and framing guide to the live camera preview', () => {
    const { container, rerender } = render(
      <BoothFlow {...props({ screen: 'start', mirrorPreview: false, liveFilterCss: 'grayscale(1)', framingAspect: 1.5 })} />,
    );
    const video = container.querySelector('video') as HTMLVideoElement;
    expect(video.className).toContain('unmirrored');
    expect(video.style.filter).toBe('grayscale(1)');
    const guide = container.querySelector('.booth-framing-guide') as HTMLElement;
    expect(guide).not.toBeNull();
    expect(guide.style.aspectRatio).toBe('1.5');

    rerender(<BoothFlow {...props({ screen: 'share', mirrorPreview: true, liveFilterCss: 'none', framingAspect: 1.5 })} />);
    expect(container.querySelector('.booth-framing-guide')).toBeNull();
  });

  it('shows GET READY and SMILE! pose cues during the countdown', () => {
    const { rerender } = render(<BoothFlow {...props({ screen: 'capture', countdown: 3 })} />);
    expect(screen.getByText('GET READY')).toBeDefined();

    rerender(<BoothFlow {...props({ screen: 'capture', countdown: 1 })} />);
    expect(screen.getByText('SMILE!')).toBeDefined();

    rerender(<BoothFlow {...props({ screen: 'capture', countdown: null })} />);
    expect(screen.queryByText('GET READY')).toBeNull();
    expect(screen.queryByText('SMILE!')).toBeNull();
  });

  it('steps print copies up to maxPrintCopies on Share and resets on a new session', () => {
    const onPrint = vi.fn();
    const { rerender } = render(
      <BoothFlow {...props({ screen: 'share', sessionId: 'session-1', finishedUrl: 'blob:finished', maxPrintCopies: 3, onPrint })} />,
    );

    const dec = screen.getByRole('button', { name: 'Decrease copies' }) as HTMLButtonElement;
    const inc = screen.getByRole('button', { name: 'Increase copies' }) as HTMLButtonElement;
    expect(dec.disabled).toBe(true);
    expect(screen.getByText('1 copy')).toBeDefined();

    fireEvent.click(inc);
    fireEvent.click(inc);
    expect(screen.getByText('3 copies')).toBeDefined();
    expect(inc.disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Print' }));
    expect(onPrint).toHaveBeenCalledWith('session-1', 3);

    rerender(
      <BoothFlow {...props({ screen: 'share', sessionId: 'session-2', finishedUrl: 'blob:finished-2', maxPrintCopies: 3, onPrint })} />,
    );
    expect(screen.getByText('1 copy')).toBeDefined();
  });

  it('toggles between Print and Animated preview and renders shareFilterPicker on Share', () => {
    render(
      <BoothFlow
        {...props({
          screen: 'share',
          finishedUrl: 'blob:finished',
          animationUrl: 'blob:loop.gif',
          shareFilterPicker: <div data-testid="share-filters">Filters</div>,
        })}
      />,
    );

    expect(screen.getByTestId('share-filters')).toBeDefined();
    expect(screen.getByAltText('Your finished layout').getAttribute('src')).toBe('blob:finished');

    fireEvent.click(screen.getByRole('tab', { name: 'Animated' }));
    expect(screen.getByAltText('Your animated loop').getAttribute('src')).toBe('blob:loop.gif');

    fireEvent.click(screen.getByRole('tab', { name: 'Print' }));
    expect(screen.getByAltText('Your finished layout').getAttribute('src')).toBe('blob:finished');
    expect(screen.queryByAltText('Your finished print')).toBeNull();
  });

  it('lets guests review photos, choose Retake or Keep per slot, and proceed with Done / Continue', () => {
    const onRetakeSlot = vi.fn();
    const onContinueReview = vi.fn();
    render(
      <BoothFlow
        {...props({
          screen: 'review',
          reviewPhotos: [
            { slotNumber: 1, url: 'blob:slot-1' },
            { slotNumber: 2, url: 'blob:slot-2' },
          ],
          onRetakeSlot,
          onContinueReview,
        })}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Review photo 2' }));
    expect(screen.getByRole('dialog', { name: 'Photo 2 options' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onRetakeSlot).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Review photo 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Retake' }));
    expect(onRetakeSlot).toHaveBeenCalledWith(1);

    fireEvent.click(screen.getByRole('button', { name: 'Done / Continue' }));
    expect(onContinueReview).toHaveBeenCalledTimes(1);
  });
});
