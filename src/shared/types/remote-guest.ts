/**
 * The tablet/phone guest screen (F22). The booth owns everything that matters — camera, files,
 * printer, database — and broadcasts a deliberately small view to the customer screen: what the
 * guest may see and tap, never an operator control, a PIN, or a file path.
 */
export type RemoteStage = 'off' | 'busy' | 'ready' | 'template' | 'capturing' | 'review' | 'finished' | 'paused';

export type RemoteSlot = {
  slotNumber: number;
  /** False while the slot is still waiting for its photo. */
  filled: boolean;
  /** Monotonic version incremented after a retake so the remote screen busts image caches. */
  version?: number;
};

export type RemoteTemplateBox = {
  x: number;
  y: number;
  width: number;
  height: number;
  slotNumber?: number;
};

export type RemoteTemplateChoice = {
  id: string;
  name: string;
  shots: number;
  pageLabel: string;
  pageAspect: number;
  boxes: RemoteTemplateBox[];
};

export type RemoteView = {
  stage: RemoteStage;
  eventName: string;
  welcomeText: string;
  thankYouText: string;
  primaryColor: string;
  accentColor: string;
  layoutCount: number;
  templates: RemoteTemplateChoice[];
  selectedTemplateId: string;
  shotCount: number;
  /** 1-based slot being shot right now; 0 when nobody is posing. */
  currentShot: number;
  /** Seconds left in the countdown, null when not counting. */
  countdown: number | null;
  slots: RemoteSlot[];
  /** True once the final rendered layout JPEG is available at `finished.jpg`. */
  hasFinishedImage: boolean;
  /** Public or local Wi-Fi download link for the finished session, '' when none. */
  shareUrl: string;
  /** One line the guest should read, e.g. why the booth is busy. */
  message: string;
  updatedAt: number;
};

export type RemoteCommand =
  | { type: 'start' }
  | { type: 'selectTemplate'; layoutId: string }
  | { type: 'retake'; slotNumber: number }
  | { type: 'continue' }
  | { type: 'done' }
  | { type: 'reprint' };

export type RemoteServerInfo = {
  /** False until the operator turns the tablet screen on. */
  enabled: boolean;
  /** Full URL for the guest screen QR code, null while the server has no LAN address. */
  url: string | null;
  clients: number;
};
