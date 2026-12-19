type AudioWindow = Window & typeof globalThis & { webkitAudioContext?: typeof AudioContext };

let sharedContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as AudioWindow;
  const AudioCtor = win.AudioContext ?? win.webkitAudioContext;
  if (!AudioCtor) return null;

  let ctx = sharedContext;
  if (!ctx || ctx.state === 'closed') {
    try {
      ctx = new AudioCtor();
      sharedContext = ctx;
    } catch {
      return null;
    }
  }

  if (ctx.state === 'suspended') {
    try {
      void ctx.resume()?.catch?.(() => {});
    } catch {
      // Ignore autoplay resume rejections; caller will stay silent.
    }
  }

  return ctx;
}

function scheduleTone(
  ctx: AudioContext,
  options: {
    startFreq: number;
    endFreq?: number;
    startOffset: number;
    duration: number;
    peakGain: number;
    type?: OscillatorType;
  },
): void {
  const now = ctx.currentTime + options.startOffset;
  const end = now + options.duration;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = options.type ?? 'sine';
  osc.frequency.setValueAtTime(options.startFreq, now);
  if (options.endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(options.endFreq, end);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(options.peakGain, now + Math.min(0.01, options.duration * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, end);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(end);
}

/** Play a countdown tick; final second (remaining === 1) uses a higher, longer tone. */
export function playCountdownBeep(remaining: number, enabled = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const isFinal = remaining === 1;
    scheduleTone(ctx, {
      startFreq: isFinal ? 990 : 660,
      startOffset: 0,
      duration: isFinal ? 0.14 : 0.09,
      peakGain: 0.16,
    });
  } catch {
    // Web Audio calls can throw if context state is restricted.
  }
}

/** Play a short two-click mechanical shutter cue (~65 ms total). */
export function playShutterSound(enabled = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    scheduleTone(ctx, {
      startFreq: 1400,
      endFreq: 260,
      startOffset: 0,
      duration: 0.025,
      peakGain: 0.22,
      type: 'triangle',
    });
    scheduleTone(ctx, {
      startFreq: 1100,
      endFreq: 200,
      startOffset: 0.032,
      duration: 0.033,
      peakGain: 0.18,
      type: 'triangle',
    });
  } catch {
    // Ignore audio hardware/policy failures.
  }
}

/** Play a two-note rising chime (~523 Hz -> ~784 Hz, ~220 ms total). */
export function playSuccessChime(enabled = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    scheduleTone(ctx, {
      startFreq: 523,
      startOffset: 0,
      duration: 0.1,
      peakGain: 0.15,
    });
    scheduleTone(ctx, {
      startFreq: 784,
      startOffset: 0.09,
      duration: 0.13,
      peakGain: 0.16,
    });
  } catch {
    // Ignore audio hardware/policy failures.
  }
}
