// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

interface RecordedOscillator {
  type: OscillatorType;
  frequencySet: number[];
  frequencyRamp: number[];
  startedAt: number[];
  stoppedAt: number[];
}

function installMockAudioContext(options: { state?: AudioContextState; throwOnConstruct?: boolean } = {}) {
  const oscillators: RecordedOscillator[] = [];
  const resume = vi.fn().mockResolvedValue(undefined);
  let constructCount = 0;

  class MockAudioContext {
    state: AudioContextState = options.state ?? 'running';
    currentTime = 1;
    destination = {} as AudioDestinationNode;
    resume = resume;

    constructor() {
      constructCount += 1;
      if (options.throwOnConstruct) throw new Error('AudioContext blocked');
    }

    createOscillator() {
      const record: RecordedOscillator = {
        type: 'sine',
        frequencySet: [],
        frequencyRamp: [],
        startedAt: [],
        stoppedAt: [],
      };
      oscillators.push(record);
      return {
        get type() { return record.type; },
        set type(value: OscillatorType) { record.type = value; },
        frequency: {
          setValueAtTime: (val: number) => { record.frequencySet.push(val); },
          exponentialRampToValueAtTime: (val: number) => { record.frequencyRamp.push(val); },
        },
        connect: vi.fn(),
        start: (when: number) => { record.startedAt.push(when); },
        stop: (when: number) => { record.stoppedAt.push(when); },
      };
    }

    createGain() {
      return {
        gain: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
      };
    }
  }

  Object.defineProperty(window, 'AudioContext', {
    configurable: true,
    writable: true,
    value: MockAudioContext,
  });

  return {
    oscillators,
    resume,
    getConstructCount: () => constructCount,
  };
}

describe('booth-audio', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    delete (window as { AudioContext?: unknown }).AudioContext;
    delete (window as { webkitAudioContext?: unknown }).webkitAudioContext;
  });

  it('safely no-ops when disabled or when AudioContext is missing or throws', async () => {
    const { playCountdownBeep, playShutterSound, playSuccessChime } = await import('./booth-audio');

    expect(() => playCountdownBeep(3)).not.toThrow();
    expect(() => playShutterSound()).not.toThrow();
    expect(() => playSuccessChime()).not.toThrow();

    const mock = installMockAudioContext();
    playCountdownBeep(2, false);
    playShutterSound(false);
    playSuccessChime(false);
    expect(mock.getConstructCount()).toBe(0);
    expect(mock.oscillators).toHaveLength(0);

    vi.resetModules();
    installMockAudioContext({ throwOnConstruct: true });
    const fresh = await import('./booth-audio');
    expect(() => fresh.playCountdownBeep(1)).not.toThrow();
    expect(() => fresh.playShutterSound()).not.toThrow();
    expect(() => fresh.playSuccessChime()).not.toThrow();
  });

  it('plays countdown tones with a higher, longer beep on remaining === 1 and reuses AudioContext', async () => {
    const mock = installMockAudioContext({ state: 'suspended' });
    const { playCountdownBeep } = await import('./booth-audio');

    playCountdownBeep(3);
    playCountdownBeep(1);

    expect(mock.getConstructCount()).toBe(1);
    expect(mock.resume).toHaveBeenCalledTimes(2);
    expect(mock.oscillators).toHaveLength(2);

    const [early, final] = mock.oscillators;
    expect(early.frequencySet[0]).toBe(660);
    expect(final.frequencySet[0]).toBe(990);
    expect(final.frequencySet[0]).toBeGreaterThan(early.frequencySet[0]);
    expect(final.stoppedAt[0] - final.startedAt[0]).toBeGreaterThan(early.stoppedAt[0] - early.startedAt[0]);
  });

  it('plays shutter dual-click and rising two-note success chime', async () => {
    const mock = installMockAudioContext();
    const { playShutterSound, playSuccessChime } = await import('./booth-audio');

    playShutterSound();
    expect(mock.oscillators).toHaveLength(2);
    expect(mock.oscillators[1].startedAt[0]).toBeGreaterThan(mock.oscillators[0].startedAt[0]);
    expect(mock.oscillators[1].stoppedAt[0] - mock.oscillators[0].startedAt[0]).toBeCloseTo(0.065, 3);

    mock.oscillators.length = 0;
    playSuccessChime();
    expect(mock.oscillators).toHaveLength(2);
    expect(mock.oscillators[0].frequencySet[0]).toBe(523);
    expect(mock.oscillators[1].frequencySet[0]).toBe(784);
    expect(mock.oscillators[1].stoppedAt[0] - mock.oscillators[0].startedAt[0]).toBeCloseTo(0.22, 3);
  });
});
