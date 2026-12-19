import { describe, expect, it } from 'vitest';
import {
  allowedRemoteCommands, buildRemoteView, isRemoteCommandAllowed, offRemoteView, parseRemoteCommand, remoteViewSignature,
  type RemoteViewInput,
} from './remote-view';

const base: RemoteViewInput = {
  boothScreen: 'ready',
  operatorWorking: false,
  paused: false,
  eventName: 'Ana & Ben',
  welcomeText: 'Welcome!',
  thankYouText: 'Thank you!',
  primaryColor: '#123456',
  accentColor: '#abcdef',
  layoutCount: 2,
  templates: [
    { id: 'double-strip-3', name: '3 photos · 2 strips', shots: 3, pageLabel: '4 × 6 in', pageAspect: 2 / 3, boxes: [{ x: 5, y: 5, width: 40, height: 28, slotNumber: 1 }] },
  ],
  selectedTemplateId: 'double-strip-3',
  shotCount: 3,
  currentShot: 0,
  countdown: null,
  slots: [{ slotNumber: 1, photoId: 'photo-1', version: 1 }, { slotNumber: 2, photoId: null, version: 0 }],
  hasFinishedImage: false,
  shareUrl: '',
  now: 1_000,
};
const input = (overrides: Partial<RemoteViewInput> = {}): RemoteViewInput => ({ ...base, ...overrides });

describe('the tablet view (F22)', () => {
  it('shows the start screen only when nobody is working on the booth', () => {
    expect(buildRemoteView(input())).toMatchObject({ stage: 'ready', message: 'Tap the camera to start.' });
    expect(buildRemoteView(input({ operatorWorking: true }))).toMatchObject({ stage: 'busy', slots: [], countdown: null });
    expect(buildRemoteView(input({ operatorWorking: true, boothScreen: 'review' })).stage).toBe('busy');
  });

  it('shows template selection and paused state cleanly without any consent modal', () => {
    expect(buildRemoteView(input({ paused: true })).stage).toBe('paused');
    const tpl = buildRemoteView(input({ boothScreen: 'template' }));
    expect(tpl.stage).toBe('template');
    expect(tpl.templates).toHaveLength(1);
  });

  it('mirrors the shooting sequence with the countdown and the shot number', () => {
    const counting = buildRemoteView(input({ boothScreen: 'capturing', currentShot: 2, countdown: 3, shotCount: 4 }));
    expect(counting).toMatchObject({ stage: 'capturing', currentShot: 2, countdown: 3, shotCount: 4, message: 'Look at the camera!' });
    expect(buildRemoteView(input({ boothScreen: 'capturing', currentShot: 2, countdown: null })).message).toBe('Photo 2 of 3');
  });

  it('lists the session photos for per-slot retake, and says when finished photos are ready', () => {
    const review = buildRemoteView(input({ boothScreen: 'review' }));
    expect(review.stage).toBe('review');
    expect(review.slots).toEqual([{ slotNumber: 1, filled: true, version: 1 }, { slotNumber: 2, filled: false, version: 0 }]);
    expect(buildRemoteView(input({ boothScreen: 'finished', shareUrl: 'https://x/y', hasFinishedImage: true })).message).toBe('Your photos are ready.');
    expect(buildRemoteView(input({ boothScreen: 'finished' })).message).toBe('Your photos are ready at the booth.');
  });

  it('turns the screen off in a way the tablet can read', () => {
    expect(offRemoteView(5)).toMatchObject({ stage: 'off', updatedAt: 5, slots: [] });
  });
});

describe('tablet commands (F22)', () => {
  it('accepts only the whitelisted guest commands', () => {
    for (const type of ['start', 'continue', 'done', 'reprint']) expect(parseRemoteCommand({ type })).toEqual({ type });
    expect(parseRemoteCommand({ type: 'selectTemplate', layoutId: 'double-strip-3' })).toEqual({ type: 'selectTemplate', layoutId: 'double-strip-3' });
    expect(parseRemoteCommand({ type: 'selectTemplate', layoutId: '../bad' })).toBeNull();
    expect(parseRemoteCommand({ type: 'consent' })).toBeNull();
    expect(parseRemoteCommand({ type: 'retake', slotNumber: 2 }, 3)).toEqual({ type: 'retake', slotNumber: 2 });
    expect(parseRemoteCommand({ type: 'retake', slotNumber: 0 }, 3)).toBeNull();
    expect(parseRemoteCommand({ type: 'retake', slotNumber: 4 }, 3)).toBeNull();
    expect(parseRemoteCommand({ type: 'retake', slotNumber: 1.5 }, 3)).toBeNull();
    expect(parseRemoteCommand({ type: 'retake' }, 3)).toBeNull();
  });

  it('refuses anything that is not a known command', () => {
    expect(parseRemoteCommand(null)).toBeNull();
    expect(parseRemoteCommand('start')).toBeNull();
    expect(parseRemoteCommand({ type: 'delete-everything' })).toBeNull();
    expect(parseRemoteCommand({ type: 'set-admin-pin' })).toBeNull();
    expect(parseRemoteCommand({})).toBeNull();
  });

  it('lets each stage offer only its own commands', () => {
    expect(allowedRemoteCommands(buildRemoteView(input()))).toEqual(['start']);
    expect(allowedRemoteCommands(buildRemoteView(input({ boothScreen: 'template' })))).toEqual(['selectTemplate']);
    expect(allowedRemoteCommands(buildRemoteView(input({ boothScreen: 'review' })))).toEqual(['retake', 'continue']);
    expect(allowedRemoteCommands(buildRemoteView(input({ operatorWorking: true })))).toEqual([]);
    expect(allowedRemoteCommands(buildRemoteView(input({ boothScreen: 'finished' })))).toEqual(['reprint', 'done']);
  });

  it('drops a command aimed at a stage the tablet is not in', () => {
    const ready = buildRemoteView(input());
    expect(isRemoteCommandAllowed(ready, { type: 'start' })).toBe(true);
    expect(isRemoteCommandAllowed(ready, { type: 'continue' })).toBe(false);
    expect(isRemoteCommandAllowed(ready, { type: 'retake', slotNumber: 1 })).toBe(false);
    const tpl = buildRemoteView(input({ boothScreen: 'template' }));
    expect(isRemoteCommandAllowed(tpl, { type: 'selectTemplate', layoutId: 'double-strip-3' })).toBe(true);
    expect(isRemoteCommandAllowed(tpl, { type: 'selectTemplate', layoutId: 'unknown-id' })).toBe(false);
    const review = buildRemoteView(input({ boothScreen: 'review' }));
    expect(isRemoteCommandAllowed(review, { type: 'retake', slotNumber: 1 })).toBe(true);
    expect(isRemoteCommandAllowed(review, { type: 'retake', slotNumber: 2 })).toBe(false);
    expect(isRemoteCommandAllowed(buildRemoteView(input({ operatorWorking: true })), { type: 'start' })).toBe(false);
  });

  it('only changes its signature when something the tablet shows changes', () => {
    const first = buildRemoteView(input({ now: 1 }));
    const later = buildRemoteView(input({ now: 9 }));
    expect(remoteViewSignature(first)).toBe(remoteViewSignature(later));
    expect(remoteViewSignature(first)).not.toBe(remoteViewSignature(buildRemoteView(input({ countdown: 3, boothScreen: 'capturing' }))));
  });
});
