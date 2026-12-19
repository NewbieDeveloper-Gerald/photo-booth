import type { RemoteCommand, RemoteStage, RemoteTemplateChoice, RemoteView } from '../../../shared/types/remote-guest';

/** Everything the booth knows that the customer screen is allowed to display. */
export type RemoteViewInput = {
  boothScreen: 'ready' | 'template' | 'capturing' | 'review' | 'finished';
  /** True while the operator has the settings unlocked: the booth is being worked on. */
  operatorWorking: boolean;
  paused: boolean;
  eventName: string;
  welcomeText: string;
  thankYouText: string;
  primaryColor: string;
  accentColor: string;
  layoutCount: number;
  templates?: RemoteTemplateChoice[];
  selectedTemplateId?: string;
  shotCount: number;
  currentShot: number;
  countdown: number | null;
  slots: Array<{ slotNumber: number; photoId: string | null; version?: number }>;
  hasFinishedImage?: boolean;
  shareUrl: string;
  now: number;
};

/**
 * What the customer screen shows (F22). The booth screen wins every time: a session that paused, an
 * operator with the settings open, or a finished session all read as a stage the client can explain.
 */
export function buildRemoteView(input: RemoteViewInput): RemoteView {
  const base = {
    eventName: input.eventName,
    welcomeText: input.welcomeText,
    thankYouText: input.thankYouText,
    primaryColor: input.primaryColor,
    accentColor: input.accentColor,
    layoutCount: input.layoutCount,
    templates: input.templates ?? [],
    selectedTemplateId: input.selectedTemplateId ?? '',
    shotCount: input.shotCount,
    hasFinishedImage: Boolean(input.hasFinishedImage),
    shareUrl: input.shareUrl,
    updatedAt: input.now,
  };
  if (input.operatorWorking) {
    return { ...base, stage: 'busy', currentShot: 0, countdown: null, slots: [], message: 'The booth is being set up. Please wait a moment.' };
  }
  if (input.paused) {
    return { ...base, stage: 'paused', currentShot: 0, countdown: null, slots: [], message: 'The booth is paused. Ask the operator to continue.' };
  }
  switch (input.boothScreen) {
    case 'template':
      return { ...base, stage: 'template', currentShot: 0, countdown: null, slots: [], message: 'Choose a template' };
    case 'capturing':
      return {
        ...base, stage: 'capturing', currentShot: input.currentShot, countdown: input.countdown, slots: [],
        message: input.countdown === null ? `Photo ${input.currentShot} of ${input.shotCount}` : 'Look at the camera!',
      };
    case 'review':
      return {
        ...base, stage: 'review', currentShot: 0, countdown: null,
        slots: input.slots.map((slot) => ({
          slotNumber: slot.slotNumber,
          filled: Boolean(slot.photoId),
          ...(slot.version !== undefined ? { version: slot.version } : {}),
        })),
        message: 'Tap any photo to Retake or Keep, then tap Done.',
      };
    case 'finished':
      return { ...base, stage: 'finished', currentShot: 0, countdown: null, slots: [], message: input.shareUrl ? 'Your photos are ready.' : 'Your photos are ready at the booth.' };
    default:
      return { ...base, stage: 'ready', currentShot: 0, countdown: null, slots: [], message: 'Tap the camera to start.' };
  }
}

/** The stage the operator switched the screen off for (server answers it without a view). */
export function offRemoteView(now: number): RemoteView {
  return {
    stage: 'off', eventName: '', welcomeText: '', thankYouText: '', primaryColor: '', accentColor: '',
    layoutCount: 0, templates: [], selectedTemplateId: '', shotCount: 0, currentShot: 0, countdown: null,
    slots: [], hasFinishedImage: false, shareUrl: '',
    message: 'The tablet screen is switched off on the booth.', updatedAt: now,
  };
}

const COMMAND_TYPES = ['start', 'selectTemplate', 'retake', 'continue', 'done', 'reprint'] as const;
const LAYOUT_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/i;

/**
 * Parses one command from the customer screen. Unknown types, extra fields, and impossible slot
 * numbers are dropped here so the client cannot drive the booth into invalid states.
 */
export function parseRemoteCommand(raw: unknown, shotCount = 6): RemoteCommand | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const candidate = raw as Record<string, unknown>;
  if (typeof candidate.type !== 'string' || !(COMMAND_TYPES as readonly string[]).includes(candidate.type)) return null;
  if (candidate.type === 'retake') {
    const slotNumber = candidate.slotNumber;
    if (typeof slotNumber !== 'number' || !Number.isInteger(slotNumber) || slotNumber < 1 || slotNumber > shotCount) return null;
    return { type: 'retake', slotNumber };
  }
  if (candidate.type === 'selectTemplate') {
    const layoutId = candidate.layoutId;
    if (typeof layoutId !== 'string' || !LAYOUT_ID_PATTERN.test(layoutId)) return null;
    return { type: 'selectTemplate', layoutId };
  }
  return { type: candidate.type as Exclude<RemoteCommand['type'], 'retake' | 'selectTemplate'> };
}

/** Which commands the customer screen may send in the stage it is showing. */
export function allowedRemoteCommands(view: RemoteView): RemoteCommand['type'][] {
  switch (view.stage) {
    case 'ready': return ['start'];
    case 'template': return ['selectTemplate'];
    case 'review': return ['retake', 'continue'];
    case 'finished': return ['reprint', 'done'];
    default: return [];
  }
}

/** The gate the booth applies before acting on a customer command: the stage decides. */
export function isRemoteCommandAllowed(view: RemoteView, command: RemoteCommand): boolean {
  if (command.type === 'retake') {
    if (view.stage !== 'review') return false;
    return view.slots.some((slot) => slot.slotNumber === command.slotNumber && slot.filled);
  }
  if (command.type === 'selectTemplate') {
    if (view.stage !== 'template') return false;
    return view.templates.length === 0 || view.templates.some((t) => t.id === command.layoutId);
  }
  return allowedRemoteCommands(view).includes(command.type);
}

/** Cheap change detection: the booth only broadcasts when this string changes. */
export function remoteViewSignature(view: RemoteView): string {
  const baseline = {
    stage: view.stage, eventName: view.eventName, welcomeText: view.welcomeText, thankYouText: view.thankYouText,
    primaryColor: view.primaryColor, accentColor: view.accentColor, layoutCount: view.layoutCount,
    templates: view.templates, selectedTemplateId: view.selectedTemplateId,
    shotCount: view.shotCount, currentShot: view.currentShot, countdown: view.countdown, slots: view.slots,
    hasFinishedImage: view.hasFinishedImage, shareUrl: view.shareUrl, message: view.message,
  };
  return JSON.stringify(baseline);
}

export type { RemoteStage };
