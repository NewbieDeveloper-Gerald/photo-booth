import { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { wantsBoomerang, wantsSlideshow, type AnimatedOutput } from '../../features/animation';
import { canRetake, capturePhotoFrom, type CameraSourceDevice, type PhotoFilterId } from '../../features/capture';
import { renderTemplateLayout, type TemplateDocument } from '../../features/layouts';
import { decideAutoPrint } from '../../features/printing';
import { CAPTURE_REVIEW_PAUSE_MS, SESSION_IDLE_TIMEOUT_MS } from '../../shared/constants/limits';
import { blobToBytes, bytesToJpegBlob } from '../../shared/dom/blob';
import { toErrorMessage } from '../../shared/errors';
import type { CaptureMode } from '../../shared/types/capture-mode';
import type { ActiveEvent } from '../../shared/types/event';
import type { SessionRecord, SessionSlot, UnfinishedSession } from '../../shared/types/session';
import { SHARE_SECONDS } from '../booth/BoothFlow';
import { buildBoomerangGif, buildSlideshowGif } from '../lib/animation-builder';
import { playCountdownBeep, playShutterSound, playSuccessChime } from '../lib/booth-audio';
import { makeBoothThumbnail } from '../lib/booth-thumbnail';
import { saveGuestDownloadCopy, type GuestCopyWatermark } from '../lib/guest-download-copy';
import { loadImageElement } from '../lib/load-image';
import { composeStripCutSheet } from '../lib/print-sheet';
import { wait } from '../lib/timing';
import { useIdleTimeout } from './useIdleTimeout';

export type BoothAppScreen = 'ready' | 'template' | 'capturing' | 'processing' | 'review' | 'finished' | 'browse';
export type ReviewImage = { slotNumber: number; photoId: string; url: string };

type UseSessionFlowOptions = {
  camera: CameraSourceDevice | null;
  selectedCameraId: string;
  cameraReady: boolean;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  currentStream: React.RefObject<MediaStream | null>;
  event: ActiveEvent | null;
  eventLogoDataUrl: string | null;
  selectedLayoutId: string;
  selectedFilterId: PhotoFilterId;
  captureMode?: CaptureMode;
  countdownSeconds: number;
  nextShotCountdown?: number;
  soundEnabled?: boolean;
  localWifiShare?: boolean;
  diskWarningGB: string;
  downloadBaseUrl: string;
  selectedPrinterName: string;
  pinConfigured: boolean;
  adminLocked: boolean;
  layoutChoicesCount: number;
  shareTimerPaused: boolean;
  unfinishedSessions: UnfinishedSession[];
  loadLayoutDocument: (templateId: string) => Promise<TemplateDocument>;
  sendPrintJob: (sessionId: string, copies?: number) => Promise<void>;
  onResetPrintJobId: () => void;
  refreshUnfinishedSessions: () => Promise<void>;
  refreshUploadQueue: () => Promise<void>;
  setEvent: (event: ActiveEvent) => void;
  setSelectedLayoutId: (layoutId: string) => void;
  setStatus: (status: string) => void;
  setErrorMessage: (message: string) => void;
  setPrintStatus: (status: string) => void;
  setQueueWarning: (warning: string) => void;
  setAdminLocked: (locked: boolean) => void;
  setShowUnlock: (show: boolean) => void;
  setBoothMenuOpen: (open: boolean) => void;
  setAttractVisible: (visible: boolean) => void;
  setGalleryBusy: (busy: boolean) => void;
};

/**
 * Owns the end-to-end photo session lifecycle: countdown, slot capture, burst capture, review,
 * retakes/reverts, layout rendering, cut-sheet pairing, GIF/boomerang extras, and idle recovery.
 */
export function useSessionFlow(options: UseSessionFlowOptions) {
  const {
    camera, selectedCameraId, cameraReady, videoRef, currentStream,
    event, eventLogoDataUrl, selectedLayoutId, selectedFilterId,
    captureMode = 'photo', countdownSeconds, nextShotCountdown = 3,
    soundEnabled = true, localWifiShare = true,
    diskWarningGB, downloadBaseUrl, selectedPrinterName,
    pinConfigured, adminLocked, layoutChoicesCount, shareTimerPaused, unfinishedSessions,
    loadLayoutDocument, sendPrintJob, onResetPrintJobId, refreshUnfinishedSessions, refreshUploadQueue,
    setEvent, setSelectedLayoutId, setStatus, setErrorMessage, setPrintStatus,
    setQueueWarning,
    setBoothMenuOpen, setAttractVisible, setGalleryBusy,
  } = options;

  const sequenceCancelled = useRef(false);
  const cancelCountdown = useRef<(() => void) | null>(null);
  const reviewUrls = useRef<string[]>([]);
  const burstFrames = useRef<string[]>([]);
  const watermarkLogo = useRef<HTMLImageElement | null>(null);
  const adminLockedRef = useRef(adminLocked);
  adminLockedRef.current = adminLocked;
  const sessionRunRef = useRef(0);
  const filterRunRef = useRef(0);
  const activeModeRef = useRef<CaptureMode>('photo');

  const [screen, setScreen] = useState<BoothAppScreen>('ready');
  const [sessionId, setSessionId] = useState('');
  const [sessionShotCount, setSessionShotCount] = useState(3);
  const [sessionFilterId, setSessionFilterId] = useState<PhotoFilterId>('none');
  const [countdown, setCountdown] = useState<number | null>(null);
  const [capturedSlots, setCapturedSlots] = useState<Set<number>>(new Set());
  const [currentSlot, setCurrentSlot] = useState(0);
  const [boothFlash, setBoothFlash] = useState(false);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState('');
  const [reviewRecord, setReviewRecord] = useState<SessionRecord | null>(null);
  const [reviewImages, setReviewImages] = useState<ReviewImage[]>([]);
  const [slotVersions, setSlotVersions] = useState<Record<number, number>>({});
  const [finalOutputUrl, setFinalOutputUrl] = useState('');
  const [hasFinishedImage, setHasFinishedImage] = useState(false);
  const [animationUrl, setAnimationUrl] = useState('');
  const [animationNote, setAnimationNote] = useState('');
  const [shareUrl, setShareUrl] = useState('');
  const [shareStatus, setShareStatus] = useState('');
  const [shareQrDataUrl, setShareQrDataUrl] = useState('');
  const [shareSecondsLeft, setShareSecondsLeft] = useState(SHARE_SECONDS);
  const [busy, setBusy] = useState(false);
  const [retakeBusySlot, setRetakeBusySlot] = useState<number | null>(null);

  // Latest blob URLs tracked via refs so unmount always revokes active allocations.
  const latestBlobs = useRef({ photoPreviewUrl: '', finalOutputUrl: '', animationUrl: '' });
  latestBlobs.current = { photoPreviewUrl, finalOutputUrl, animationUrl };

  useEffect(() => {
    watermarkLogo.current = null;
    if (!eventLogoDataUrl) return;
    let cancelled = false;
    void loadImageElement(eventLogoDataUrl)
      .then((image) => { if (!cancelled) watermarkLogo.current = image; })
      .catch(() => { watermarkLogo.current = null; });
    return () => { cancelled = true; };
  }, [eventLogoDataUrl]);

  const clearReviewUrls = useCallback(() => {
    for (const url of reviewUrls.current) URL.revokeObjectURL(url);
    reviewUrls.current = [];
  }, []);

  const releaseBurst = useCallback(() => {
    for (const url of burstFrames.current) URL.revokeObjectURL(url);
    burstFrames.current = [];
  }, []);

  useEffect(() => () => {
    sequenceCancelled.current = true;
    cancelCountdown.current?.();
    if (latestBlobs.current.photoPreviewUrl) URL.revokeObjectURL(latestBlobs.current.photoPreviewUrl);
    if (latestBlobs.current.finalOutputUrl) URL.revokeObjectURL(latestBlobs.current.finalOutputUrl);
    if (latestBlobs.current.animationUrl) URL.revokeObjectURL(latestBlobs.current.animationUrl);
    clearReviewUrls();
    releaseBurst();
  }, [clearReviewUrls, releaseBurst]);

  const clearCountdown = useCallback(() => setCountdown(null), []);

  const loadReviewSession = useCallback(async (activeSessionId: string): Promise<{ record: SessionRecord; images: ReviewImage[] }> => {
    const bridge = window.photobooth;
    if (!bridge) throw new Error('Session review is available in the desktop app.');
    const record = await bridge.loadSession(activeSessionId);
    const createdUrls: ReviewImage[] = [];
    try {
      for (const slot of record.slots) {
        if (!slot.photoId) continue;
        const bytes = await bridge.readOriginalPhoto(slot.photoId);
        void bridge.setRemoteSlotPhoto(slot.slotNumber, bytes).catch(() => undefined);
        createdUrls.push({ slotNumber: slot.slotNumber, photoId: slot.photoId, url: URL.createObjectURL(bytesToJpegBlob(bytes)) });
      }
    } catch (error) {
      for (const image of createdUrls) URL.revokeObjectURL(image.url);
      throw error;
    }
    clearReviewUrls();
    reviewUrls.current = createdUrls.map((image) => image.url);
    setReviewRecord(record);
    setReviewImages(createdUrls);
    return { record, images: createdUrls };
  }, [clearReviewUrls]);

  const abandonForIdle = useCallback(async (activeSessionId: string): Promise<void> => {
    sessionRunRef.current += 1;
    activeModeRef.current = 'photo';
    sequenceCancelled.current = true;
    cancelCountdown.current?.();
    setCountdown(null);
    if (activeSessionId) {
      try { await window.photobooth?.abandonSession(activeSessionId); }
      catch { setErrorMessage('Could not complete the backup. The session remains available to resume.'); }
    }
    setSessionId('');
    setReviewRecord(null);
    setReviewImages([]);
    setSlotVersions({});
    setHasFinishedImage(false);
    void window.photobooth?.clearRemoteMedia().catch(() => undefined);
    setShareUrl('');
    setShareQrDataUrl('');
    setShareStatus('');
    onResetPrintJobId();
    clearReviewUrls();
    setBoothMenuOpen(false);
    setScreen('ready');
    setStatus(activeSessionId ? 'Session timed out; saved originals were backed up.' : 'Camera is ready');
    setPhotoPreviewUrl((current) => { if (current) URL.revokeObjectURL(current); return ''; });
    await refreshUnfinishedSessions();
  }, [clearReviewUrls, onResetPrintJobId, refreshUnfinishedSessions, setBoothMenuOpen, setErrorMessage, setStatus]);

  const { resetActivity } = useIdleTimeout({
    timeoutMs: SESSION_IDLE_TIMEOUT_MS,
    enabled: (((screen === 'capturing' || screen === 'review') && Boolean(sessionId))
      || (adminLocked && (screen === 'template' || screen === 'browse'))) && retakeBusySlot === null,
    onIdle: () => { void abandonForIdle(sessionId); },
  });

  const setPreviewImage = (blob: Blob): void => {
    setPhotoPreviewUrl((current) => { if (current) URL.revokeObjectURL(current); return URL.createObjectURL(blob); });
  };

  const runCountdown = async (seconds: number): Promise<boolean> => {
    sequenceCancelled.current = false;
    for (let remaining = seconds; remaining >= 1; remaining -= 1) {
      if (sequenceCancelled.current) return false;
      setCountdown(remaining);
      playCountdownBeep(remaining, soundEnabled);
      await new Promise<void>((resolve) => {
        const timer = window.setTimeout(() => { cancelCountdown.current = null; resolve(); }, 1000);
        cancelCountdown.current = () => { window.clearTimeout(timer); cancelCountdown.current = null; resolve(); };
      });
    }
    setCountdown(null);
    return !sequenceCancelled.current;
  };

  const guestCopyWatermark = (): GuestCopyWatermark | undefined => {
    const logo = watermarkLogo.current;
    if (!logo || !event?.watermarkEnabled) return undefined;
    return { logo, logoWidth: logo.naturalWidth, logoHeight: logo.naturalHeight, settings: { position: event.watermarkPosition, scalePercent: event.watermarkScalePercent, opacity: event.watermarkOpacity } };
  };

  const captureBurst = async (force = false): Promise<void> => {
    releaseBurst();
    if (!force && !wantsBoomerang(event?.animatedOutput ?? 'none')) return;
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const size = { width: 320, height: Math.max(1, Math.round((video.videoHeight / video.videoWidth) * 320)) };
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext('2d');
    if (!context) return;
    for (let index = 0; index < 8; index += 1) {
      try {
        context.drawImage(video, 0, 0, size.width, size.height);
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8));
        if (blob) burstFrames.current.push(URL.createObjectURL(blob));
      } catch { break; }
      await wait(90);
    }
  };

  const saveAnimationFor = async (activeSessionId: string, kind: AnimatedOutput, runId: number, photoUrls?: string[]): Promise<void> => {
    const bridge = window.photobooth;
    if (!bridge || kind === 'none') return;
    setAnimationNote('Building the animated extra…');
    const photos = photoUrls ?? reviewImages.map((image) => image.url);
    const frames = burstFrames.current.length >= 2 ? [...burstFrames.current] : photos;
    const jobs: Array<{ kind: 'gif' | 'boomerang'; label: string; build: () => ReturnType<typeof buildSlideshowGif> }> = [];
    if (wantsSlideshow(kind)) jobs.push({ kind: 'gif', label: 'Animated loop', build: () => buildSlideshowGif(photos) });
    if (wantsBoomerang(kind)) jobs.push({ kind: 'boomerang', label: 'Boomerang', build: () => buildBoomerangGif(frames) });

    const notes: string[] = [];
    let previewed = false;
    for (const job of jobs) {
      if (sessionRunRef.current !== runId) return;
      try {
        const built = await job.build();
        if (sessionRunRef.current !== runId) return;
        if (!built) { notes.push(`${job.label} could not be built`); continue; }
        await bridge.saveSessionAnimation(activeSessionId, built.bytes, job.kind);
        notes.push(`${job.label} ready · ${built.frameCount} frames · ${Math.round(built.bytes.length / 1024)} KB`);
        if (!previewed && sessionRunRef.current === runId) {
          previewed = true;
          setAnimationUrl((current) => {
            if (current) URL.revokeObjectURL(current);
            return URL.createObjectURL(new Blob([built.bytes as BlobPart], { type: 'image/gif' }));
          });
        }
      } catch (error) {
        notes.push(`${job.label}: ${toErrorMessage(error, 'could not be saved')}`);
      }
    }
    if (sessionRunRef.current === runId) {
      setAnimationNote(notes.length ? notes.join(' · ') : 'No animated extra was requested for this event.');
    }
  };

  const saveBoothThumbnail = async (outputPath: string, blob: Blob): Promise<void> => {
    if (!window.photobooth) return;
    await window.photobooth.saveBoothThumbnail(outputPath, await makeBoothThumbnail(blob));
  };

  const handleContinue = async (recordOverride?: SessionRecord, imagesOverride?: ReviewImage[]): Promise<void> => {
    const record = recordOverride ?? reviewRecord;
    const activeSessionId = record?.id ?? sessionId;
    if (!record || !activeSessionId || !window.photobooth || !event) return;
    setBusy(true);
    setErrorMessage('');
    setStatus('Building your layout…');
    try {
      const template = await loadLayoutDocument(record.layoutId);
      let nextShareUrl = '';
      let qrDataUrl = '';
      setShareUrl('');
      setShareQrDataUrl('');
      onResetPrintJobId();
      if (downloadBaseUrl || localWifiShare) {
        try {
          const link = await window.photobooth.createShareLink(activeSessionId);
          nextShareUrl = link.url;
          qrDataUrl = await QRCode.toDataURL(link.url, { width: 256, margin: 1, errorCorrectionLevel: 'Q' });
          setShareQrDataUrl(qrDataUrl);
          setShareStatus(link.local ? 'Scan on event Wi-Fi to download' : `Link expires ${new Date(link.expiresAt).toLocaleDateString()}`);
        } catch (error) { setShareStatus(toErrorMessage(error, 'QR downloads are not available.')); }
      } else setShareStatus('Enable local Wi-Fi QR or set an HTTPS URL in Sharing to generate QR downloads.');
      const runId = sessionRunRef.current;
      const blob = await renderTemplateLayout(window.photobooth, record, template, {
        eventName: event.name, qrDataUrl: qrDataUrl || undefined,
        branding: { primaryColor: event.primaryColor, accentColor: event.accentColor, thankYouText: event.thankYouText, logoDataUrl: eventLogoDataUrl },
        photoFilter: record.filterId ?? sessionFilterId,
      });
      const outputBytes = await blobToBytes(blob);
      const savedPath = await window.photobooth.saveSessionOutput(activeSessionId, outputBytes, template.page.widthPx, template.page.heightPx);
      void window.photobooth.setRemoteFinishedPhoto(outputBytes).catch(() => undefined);
      setHasFinishedImage(true);
      void saveBoothThumbnail(savedPath, blob).catch(() => undefined);
      if (template.page.id === '2x6-strip') {
        try {
          const sheet = await composeStripCutSheet(blob, template.page.widthPx, template.page.heightPx);
          await window.photobooth.savePrintSheet(activeSessionId, await blobToBytes(sheet.blob), sheet.width, sheet.height);
        } catch { /* the strip still prints on its own */ }
      }
      void window.photobooth.enqueueSessionUploads(activeSessionId).catch(() => setQueueWarning('This session could not be queued for sync. The photos are saved locally.'));
      void refreshUploadQueue();
      if (sessionRunRef.current !== runId) return;
      setShareUrl(nextShareUrl);
      setFinalOutputUrl((current) => { if (current) URL.revokeObjectURL(current); return URL.createObjectURL(blob); });
      setStatus(`Finished layout saved · ${savedPath}`);
      setScreen('finished');
      playSuccessChime(soundEnabled);
      const autoPrint = decideAutoPrint(event, selectedPrinterName);
      if (autoPrint.shouldPrint) await sendPrintJob(activeSessionId);
      else setPrintStatus(autoPrint.status);
      const effectiveAnimatedOutput: AnimatedOutput = activeModeRef.current === 'boomerang'
        ? 'boomerang'
        : activeModeRef.current === 'gif'
          ? 'gif'
          : event.animatedOutput;
      await saveAnimationFor(activeSessionId, effectiveAnimatedOutput, runId, (imagesOverride ?? reviewImages).map((image) => image.url));
    } catch (error) {
      setErrorMessage(toErrorMessage(error, 'Could not build the finished layout. Your photos are safe.'));
      if (adminLockedRef.current) setScreen('ready');
    }
    finally { setBusy(false); }
  };

  const rerenderWithFilter = async (nextFilterId: PhotoFilterId): Promise<void> => {
    const activeSessionId = reviewRecord?.id ?? sessionId;
    if (screen !== 'finished' || !reviewRecord || !activeSessionId || !event || !window.photobooth) return;
    const runId = sessionRunRef.current;
    const filterRunId = ++filterRunRef.current;
    setSessionFilterId(nextFilterId);
    setBusy(true);
    setErrorMessage('');
    setStatus('Applying filter…');
    try {
      const template = await loadLayoutDocument(reviewRecord.layoutId);
      const blob = await renderTemplateLayout(window.photobooth, reviewRecord, template, {
        eventName: event.name,
        qrDataUrl: shareQrDataUrl || undefined,
        branding: { primaryColor: event.primaryColor, accentColor: event.accentColor, thankYouText: event.thankYouText, logoDataUrl: eventLogoDataUrl },
        photoFilter: nextFilterId,
      });
      if (sessionRunRef.current !== runId || filterRunRef.current !== filterRunId) return;
      const outputBytes = await blobToBytes(blob);
      const savedPath = await window.photobooth.saveSessionOutput(activeSessionId, outputBytes, template.page.widthPx, template.page.heightPx);
      void window.photobooth.setRemoteFinishedPhoto(outputBytes).catch(() => undefined);
      setHasFinishedImage(true);
      void saveBoothThumbnail(savedPath, blob).catch(() => undefined);
      if (template.page.id === '2x6-strip') {
        try {
          const sheet = await composeStripCutSheet(blob, template.page.widthPx, template.page.heightPx);
          await window.photobooth.savePrintSheet(activeSessionId, await blobToBytes(sheet.blob), sheet.width, sheet.height);
        } catch { /* the strip still prints on its own */ }
      }
      if (sessionRunRef.current !== runId || filterRunRef.current !== filterRunId) return;
      setFinalOutputUrl((current) => { if (current) URL.revokeObjectURL(current); return URL.createObjectURL(blob); });
      setStatus(`Filter updated · ${savedPath}`);
    } catch (error) {
      if (sessionRunRef.current === runId && filterRunRef.current === filterRunId) {
        setErrorMessage(toErrorMessage(error, 'Could not apply the selected filter.'));
      }
    } finally {
      if (filterRunRef.current === filterRunId) setBusy(false);
    }
  };

  const saveCapturedSlot = async (activeSessionId: string, slotNumber: number, filterId: PhotoFilterId): Promise<{ blob: Blob; bytes: Uint8Array; width: number; height: number }> => {
    const bridge = window.photobooth;
    const video = videoRef.current;
    if (!bridge || !video || !currentStream.current) throw new Error('The camera is not ready for capture.');
    const original = await capturePhotoFrom({ device: camera, deviceId: selectedCameraId, video });
    const bytes = await blobToBytes(original.blob);
    const saved = await bridge.saveOriginalPhoto(activeSessionId, slotNumber, bytes, original.width, original.height);
    void bridge.setRemoteSlotPhoto(slotNumber, bytes).catch(() => undefined);
    setSlotVersions((current) => ({ ...current, [slotNumber]: (current[slotNumber] ?? 0) + 1 }));
    setCapturedSlots((current) => new Set(current).add(slotNumber));
    setPreviewImage(original.blob);
    setStatus(`Photo ${slotNumber} saved.`);
    await saveGuestDownloadCopy(bridge, saved.photoId, original.blob, { filter: filterId, watermark: guestCopyWatermark() });
    return { blob: original.blob, bytes, width: original.width, height: original.height };
  };

  const captureSlots = async (activeSessionId: string, slots: number[], totalSlots: number, filterId: PhotoFilterId, sessionTotalSlots = totalSlots): Promise<void> => {
    sequenceCancelled.current = false;
    setScreen('capturing');
    const mode = activeModeRef.current;
    const isBoomerang = mode === 'boomerang';
    for (let index = 0; index < slots.length; index += 1) {
      const slotNumber = slots[index]!;
      if (sequenceCancelled.current) return;
      // Keep multi-shot sessions (e.g. 6 × 10 s) from triggering the idle abandonment timer mid-shoot.
      resetActivity();
      setCurrentSlot(slotNumber);
      setStatus(isBoomerang ? 'Get ready for boomerang…' : `Get ready for photo ${slotNumber} of ${totalSlots}…`);
      const shotSeconds = isBoomerang
        ? Math.min(countdownSeconds, 3)
        : index === 0
          ? countdownSeconds
          : mode === 'gif'
            ? Math.min(nextShotCountdown, 2)
            : nextShotCountdown;
      if (!await runCountdown(shotSeconds)) return;
      try {
        setBoothFlash(true);
        playShutterSound(soundEnabled);
        const captured = await saveCapturedSlot(activeSessionId, slotNumber, filterId);
        window.setTimeout(() => setBoothFlash(false), 180);
        if (isBoomerang) {
          setStatus('Capturing boomerang burst…');
          await captureBurst(true);
          // Fill remaining template slots with the hero frame so SQLite marks the session completed.
          const bridge = window.photobooth;
          if (bridge) {
            for (let extraSlot = slotNumber + 1; extraSlot <= sessionTotalSlots; extraSlot += 1) {
              const extraSaved = await bridge.saveOriginalPhoto(activeSessionId, extraSlot, captured.bytes, captured.width, captured.height);
              await saveGuestDownloadCopy(bridge, extraSaved.photoId, captured.blob, { filter: filterId, watermark: guestCopyWatermark() });
            }
          }
          if (sequenceCancelled.current) return;
          setPhotoPreviewUrl((current) => { if (current) URL.revokeObjectURL(current); return ''; });
        } else {
          setStatus(`Photo ${slotNumber} saved`);
          await wait(CAPTURE_REVIEW_PAUSE_MS);
          if (sequenceCancelled.current) return;
          setPhotoPreviewUrl((current) => { if (current) URL.revokeObjectURL(current); return ''; });
        }
      } catch (error) {
        sequenceCancelled.current = true;
        setCountdown(null);
        setScreen('ready');
        setStatus('Session paused · saved photos are safe');
        setErrorMessage(toErrorMessage(error, 'Capture failed. Resume this session to continue.'));
        setSessionId('');
        await refreshUnfinishedSessions();
        return;
      }
    }
    if (!isBoomerang) await captureBurst(false);
    setCurrentSlot(0);
    resetActivity();
    await loadReviewSession(activeSessionId);
    await refreshUnfinishedSessions();
    setStatus('Review your photos');
    setScreen('review');
  };

  const startSessionWithLayout = async (layoutOverride?: string): Promise<void> => {
    if (!cameraReady || !window.photobooth || unfinishedSessions.length > 0) return;
    const chosenLayoutId = layoutOverride ?? selectedLayoutId;
    if (layoutOverride) setSelectedLayoutId(layoutOverride);
    sessionRunRef.current += 1;
    setBusy(true);
    setErrorMessage('');
    setCapturedSlots(new Set());
    setSlotVersions({});
    setHasFinishedImage(false);
    void window.photobooth.clearRemoteMedia().catch(() => undefined);
    clearReviewUrls();
    try {
      if (!await window.photobooth.checkDiskSpace(Number(diskWarningGB))) return;
      activeModeRef.current = captureMode;
      const created = await window.photobooth.createSession(chosenLayoutId, event?.filterChoiceEnabled ? selectedFilterId : undefined);
      const isBoomerang = captureMode === 'boomerang';
      const slotsToCapture = isBoomerang ? [1] : Array.from({ length: created.shots }, (_, index) => index + 1);
      setEvent(created.event);
      setSessionId(created.sessionId);
      setSessionShotCount(slotsToCapture.length);
      setSessionFilterId(created.filterId);
      setScreen('capturing');
      resetActivity();
      await captureSlots(created.sessionId, slotsToCapture, slotsToCapture.length, created.filterId, created.shots);
    } catch (error) {
      setScreen('ready');
      setErrorMessage(toErrorMessage(error, 'Could not start the session.'));
    } finally { setBusy(false); }
  };

  const handleStartSession = (startOptions?: { fromRemote?: boolean }): void => {
    if (!pinConfigured) { setErrorMessage('Set an admin PIN before starting guest sessions.'); return; }
    if (!cameraReady || !window.photobooth) {
      setErrorMessage(!cameraReady ? 'Connect a camera before starting a session.' : 'Start a session in the desktop app.');
      return;
    }
    if (unfinishedSessions.length > 0) { setErrorMessage('A session needs the operator. Please ask.'); return; }
    setErrorMessage('');
    setBoothMenuOpen(false);
    if ((adminLocked || startOptions?.fromRemote) && layoutChoicesCount >= 1) setScreen('template');
    else void startSessionWithLayout(selectedLayoutId);
  };

  const finishPendingRetake = async (activeSessionId: string, slot: SessionSlot): Promise<void> => {
    const bridge = window.photobooth;
    if (!bridge || !slot.pendingPhotoId) return;
    await bridge.commitRetake(activeSessionId, slot.slotNumber, slot.pendingPhotoId);
  };

  const handleResumeSession = async (unfinished: UnfinishedSession): Promise<void> => {
    const bridge = window.photobooth;
    if (!bridge) return;
    setBusy(true);
    setErrorMessage('');
    sequenceCancelled.current = false;
    activeModeRef.current = 'photo';
    try {
      const saved = await bridge.loadSession(unfinished.id);
      setSessionId(saved.id);
      setSelectedLayoutId(saved.layoutId);
      setSessionFilterId(saved.filterId);
      setSessionShotCount(saved.slots.length);
      resetActivity();
      if (saved.status === 'completed') {
        setScreen('review');
        const pendingRetakes = saved.slots.filter((slot) => slot.pendingPhotoId);
        if (pendingRetakes.length) setRetakeBusySlot(pendingRetakes[0]!.slotNumber);
        for (const slot of pendingRetakes) await finishPendingRetake(saved.id, slot);
        setRetakeBusySlot(null);
        resetActivity();
        await loadReviewSession(saved.id);
        await refreshUnfinishedSessions();
        return;
      }
      setScreen('capturing');
      setCapturedSlots(new Set(saved.slots.filter((slot) => slot.status === 'captured').map((slot) => slot.slotNumber)));
      const refreshed = await bridge.loadSession(saved.id);
      const missing = refreshed.slots.filter((slot) => !slot.photoId).map((slot) => slot.slotNumber);
      if (missing.length) await captureSlots(saved.id, missing, refreshed.slots.length, saved.filterId);
      else {
        setCurrentSlot(0);
        setScreen('review');
        setStatus('Review your photos');
        await loadReviewSession(saved.id);
        await refreshUnfinishedSessions();
      }
    } catch (error) {
      sequenceCancelled.current = true;
      setRetakeBusySlot(null);
      setScreen('ready');
      setSessionId('');
      setErrorMessage(toErrorMessage(error, 'Could not resume the session. Saved originals are safe.'));
      await refreshUnfinishedSessions();
    } finally { setBusy(false); }
  };

  const handleDiscardSession = async (unfinished: UnfinishedSession): Promise<void> => {
    if (!window.photobooth) return;
    setBusy(true);
    setErrorMessage('');
    try {
      await window.photobooth.discardSession(unfinished.id);
      setStatus('Session discarded; saved originals were backed up.');
      await refreshUnfinishedSessions();
    } catch (error) {
      setErrorMessage(toErrorMessage(error, 'Could not back up the session. It remains available.'));
    } finally { setBusy(false); }
  };

  const handleRetake = async (slot: SessionSlot): Promise<void> => {
    const bridge = window.photobooth;
    if (!bridge || !sessionId || !reviewRecord || !cameraReady) return;
    if (slot.pendingPhotoId) {
      setBusy(true);
      setRetakeBusySlot(slot.slotNumber);
      try {
        await finishPendingRetake(sessionId, slot);
        resetActivity();
        await loadReviewSession(sessionId);
        await refreshUnfinishedSessions();
      } catch (error) { setErrorMessage(toErrorMessage(error, 'Could not finish the saved retake.')); }
      finally { setRetakeBusySlot(null); setBusy(false); }
      return;
    }
    if (!canRetake(reviewRecord.retakeLimit, reviewRecord.retakesUsed)) return;
    setRetakeBusySlot(slot.slotNumber);
    setCurrentSlot(slot.slotNumber);
    setScreen('capturing');
    setErrorMessage('');
    try {
      setStatus(`Get ready to retake photo ${slot.slotNumber}…`);
      if (!await runCountdown(countdownSeconds)) { setScreen('review'); return; }
      const video = videoRef.current;
      if (!video || !currentStream.current) throw new Error('The camera is not ready for capture.');
      setBoothFlash(true);
      playShutterSound(soundEnabled);
      const original = await capturePhotoFrom({ device: camera, deviceId: selectedCameraId, video });
      window.setTimeout(() => setBoothFlash(false), 180);
      const retakeBytes = await blobToBytes(original.blob);
      const pending = await bridge.saveRetakeOriginalPhoto(sessionId, slot.slotNumber, retakeBytes, original.width, original.height);
      await saveGuestDownloadCopy(bridge, pending.photoId, original.blob, { filter: reviewRecord.filterId ?? sessionFilterId, watermark: guestCopyWatermark() });
      setPreviewImage(original.blob);
      setStatus('Retake photo saved.');
      await bridge.commitRetake(sessionId, slot.slotNumber, pending.photoId);
      void bridge.setRemoteSlotPhoto(slot.slotNumber, retakeBytes).catch(() => undefined);
      setSlotVersions((current) => ({ ...current, [slot.slotNumber]: (current[slot.slotNumber] ?? 0) + 1 }));
      await loadReviewSession(sessionId);
      setStatus(`Photo ${slot.slotNumber} replaced · previous version saved`);
      resetActivity();
      await wait(700);
      setPhotoPreviewUrl((current) => { if (current) URL.revokeObjectURL(current); return ''; });
      setScreen('review');
      await refreshUnfinishedSessions();
    } catch (error) {
      setErrorMessage(toErrorMessage(error, 'Retake failed. Your saved photos are safe.'));
      setScreen('review');
      if (sessionId) await loadReviewSession(sessionId).catch(() => undefined);
      await refreshUnfinishedSessions();
    } finally { setRetakeBusySlot(null); setCurrentSlot(0); }
  };

  const handleRevert = async (slot: SessionSlot): Promise<void> => {
    if (!window.photobooth || !sessionId || !slot.previousPhotoId) return;
    setBusy(true);
    setErrorMessage('');
    try {
      await window.photobooth.revertRetake(sessionId, slot.slotNumber);
      await loadReviewSession(sessionId);
      setStatus(`Previous photo restored in slot ${slot.slotNumber}`);
    } catch (error) {
      setErrorMessage(toErrorMessage(error, 'Could not restore the previous photo.'));
    } finally { setBusy(false); }
  };

  const returnToReady = useCallback((statusOverride?: string): void => {
    sessionRunRef.current += 1;
    activeModeRef.current = 'photo';
    sequenceCancelled.current = true;
    cancelCountdown.current?.();
    setCountdown(null);
    setScreen('ready');
    setSessionId('');
    setAnimationUrl((current) => { if (current) URL.revokeObjectURL(current); return ''; });
    setAnimationNote('');
    releaseBurst();
    setReviewRecord(null);
    setReviewImages([]);
    setSlotVersions({});
    setHasFinishedImage(false);
    void window.photobooth?.clearRemoteMedia().catch(() => undefined);
    setShareUrl('');
    setShareQrDataUrl('');
    setShareStatus('');
    setPrintStatus('Not printed yet');
    onResetPrintJobId();
    clearReviewUrls();
    setFinalOutputUrl((current) => { if (current) URL.revokeObjectURL(current); return ''; });
    setPhotoPreviewUrl((current) => { if (current) URL.revokeObjectURL(current); return ''; });
    setErrorMessage('');
    setBoothMenuOpen(false);
    setShareSecondsLeft(SHARE_SECONDS);
    setGalleryBusy(false);
    setStatus(statusOverride ?? 'Camera is ready');
    setAttractVisible(Boolean(event?.attractEnabled) && adminLockedRef.current);
    void refreshUnfinishedSessions();
  }, [clearReviewUrls, event?.attractEnabled, onResetPrintJobId, refreshUnfinishedSessions, releaseBurst, setAttractVisible, setBoothMenuOpen, setErrorMessage, setGalleryBusy, setPrintStatus, setStatus]);

  const returnToReadyRef = useRef(returnToReady);
  returnToReadyRef.current = returnToReady;

  useEffect(() => {
    if (screen !== 'finished' || !adminLocked) return undefined;
    setShareSecondsLeft(SHARE_SECONDS);
    return undefined;
  }, [screen, adminLocked]);

  useEffect(() => {
    if (screen !== 'finished' || !adminLocked || shareTimerPaused) return undefined;
    const timer = window.setInterval(() => setShareSecondsLeft((left) => Math.max(0, left - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [screen, adminLocked, shareTimerPaused]);

  useEffect(() => {
    if (screen !== 'finished' || !adminLocked || shareTimerPaused || shareSecondsLeft > 0) return;
    returnToReadyRef.current();
  }, [screen, adminLocked, shareTimerPaused, shareSecondsLeft]);

  const handleDeleteSession = async (): Promise<void> => {
    if (!window.photobooth || !sessionId) return;
    try {
      const result = await window.photobooth.deleteSession(sessionId);
      setQueueWarning('');
      returnToReady(`Session deleted · ${result.deletedFiles} files removed`);
      await refreshUnfinishedSessions();
    } catch (error) { setErrorMessage(toErrorMessage(error, 'Could not delete the session. Its photos are still on the booth.')); }
  };

  return {
    screen, setScreen, sessionId, sessionShotCount, sessionFilterId, countdown, clearCountdown,
    capturedSlots, currentSlot, boothFlash, photoPreviewUrl,
    reviewRecord, reviewImages, slotVersions, finalOutputUrl, hasFinishedImage, animationUrl, animationNote,
    shareUrl, shareStatus, setShareStatus, shareQrDataUrl, shareSecondsLeft,
    busy, setBusy, retakeBusySlot,
    handleStartSession, startSessionWithLayout, handleContinue, rerenderWithFilter,
    handleResumeSession, handleDiscardSession, handleRetake, handleRevert,
    abandonForIdle, returnToReady, handleDeleteSession,
  };
}
