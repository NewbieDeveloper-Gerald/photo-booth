import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CAPTURE_MODES, capturePhotoFrom, cssPhotoFilter, isSimulatedDeviceId, isValidRetakeLimit, type CameraResolution, type CaptureMode, type PhotoFilterId } from '../features/capture';
import { defaultLayoutIdForShots } from '../features/events';
import { getLayoutPreset, layoutPresets, templateFromCatalogPreset, type TemplateDocument, type TemplateSummary } from '../features/layouts';
import type { PrintJob, PrinterProfile, PrinterProfileDraft, PrintQueueSummary } from '../features/printing';
import { buildRemoteView, type UsbLinkStatus } from '../features/remote-guest';
import type { RetentionStatus } from '../features/retention';
import type { LinkChannel, SendLinkOutcome, UploadQueueSummary } from '../features/sharing';
import { BoothFlow } from './booth/BoothFlow';
import { templateToBooth } from './booth/booth-templates';
import type { BoothGalleryItem } from './booth/booth-types';
import { AdminSecurityCard } from './components/AdminSecurityCard';
import { AnalyticsCard } from './components/AnalyticsCard';
import { AttractScreen } from './components/AttractScreen';
import { CameraSettingsCard } from './components/CameraSettingsCard';
import { CameraSourceCard } from './components/CameraSourceCard';
import { ConfirmAction } from './components/ConfirmAction';
import { ConsentDialog } from './components/ConsentDialog';
import { EventSetupCard } from './components/EventSetupCard';
import { ExitDialog } from './components/ExitDialog';
import { FilterPicker } from './components/FilterPicker';
import { HotkeyHelp } from './components/HotkeyHelp';
import { LayoutPicker } from './components/LayoutPicker';
import { PrinterProfileCard } from './components/PrinterProfileCard';
import { PrintQueueCard } from './components/PrintQueueCard';
import { RecoveryCard } from './components/RecoveryCard';
import { RemoteGuestCard } from './components/RemoteGuestCard';
import { RetentionNote } from './components/RetentionNote';
import { ReviewSection } from './components/ReviewSection';
import { SendLinkCard } from './components/SendLinkCard';
import { SlotProgress } from './components/SlotProgress';
import { StudioGalleryDrawer } from './components/StudioGalleryDrawer';
import { TemplateEditor } from './components/TemplateEditor';
import { UploadQueueCard } from './components/UploadQueueCard';
import { UsbScreenCard } from './components/UsbScreenCard';
import { useCameraController } from './hooks/useCameraController';
import { useIdleTimeout } from './hooks/useIdleTimeout';
import { useRemoteGuestSync } from './hooks/useRemoteGuestSync';
import { useSessionFlow } from './hooks/useSessionFlow';
import { loadAttractSlides, type AttractSlide } from './lib/attract-slides';
import { playShutterSound } from './lib/booth-audio';
import { isTypingTarget, matchHotkey } from './lib/hotkeys';
import { boothLayoutChoices } from './lib/offered-layouts';
import { readPreference, savePreference } from './lib/preferences';
import { DEFAULT_ACCENT_COLOR, DEFAULT_CONSENT_TEXT, DEFAULT_PRIMARY_COLOR, DEFAULT_THANK_YOU_TEXT, DEFAULT_WELCOME_TEXT } from '../shared/constants/branding-defaults';
import { MAX_DISK_WARNING_GB, PRINT_QUEUE_POLL_MS, UPLOAD_STATUS_POLL_MS } from '../shared/constants/limits';
import { toErrorMessage } from '../shared/errors';
import type { AdminPinAttempt } from '../shared/types/admin-pin';
import type { AttractMedia } from '../shared/types/attract';
import type { ActiveEvent, EventSettings } from '../shared/types/event';
import type { RemoteCommand } from '../shared/types/remote-guest';
import type { UnfinishedSession } from '../shared/types/session';

type OperatorTab = 'studio' | 'event' | 'hardware' | 'sharing';

const OPERATOR_TABS: Array<{ id: OperatorTab; label: string }> = [
  { id: 'studio', label: 'Studio' },
  { id: 'event', label: 'Event' },
  { id: 'hardware', label: 'Hardware' },
  { id: 'sharing', label: 'Sharing' },
];

const ICON_CAMERA = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h2l1.4-2h4.2l1.4 2h2A2.5 2.5 0 0 1 20 8.5v9A2.5 2.5 0 0 1 17.5 20h-11A2.5 2.5 0 0 1 4 17.5z" />
    <circle cx="12" cy="13" r="3.5" />
  </svg>
);

const ICON_LOCK = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </svg>
);

const resolutionOptions: Array<{ value: CameraResolution; label: string }> = [
  { value: 'best', label: 'Best available' },
  { value: '1280x720', label: 'HD · 1280 × 720' },
  { value: '1920x1080', label: 'Full HD · 1920 × 1080' },
  { value: '3840x2160', label: '4K · 3840 × 2160' },
];

export function App(): React.JSX.Element {
  const [activeTab, setActiveTab] = useState<OperatorTab>('studio');
  const [captureMode, setCaptureMode] = useState<CaptureMode>('photo');
  const [countdownSeconds, setCountdownSeconds] = useState(5);
  const [nextShotCountdown, setNextShotCountdown] = useState(3);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [mirrorPreview, setMirrorPreview] = useState(true);
  const [framingGuide, setFramingGuide] = useState(true);
  const [localWifiShare, setLocalWifiShare] = useState(true);
  const [studioGalleryOpen, setStudioGalleryOpen] = useState(false);
  const [testShot, setTestShot] = useState<{ url: string; width: number; height: number } | null>(null);
  const [testShotBusy, setTestShotBusy] = useState(false);
  const [status, setStatus] = useState('Checking for cameras…');
  const [errorMessage, setErrorMessage] = useState('');
  const [event, setEvent] = useState<ActiveEvent | null>(null);
  const [events, setEvents] = useState<EventSettings[]>([]);
  const [eventDraft, setEventDraft] = useState<EventSettings | null>(null);
  const [eventLogoDataUrl, setEventLogoDataUrl] = useState<string | null>(null);
  const [eventMessage, setEventMessage] = useState('');
  const [retakeLimitDraft, setRetakeLimitDraft] = useState('3');
  const [diskWarningGB, setDiskWarningGB] = useState('2');
  const [printers, setPrinters] = useState<Array<{ name: string; displayName: string; isDefault?: boolean; status?: number }>>([]);
  const [selectedPrinterName, setSelectedPrinterName] = useState('');
  const [printStatus, setPrintStatus] = useState('Not printed yet');
  const [printJobId, setPrintJobId] = useState('');
  const [printJobs, setPrintJobs] = useState<PrintJob[]>([]);
  const [printSummary, setPrintSummary] = useState<PrintQueueSummary | null>(null);
  const [printerProfiles, setPrinterProfiles] = useState<PrinterProfile[]>([]);
  const [usbLink, setUsbLink] = useState<UsbLinkStatus | null>(null);
  const [attractVisible, setAttractVisible] = useState(false);
  const [attractMedia, setAttractMedia] = useState<AttractMedia[]>([]);
  const [attractSlides, setAttractSlides] = useState<AttractSlide[]>([]);
  const [selectedFilterId, setSelectedFilterId] = useState<PhotoFilterId>('none');
  const [downloadBaseUrl, setDownloadBaseUrl] = useState('');
  const [selectedLayoutId, setSelectedLayoutId] = useState('double-strip-3');
  const [templates, setTemplates] = useState<TemplateSummary[]>([]);
  const [layoutDocuments, setLayoutDocuments] = useState<Record<string, TemplateDocument>>({});
  const [editorOpen, setEditorOpen] = useState(false);
  const [unfinishedSessions, setUnfinishedSessions] = useState<UnfinishedSession[]>([]);
  const [uploadQueue, setUploadQueue] = useState<UploadQueueSummary | null>(null);
  const [queueWarning, setQueueWarning] = useState('');
  const [retention, setRetention] = useState<RetentionStatus | null>(null);
  const [galleryPasswordDraft, setGalleryPasswordDraft] = useState('');
  const [galleryLink, setGalleryLink] = useState('');
  const [pinConfigured, setPinConfigured] = useState(false);
  const [adminLocked, setAdminLocked] = useState(false);
  const [showUnlock, setShowUnlock] = useState(false);
  const [pinDraft, setPinDraft] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [currentPinDraft, setCurrentPinDraft] = useState('');
  const [pinError, setPinError] = useState('');
  const [consentText, setConsentText] = useState(DEFAULT_CONSENT_TEXT);
  const [consentOpen, setConsentOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [boothMenuOpen, setBoothMenuOpen] = useState(false);
  const [sharePromptOpen, setSharePromptOpen] = useState(false);
  const [gallery, setGallery] = useState<BoothGalleryItem[]>([]);
  const [galleryBusy, setGalleryBusy] = useState(false);
  const [exitPrompt, setExitPrompt] = useState(false);
  const [exitPin, setExitPin] = useState('');

  const clearCountdownRef = useRef<() => void>(() => undefined);
  const clearCountdownBridge = useCallback(() => clearCountdownRef.current(), []);

  const {
    camera, edsdkCamera, videoRef, currentStream,
    cameras, selectedCameraId, resolution, actualResolution, cameraReady,
    tetherStatus, simulatedCameraEnabled,
    initializeCamera, stopCurrentStream, refreshCameras, refreshTetherStatus,
    handleCameraChange, handleResolutionChange, handleSimulatedCameraToggle, useWebcamFallback,
  } = useCameraController({ adminLocked, errorMessage, setStatus, setErrorMessage, clearCountdown: clearCountdownBridge });

  const loadLayoutDocument = useCallback(async (templateId: string): Promise<TemplateDocument> => {
    if (window.photobooth) return window.photobooth.getTemplate(templateId);
    return templateFromCatalogPreset(getLayoutPreset(templateId));
  }, []);

  const refreshUnfinishedSessions = useCallback(async (): Promise<void> => {
    if (!window.photobooth) return;
    try { setUnfinishedSessions(await window.photobooth.listUnfinishedSessions()); }
    catch { setErrorMessage('Could not load unfinished sessions. Your saved photos remain on disk.'); }
  }, []);

  const refreshUploadQueue = useCallback(async (): Promise<void> => {
    if (!window.photobooth) return;
    try { setUploadQueue(await window.photobooth.getUploadQueue()); }
    catch { setUploadQueue(null); }
  }, []);

  const refreshPrintQueue = useCallback(async (eventId?: string): Promise<void> => {
    const bridge = window.photobooth;
    if (!bridge) return;
    try {
      const [summary, jobs] = await Promise.all([bridge.getPrintQueueSummary(eventId), bridge.listPrintJobs(eventId)]);
      setPrintSummary(summary);
      setPrintJobs(jobs);
    } catch { setPrintSummary(null); }
  }, []);

  const sendPrintJob = useCallback(async (activeSessionId: string, copies = 1): Promise<void> => {
    const bridge = window.photobooth;
    if (!bridge || !selectedPrinterName) { setPrintStatus('No printer selected. Choose one, then print.'); return; }
    const count = Math.max(1, Math.min(20, Math.round(copies)));
    try {
      let lastJob: PrintJob | null = null;
      for (let i = 0; i < count; i += 1) {
        lastJob = await bridge.enqueuePrintJob(activeSessionId, selectedPrinterName);
      }
      if (lastJob) {
        setPrintJobId(lastJob.id);
        setPrintStatus(count > 1 ? `Queued ${count} copies · ${lastJob.printerName}` : `Queued · ${lastJob.printerName}`);
      }
      await refreshPrintQueue(event?.id);
    } catch (error) { setPrintStatus(`Failed · ${toErrorMessage(error, 'printer error')}`); }
  }, [event?.id, refreshPrintQueue, selectedPrinterName]);

  const layoutChoices = useMemo(() => event ? boothLayoutChoices(event, templates) : [], [event, templates]);
  const resetPrintJobId = useCallback(() => setPrintJobId(''), []);

  const session = useSessionFlow({
    camera, selectedCameraId, cameraReady, videoRef, currentStream,
    event, eventLogoDataUrl, selectedLayoutId, selectedFilterId,
    captureMode, countdownSeconds, nextShotCountdown, soundEnabled, localWifiShare,
    diskWarningGB, downloadBaseUrl, selectedPrinterName,
    pinConfigured, adminLocked, layoutChoicesCount: layoutChoices.length, shareTimerPaused: sharePromptOpen, unfinishedSessions,
    loadLayoutDocument, sendPrintJob, onResetPrintJobId: resetPrintJobId, refreshUnfinishedSessions, refreshUploadQueue,
    setEvent, setSelectedLayoutId, setStatus, setErrorMessage, setPrintStatus,
    setQueueWarning, setAdminLocked, setShowUnlock, setConsentOpen,
    setBoothMenuOpen, setAttractVisible, setGalleryBusy,
  });
  clearCountdownRef.current = session.clearCountdown;

  useEffect(() => {
    let cancelled = false;
    const offered = layoutChoices.filter((choice) => !layoutDocuments[choice.id]);
    if (offered.length === 0) return;
    void Promise.all(offered.map(async (choice) => ({ id: choice.id, document: await loadLayoutDocument(choice.id).catch(() => null) })))
      .then((loaded) => {
        if (cancelled) return;
        const usable = loaded.filter((item): item is { id: string; document: TemplateDocument } => item.document !== null);
        if (usable.length > 0) setLayoutDocuments((current) => ({ ...current, ...Object.fromEntries(usable.map((item) => [item.id, item.document])) }));
      });
    return () => { cancelled = true; };
  }, [layoutChoices, layoutDocuments, loadLayoutDocument]);

  useEffect(() => {
    if (!event) return;
    setSelectedFilterId(event.filterId);
  }, [event?.id, event?.filterId, event?.filterChoiceEnabled]);

  useEffect(() => {
    const first = layoutChoices[0];
    if (!first || layoutChoices.some((choice) => choice.id === selectedLayoutId)) return;
    setSelectedLayoutId(first.id);
  }, [layoutChoices, selectedLayoutId]);

  useEffect(() => {
    if (!window.photobooth || (session.screen !== 'ready' && session.screen !== 'finished')) return;
    const activeEventId = event?.id;
    void refreshPrintQueue(activeEventId);
    const timer = setInterval(() => void refreshPrintQueue(activeEventId), PRINT_QUEUE_POLL_MS);
    return () => clearInterval(timer);
  }, [session.screen, event?.id, refreshPrintQueue]);

  useEffect(() => {
    if (!printJobId) return;
    const job = printJobs.find((item) => item.id === printJobId);
    if (!job) return;
    if (job.status === 'queued') setPrintStatus(`Queued · ${job.printerName}`);
    else if (job.status === 'printing') setPrintStatus(`Printing · ${job.printerName}`);
    else if (job.status === 'done') setPrintStatus(`Done · ${job.printerName}`);
    else if (job.status === 'failed') setPrintStatus(`Failed · ${job.error ?? 'printer error'}`);
    else setPrintStatus('Print cancelled.');
  }, [printJobId, printJobs]);

  const releaseSlides = useRef<(() => void) | null>(null);
  const refreshAttractMedia = useCallback(async (eventId?: string): Promise<void> => {
    const bridge = window.photobooth;
    if (!bridge || !eventId) { setAttractMedia([]); setAttractSlides([]); return; }
    const listed = await bridge.listAttractMedia(eventId).catch(() => [] as AttractMedia[]);
    setAttractMedia(listed);
    const loaded = await loadAttractSlides(bridge, eventId, listed).catch(() => null);
    releaseSlides.current?.();
    releaseSlides.current = loaded?.release ?? null;
    setAttractSlides(loaded?.slides ?? []);
  }, []);

  useEffect(() => {
    void refreshAttractMedia(event?.id);
    return () => { releaseSlides.current?.(); releaseSlides.current = null; };
  }, [event?.id, refreshAttractMedia]);

  useEffect(() => {
    if (!window.photobooth || session.screen !== 'ready') return;
    const refreshBackgroundStatus = async (): Promise<void> => {
      await Promise.all([refreshUploadQueue(), window.photobooth?.getRetentionStatus().then(setRetention).catch(() => setRetention(null))]);
    };
    void refreshBackgroundStatus();
    const timer = setInterval(() => void refreshBackgroundStatus(), UPLOAD_STATUS_POLL_MS);
    return () => clearInterval(timer);
  }, [session.screen, refreshUploadQueue]);

  useEffect(() => {
    let cancelled = false;
    const initialize = async (): Promise<void> => {
      const [
        savedCamera, savedCountdown, savedNextCountdown, savedResolution, savedDiskWarning,
        savedPrinter, savedDownloadBaseUrl, savedConsentText, savedSimulatedCamera,
        savedSound, savedMirror, savedGuide, savedLocalWifi,
      ] = await Promise.all([
        readPreference('selectedCameraId').catch(() => null),
        readPreference('countdownSeconds').catch(() => null),
        readPreference('nextShotCountdown').catch(() => null),
        readPreference('cameraResolution').catch(() => null),
        readPreference('lowDiskWarningGB').catch(() => null),
        readPreference('selectedPrinterName').catch(() => null),
        readPreference('downloadBaseUrl').catch(() => null),
        readPreference('consentText').catch(() => null),
        readPreference('simulatedCamera').catch(() => null),
        readPreference('soundEnabled').catch(() => null),
        readPreference('mirrorPreview').catch(() => null),
        readPreference('framingGuide').catch(() => null),
        readPreference('localWifiShare').catch(() => null),
      ]);
      if (savedDownloadBaseUrl) setDownloadBaseUrl(savedDownloadBaseUrl);
      if (savedConsentText) setConsentText(savedConsentText);
      if (savedSound === 'off') setSoundEnabled(false);
      if (savedMirror === 'off') setMirrorPreview(false);
      if (savedGuide === 'off') setFramingGuide(false);
      if (savedLocalWifi === 'off') setLocalWifiShare(false);
      if (window.photobooth) {
        const configured = await window.photobooth.hasAdminPin().catch(() => false);
        setPinConfigured(configured);
        setAdminLocked(configured);
      }
      if (savedPrinter) setSelectedPrinterName(savedPrinter);
      if (window.photobooth) {
        const availablePrinters = await window.photobooth.listPrinters().catch(() => []);
        if (cancelled) return;
        setPrinters(availablePrinters);
        const preferred = savedPrinter && availablePrinters.some((printer) => printer.name === savedPrinter) ? savedPrinter : availablePrinters.find((printer) => printer.isDefault)?.name ?? availablePrinters[0]?.name ?? '';
        setSelectedPrinterName(preferred);
        if (!savedPrinter && preferred) void savePreference('selectedPrinterName', preferred);
        setUsbLink(await window.photobooth.getUsbLinkStatus().catch(() => null));
        const savedProfiles = await window.photobooth.listPrinterProfiles().catch(() => []);
        if (!cancelled) setPrinterProfiles(savedProfiles);
      }
      if (savedDiskWarning !== null && Number.isFinite(Number(savedDiskWarning)) && Number(savedDiskWarning) >= 0 && Number(savedDiskWarning) <= 1000) setDiskWarningGB(savedDiskWarning);
      if (cancelled) return;
      const seconds = Number(savedCountdown);
      if (Number.isInteger(seconds) && seconds >= 3 && seconds <= 10) setCountdownSeconds(seconds);
      const nextSeconds = Number(savedNextCountdown);
      if (Number.isInteger(nextSeconds) && nextSeconds >= 1 && nextSeconds <= 10) setNextShotCountdown(nextSeconds);
      const initialResolution: CameraResolution = savedResolution && resolutionOptions.some((item) => item.value === savedResolution)
        ? savedResolution as CameraResolution : 'best';
      if (window.photobooth) {
        const [activeEvent, savedEvents, availableTemplates] = await Promise.all([
          window.photobooth.getActiveEvent().catch(() => null),
          window.photobooth.listEvents().catch(() => []),
          window.photobooth.listTemplates().catch(() => []),
        ]);
        if (cancelled) return;
        setEvents(savedEvents);
        setTemplates(availableTemplates);
        if (activeEvent) {
          setEvent(activeEvent);
          setEventDraft(activeEvent);
          setSelectedLayoutId(availableTemplates.some((item) => item.id === activeEvent.defaultLayoutId) ? activeEvent.defaultLayoutId : availableTemplates.find((item) => item.shots === activeEvent.shots)?.id ?? activeEvent.defaultLayoutId);
          setEventLogoDataUrl(await window.photobooth.getEventLogoDataUrl(activeEvent.id).catch(() => null));
          setRetakeLimitDraft(activeEvent.retakeLimit === -1 ? '' : String(activeEvent.retakeLimit));
        }
        await refreshUnfinishedSessions();
      } else {
        setTemplates(layoutPresets.map((preset) => ({ id: preset.id, name: preset.name, shots: preset.shots, copies: preset.copies, pagePreset: '4x6' as const, pageLabel: '4 × 6 in', builtIn: true })));
        setEvent({ id: 'preview-event', name: 'Default Event', shots: 3, retakeLimit: 3, printEnabled: true, expiryDays: 30, eventDate: null, logoPath: null, primaryColor: DEFAULT_PRIMARY_COLOR, accentColor: DEFAULT_ACCENT_COLOR, welcomeText: DEFAULT_WELCOME_TEXT, thankYouText: DEFAULT_THANK_YOU_TEXT, defaultLayoutId: 'double-strip-3', offeredLayoutIds: ['double-strip-3', 'double-strip-4', 'grid-4-portrait'], consentText: '', contactText: '', galleryToken: null, galleryPasswordSet: false, watermarkEnabled: false, watermarkPosition: 'bottom-right', watermarkScalePercent: 18, watermarkOpacity: 0.6, printLimitPerSession: 2, paperCount: 0, attractEnabled: true, attractIdleSeconds: 60, filterId: 'none', filterChoiceEnabled: false, animatedOutput: 'gif', sendLinkEnabled: true });
        setRetakeLimitDraft('3');
      }
      if (cancelled) return;
      await initializeCamera(savedCamera, initialResolution, savedSimulatedCamera === 'on');
    };
    void initialize();
    return () => { cancelled = true; stopCurrentStream(); };
  }, []);

  useEffect(() => window.photobooth?.onExitRequested(() => { setExitPrompt(true); setExitPin(''); setPinError(''); }), []);

  const attractAllowed = session.screen === 'ready' && Boolean(event?.attractEnabled) && !attractVisible
    && adminLocked && unfinishedSessions.length === 0 && !editorOpen && !consentOpen && !exitPrompt && !helpOpen;
  useIdleTimeout({ timeoutMs: (event?.attractIdleSeconds ?? 60) * 1000, enabled: attractAllowed, onIdle: () => setAttractVisible(true) });

  const loadEventBrand = async (active: ActiveEvent): Promise<void> => {
    setEvent(active); setEventDraft(active); setSelectedLayoutId(active.defaultLayoutId);
    setGalleryPasswordDraft(''); setGalleryLink('');
    setEventLogoDataUrl(await window.photobooth?.getEventLogoDataUrl(active.id).catch(() => null) ?? null);
    setRetakeLimitDraft(active.retakeLimit === -1 ? '' : String(active.retakeLimit));
  };

  const handleSelectEvent = async (eventId: string): Promise<void> => {
    if (!window.photobooth || !eventId) return;
    try { await loadEventBrand(await window.photobooth.selectActiveEvent(eventId)); setEvents(await window.photobooth.listEvents()); setEventMessage('Active event changed.'); }
    catch (error) { setEventMessage(toErrorMessage(error, 'Could not select event.')); }
  };

  const handleNewEvent = (): void => {
    setEventDraft({ id: '', name: '', shots: 3, expiryDays: 30, eventDate: null, logoPath: null, primaryColor: DEFAULT_PRIMARY_COLOR, accentColor: DEFAULT_ACCENT_COLOR, welcomeText: DEFAULT_WELCOME_TEXT, thankYouText: DEFAULT_THANK_YOU_TEXT, defaultLayoutId: defaultLayoutIdForShots(3), offeredLayoutIds: [defaultLayoutIdForShots(3)], consentText: '', contactText: '', galleryToken: null, galleryPasswordSet: false, watermarkEnabled: false, watermarkPosition: 'bottom-right', watermarkScalePercent: 18, watermarkOpacity: 0.6, printLimitPerSession: 2, paperCount: 0, attractEnabled: true, attractIdleSeconds: 60, filterId: 'none', filterChoiceEnabled: false, animatedOutput: 'gif', sendLinkEnabled: true });
    setEventLogoDataUrl(null); setEventMessage('New event details are not saved yet.');
  };

  const handleSaveEvent = async (): Promise<void> => {
    if (!window.photobooth || !eventDraft) return;
    try {
      const saved = await window.photobooth.saveEvent(galleryPasswordDraft ? { ...eventDraft, galleryPassword: galleryPasswordDraft } : eventDraft);
      await loadEventBrand(await window.photobooth.selectActiveEvent(saved.id));
      setEvents(await window.photobooth.listEvents());
      setGalleryPasswordDraft('');
      setEventMessage(galleryPasswordDraft ? 'Event saved, selected as active, and the gallery password updated.' : 'Event saved and selected as active.');
    } catch (error) { setEventMessage(toErrorMessage(error, 'Could not save event.')); }
  };

  const handleDuplicateEvent = async (): Promise<void> => {
    if (!window.photobooth || !event?.id) return;
    try {
      const duplicate = await window.photobooth.duplicateEvent(event.id);
      await loadEventBrand(await window.photobooth.selectActiveEvent(duplicate.id));
      setEvents(await window.photobooth.listEvents());
      setEventMessage('Event duplicated and selected. Edit the copy, then save.');
    } catch (error) { setEventMessage(toErrorMessage(error, 'Could not duplicate event.')); }
  };

  const handleChooseEventLogo = async (): Promise<void> => {
    if (!window.photobooth || !eventDraft) return;
    try {
      let eventId = eventDraft.id;
      if (!eventId) {
        const saved = await window.photobooth.saveEvent(galleryPasswordDraft ? { ...eventDraft, galleryPassword: galleryPasswordDraft } : eventDraft);
        eventId = saved.id;
        await loadEventBrand(await window.photobooth.selectActiveEvent(eventId));
        setEvents(await window.photobooth.listEvents());
      }
      const logo = await window.photobooth.chooseEventLogo(eventId);
      if (logo) {
        setEventLogoDataUrl(logo);
        setEvents(await window.photobooth.listEvents());
        setEventMessage('Logo copied into the booth event assets.');
      }
    } catch (error) { setEventMessage(toErrorMessage(error, 'Could not add logo.')); }
  };

  const pinRefusal = (attempt: Extract<AdminPinAttempt, { ok: false }>): string => attempt.reason === 'locked'
    ? `Too many wrong PINs. Try again in ${Math.ceil(attempt.retryInMs / 1000)} s.`
    : `Incorrect admin PIN. ${attempt.attemptsRemaining} ${attempt.attemptsRemaining === 1 ? 'try' : 'tries'} left.`;

  const savePin = async (): Promise<void> => {
    if (!window.photobooth) return;
    if (!/^\d{6,12}$/.test(pinDraft) || pinDraft !== pinConfirm) { setPinError('Enter matching PINs of 6 to 12 digits.'); return; }
    try {
      await window.photobooth.setAdminPin(pinDraft, pinConfigured ? currentPinDraft : '');
      setPinConfigured(true); setAdminLocked(false);
      setPinError('Admin PIN saved. Lock the booth before guests use it.');
      setPinDraft(''); setPinConfirm(''); setCurrentPinDraft('');
    } catch (error) { setPinError(toErrorMessage(error, 'Could not save admin PIN.')); }
  };

  const unlockAdmin = async (): Promise<void> => {
    if (!window.photobooth) return;
    const attempt = await window.photobooth.verifyAdminPin(currentPinDraft)
      .catch((): AdminPinAttempt => ({ ok: false, reason: 'wrong-pin', attemptsRemaining: 0, lockedUntil: null, retryInMs: 0 }));
    if (!attempt.ok) { setPinError(pinRefusal(attempt)); return; }
    if (session.screen === 'template' || session.screen === 'browse') session.setScreen('ready');
    setAdminLocked(false); setShowUnlock(false); setCurrentPinDraft(''); setPinError('');
  };

  const submitExit = async (): Promise<void> => {
    if (!window.photobooth) return;
    const attempt = await window.photobooth.exitKioskWithPin(exitPin)
      .catch((): AdminPinAttempt => ({ ok: false, reason: 'wrong-pin', attemptsRemaining: 0, lockedUntil: null, retryInMs: 0 }));
    if (!attempt.ok) { setPinError(`${pinRefusal(attempt)} The booth stays locked.`); return; }
    setExitPrompt(false);
  };

  const handlePrinterChange = (printerName: string): void => {
    setSelectedPrinterName(printerName);
    void savePreference('selectedPrinterName', printerName).catch(() => setErrorMessage('Could not save the printer choice.'));
  };

  const handleReprint = async (): Promise<void> => {
    const bridge = window.photobooth;
    if (!session.sessionId || !bridge || !selectedPrinterName) { setPrintStatus('Choose a printer before printing.'); return; }
    session.setBusy(true);
    try {
      const previous = printJobs.find((job) => job.sessionId === session.sessionId && job.status !== 'cancelled' && job.printerName === selectedPrinterName);
      const job = previous ? await bridge.reprintJob(previous.id) : await bridge.enqueuePrintJob(session.sessionId, selectedPrinterName);
      setPrintJobId(job.id);
      setPrintStatus(`Queued · ${job.printerName}`);
      await refreshPrintQueue(event?.id);
    } catch (error) { setPrintStatus(`Failed · ${toErrorMessage(error, 'printer error')}`); }
    finally { session.setBusy(false); }
  };

  const refreshUsbLink = useCallback(async (): Promise<void> => {
    if (!window.photobooth) return;
    setUsbLink(await window.photobooth.getUsbLinkStatus().catch(() => null));
  }, []);

  const refreshPrinterProfiles = async (): Promise<void> => {
    if (!window.photobooth) return;
    setPrinterProfiles(await window.photobooth.listPrinterProfiles().catch(() => []));
  };

  const handleSavePrinterProfile = async (draft: PrinterProfileDraft): Promise<void> => {
    if (!window.photobooth) throw new Error('Printer profiles need the desktop app.');
    await window.photobooth.savePrinterProfile(draft);
    await refreshPrinterProfiles();
  };

  const handleDeletePrinterProfile = async (profileId: string): Promise<void> => {
    if (!window.photobooth) return;
    await window.photobooth.deletePrinterProfile(profileId);
    await refreshPrinterProfiles();
  };

  const handleCheckPrinterProfile = async (profileId: string, checked: boolean): Promise<void> => {
    if (!window.photobooth) return;
    await window.photobooth.markPrinterProfileChecked(profileId, checked);
    await refreshPrinterProfiles();
  };

  const handleTestPrintProfile = async (profile: PrinterProfile): Promise<string> => {
    if (!window.photobooth) throw new Error('The test sheet needs the desktop app.');
    const result = await window.photobooth.printProfileTestSheet(profile.id, selectedPrinterName);
    return `Test sheet sent to the printer — ${result.description}. Check the frame and the hairline pairs, then tick it as checked.`;
  };

  const handleSetPrintPaused = async (paused: boolean): Promise<void> => {
    if (!window.photobooth) return;
    try {
      await window.photobooth.setPrintQueuePaused(paused);
      setPrintStatus(paused ? 'Print queue paused — nothing is sent to the printer.' : 'Print queue resumed.');
      await refreshPrintQueue(event?.id);
    } catch (error) { setErrorMessage(toErrorMessage(error, 'Could not change the print queue.')); }
  };

  const handleCancelPrintJob = async (jobId: string): Promise<void> => {
    if (!window.photobooth) return;
    try { await window.photobooth.cancelPrintJob(jobId); await refreshPrintQueue(event?.id); }
    catch (error) { setErrorMessage(toErrorMessage(error, 'Could not cancel that print.')); }
  };

  const handleSendLink = async (channel: LinkChannel, target: string): Promise<SendLinkOutcome> => {
    if (!window.photobooth) throw new Error('Sending the link needs the desktop app.');
    if (!session.sessionId) throw new Error('The link can be sent once a session is finished.');
    return window.photobooth.sendSessionLink(session.sessionId, channel, target);
  };

  const sendLinkFor = async (targetSession: string, channel: 'email' | 'sms', target: string): Promise<void> => {
    if (!window.photobooth) throw new Error('Sending the link needs the desktop app.');
    const outcome = await window.photobooth.sendSessionLink(targetSession, channel, target);
    session.setShareStatus(`Sent to ${outcome.maskedTarget} · ${outcome.detail}`);
  };

  const refreshBoothGallery = useCallback(async (): Promise<void> => {
    const bridge = window.photobooth;
    if (!bridge || !event) { setGallery([]); return; }
    setGalleryBusy(true);
    try { setGallery(await bridge.listBoothGallery(event.id, 60)); }
    catch { setGallery([]); }
    finally { setGalleryBusy(false); }
  }, [event]);

  useEffect(() => {
    if (session.screen === 'ready' || session.screen === 'browse') void refreshBoothGallery();
  }, [session.screen, refreshBoothGallery]);

  const handleAddAttractMedia = async (): Promise<void> => {
    const bridge = window.photobooth;
    if (!bridge || !event) return;
    session.setBusy(true);
    try { await bridge.addAttractMedia(event.id); await refreshAttractMedia(event.id); setEventMessage('Attract screen media updated. The loop is available on the idle screen.'); }
    catch (error) { setEventMessage(toErrorMessage(error, 'Could not add that attract screen file.')); }
    finally { session.setBusy(false); }
  };

  const handleRemoveAttractMedia = async (mediaId: string): Promise<void> => {
    const bridge = window.photobooth;
    if (!bridge || !event) return;
    session.setBusy(true);
    try { await bridge.removeAttractMedia(event.id, mediaId); await refreshAttractMedia(event.id); }
    catch (error) { setEventMessage(toErrorMessage(error, 'Could not remove that attract screen file.')); }
    finally { session.setBusy(false); }
  };

  const saveDiskWarning = (): void => {
    const threshold = Number(diskWarningGB);
    if (!Number.isFinite(threshold) || threshold < 0 || threshold > MAX_DISK_WARNING_GB) { setDiskWarningGB('2'); return; }
    setDiskWarningGB(String(threshold));
    void savePreference('lowDiskWarningGB', String(threshold)).catch(() => setErrorMessage('Could not save the disk warning threshold.'));
  };

  const handleShowGalleryLink = async (): Promise<void> => {
    if (!window.photobooth || !event) return;
    try {
      const link = await window.photobooth.createGalleryLink(event.id);
      setGalleryLink(link.url);
      setEventMessage(link.passwordProtected ? 'Gallery link ready (password protected).' : 'Gallery link ready. Set a password if guests should not open it freely.');
    } catch (error) { setEventMessage(toErrorMessage(error, 'Could not create the gallery link. Set the public HTTPS download URL first.')); }
  };

  const handleRemoveGalleryPassword = async (): Promise<void> => {
    if (!window.photobooth || !eventDraft?.id) return;
    try {
      await window.photobooth.setGalleryPassword(eventDraft.id, null);
      setEventDraft((current) => (current ? { ...current, galleryPasswordSet: false } : current));
      setEvent((current) => (current && current.id === eventDraft.id ? { ...current, galleryPasswordSet: false } : current));
      setEventMessage('Gallery password removed.');
    } catch (error) { setEventMessage(toErrorMessage(error, 'Could not remove the gallery password.')); }
  };

  const handleDeleteEvent = async (): Promise<void> => {
    if (!window.photobooth || !event) return;
    try {
      const result = await window.photobooth.deleteEvent(event.id);
      setEvents(await window.photobooth.listEvents());
      setEventMessage(`Event deleted · ${result.deletedSessions} sessions and ${result.deletedFiles} files removed`);
      const active = await window.photobooth.getActiveEvent().catch(() => null);
      if (active) await loadEventBrand(active);
    } catch (error) { setEventMessage(toErrorMessage(error, 'Could not delete the event.')); }
  };

  const handleExportEvent = async (): Promise<void> => {
    if (!window.photobooth || !event) return;
    session.setBusy(true); setErrorMessage('');
    try { const exportedTo = await window.photobooth.exportEvent(event.id); if (exportedTo) setStatus(`Event exported to ${exportedTo}`); }
    catch (error) { setErrorMessage(toErrorMessage(error, 'Event export failed. Your photos remain safe.')); }
    finally { session.setBusy(false); }
  };

  const handleRetakeLimitChange = async (limit: number): Promise<void> => {
    if (!window.photobooth) return;
    session.setBusy(true); setErrorMessage('');
    try {
      const updatedEvent = await window.photobooth.setActiveEventRetakeLimit(limit);
      setEvent(updatedEvent);
      setRetakeLimitDraft(updatedEvent.retakeLimit === -1 ? '' : String(updatedEvent.retakeLimit));
    } catch (error) { setErrorMessage(toErrorMessage(error, 'Could not save the event retake limit.')); }
    finally { session.setBusy(false); }
  };

  const saveRetakeLimitDraft = (): void => {
    if (retakeLimitDraft === '' || !isValidRetakeLimit(Number(retakeLimitDraft))) {
      setRetakeLimitDraft(event?.retakeLimit === -1 ? '' : String(event?.retakeLimit ?? 3));
      return;
    }
    const value = Number(retakeLimitDraft);
    if (value !== event?.retakeLimit) void handleRetakeLimitChange(value);
  };

  const handleCountdownChange = async (value: number): Promise<void> => {
    setCountdownSeconds(value);
    await savePreference('countdownSeconds', String(value)).catch(() => setErrorMessage('Could not save the countdown setting.'));
  };

  const handleNextShotCountdownChange = async (value: number): Promise<void> => {
    setNextShotCountdown(value);
    await savePreference('nextShotCountdown', String(value)).catch(() => setErrorMessage('Could not save the between-shot countdown.'));
  };

  const togglePreference = (key: 'soundEnabled' | 'mirrorPreview' | 'framingGuide' | 'localWifiShare', next: boolean, setter: (v: boolean) => void): void => {
    setter(next);
    void savePreference(key, next ? 'on' : 'off').catch(() => setErrorMessage('Could not save booth preference.'));
  };

  const clearTestShot = useCallback((): void => {
    setTestShot((current) => { if (current) URL.revokeObjectURL(current.url); return null; });
  }, []);

  useEffect(() => () => { setTestShot((current) => { if (current) URL.revokeObjectURL(current.url); return null; }); }, []);

  const handleQuickTestShot = async (): Promise<void> => {
    if (!cameraReady || testShotBusy) return;
    setTestShotBusy(true);
    setErrorMessage('');
    try {
      playShutterSound(soundEnabled);
      const photo = await capturePhotoFrom({ device: camera, deviceId: selectedCameraId, video: videoRef.current });
      const url = URL.createObjectURL(photo.blob);
      setTestShot((current) => { if (current) URL.revokeObjectURL(current.url); return { url, width: photo.width, height: photo.height }; });
      setStatus(`Test shot ready · ${photo.width} × ${photo.height}`);
    } catch (error) {
      setErrorMessage(toErrorMessage(error, 'Could not capture a test shot.'));
    } finally {
      setTestShotBusy(false);
    }
  };

  const handleDeleteGallerySession = async (targetSessionId: string): Promise<void> => {
    if (!window.photobooth) return;
    try {
      const result = await window.photobooth.deleteSession(targetSessionId);
      setStatus(`Session deleted · ${result.deletedFiles} files removed`);
      await refreshBoothGallery();
    } catch (error) {
      setErrorMessage(toErrorMessage(error, 'Could not delete the session.'));
    }
  };

  const handleFinishedFilterChange = (filterId: PhotoFilterId): void => {
    setSelectedFilterId(filterId);
    void session.rerenderWithFilter(filterId);
  };

  const liveFilterCss = cssPhotoFilter(selectedFilterId);
  const framingAspect = useMemo(() => {
    if (!framingGuide) return null;
    const doc = layoutDocuments[selectedLayoutId];
    const firstPhoto = doc?.elements.find((element) => element.kind === 'photo');
    if (!firstPhoto || !firstPhoto.width || !firstPhoto.height) return null;
    return firstPhoto.width / firstPhoto.height;
  }, [framingGuide, layoutDocuments, selectedLayoutId]);

  const usedSessionPrints = printJobs.filter((job) => job.sessionId === session.sessionId && job.status !== 'cancelled').length;
  const maxPrintCopies = event ? Math.max(1, event.printLimitPerSession - usedSessionPrints) : 1;

  const slotCount = session.sessionShotCount || event?.shots || 3;
  const isBusy = session.busy || session.screen === 'capturing' || session.retakeBusySlot !== null;

  const effectiveConsentText = event?.consentText.trim() ? event.consentText : consentText;

  const remoteView = buildRemoteView({
    boothScreen: (session.screen === 'capturing' || session.screen === 'processing') ? 'capturing' : session.screen === 'review' ? 'review' : session.screen === 'finished' ? 'finished' : 'ready',
    operatorWorking: !adminLocked,
    consentOpen,
    paused: Boolean(errorMessage),
    eventName: event?.name ?? '',
    welcomeText: event?.welcomeText ?? '',
    thankYouText: event?.thankYouText ?? '',
    primaryColor: event?.primaryColor ?? DEFAULT_PRIMARY_COLOR,
    accentColor: event?.accentColor ?? DEFAULT_ACCENT_COLOR,
    logoUrl: eventLogoDataUrl && eventLogoDataUrl.length < 120_000 ? eventLogoDataUrl : '',
    layoutCount: layoutChoices.length,
    shotCount: slotCount,
    currentShot: session.currentSlot,
    countdown: session.countdown,
    slots: (session.reviewRecord?.slots ?? []).map((slot) => ({ slotNumber: slot.slotNumber, photoId: slot.photoId })),
    shareUrl: session.shareUrl,
    consentText: effectiveConsentText,
    now: Date.now(),
  });

  const handleRemoteCommand = (command: RemoteCommand): void => {
    setAttractVisible(false);
    if (command.type === 'start') { session.handleStartSession({ fromRemote: true }); return; }
    if (command.type === 'consent') { void session.confirmConsentAndStart(); return; }
    if (command.type === 'continue') { void session.handleContinue(); return; }
    if (command.type === 'done') { session.returnToReady(); return; }
    if (command.type === 'reprint') { void handleReprint(); return; }
    const slot = session.reviewRecord?.slots.find((candidate) => candidate.slotNumber === command.slotNumber);
    if (slot) void session.handleRetake(slot);
  };

  const { remoteInfo, remoteError, remoteQrUrl, handleRemoteToggle, handleRemoteRotateLink } = useRemoteGuestSync({
    view: remoteView, videoRef, onCommand: handleRemoteCommand, onEnabledRefreshUsb: refreshUsbLink,
  });

  useEffect(() => {
    const bridge = window.photobooth;
    if (!bridge || session.screen !== 'ready' || adminLocked) return;
    let cancelled = false;
    const timer = window.setInterval(() => {
      void bridge.getUsbLinkStatus().then((next) => { if (!cancelled && next) setUsbLink(next); }).catch(() => undefined);
    }, 4000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [session.screen, adminLocked]);

  const lockGuestMode = (): void => {
    if (session.screen !== 'ready') return;
    setErrorMessage('');
    setAdminLocked(true); session.setScreen('ready'); setBoothMenuOpen(false);
    setShowUnlock(false); setPinDraft(''); setPinConfirm(''); setCurrentPinDraft(''); setPinError('');
  };

  const runHotkey = (action: ReturnType<typeof matchHotkey>): void => {
    if (!action) return;
    if (action === 'restart-session') {
      if (adminLocked) { setShowUnlock(true); setPinError('Unlock the settings before restarting a session.'); return; }
      if (!session.sessionId || (session.screen !== 'capturing' && session.screen !== 'review')) { setStatus('No session to restart.'); return; }
      void session.abandonForIdle(session.sessionId);
      setStatus('Session restarted; saved photos were backed up.');
      return;
    }
    if (action === 'reprint') {
      if (session.screen !== 'finished') { setPrintStatus('Nothing to reprint yet.'); return; }
      void handleReprint();
      return;
    }
    if (action === 'skip-upload') {
      const bridge = window.photobooth;
      if (!bridge) { setQueueWarning('Skipping uploads needs the desktop app.'); return; }
      void bridge.skipPendingUploads().then((skipped) => {
        setQueueWarning(skipped === 0 ? 'No uploads were waiting.' : `Skipped ${skipped} waiting upload${skipped === 1 ? '' : 's'}.`);
        return refreshUploadQueue();
      }).catch((error: unknown) => setQueueWarning(toErrorMessage(error, 'Could not skip the uploads.')));
      return;
    }
    if (adminLocked) { setShowUnlock(true); setPinError(''); }
    else setStatus('Settings are already unlocked.');
  };

  const runHotkeyRef = useRef(runHotkey);
  runHotkeyRef.current = runHotkey;
  useEffect(() => {
    const onKeyDown = (keyboardEvent: KeyboardEvent): void => {
      if (isTypingTarget(document.activeElement as HTMLElement | null)) return;
      const action = matchHotkey({ key: keyboardEvent.key, ctrlKey: keyboardEvent.ctrlKey, metaKey: keyboardEvent.metaKey, shiftKey: keyboardEvent.shiftKey, altKey: keyboardEvent.altKey, repeat: keyboardEvent.repeat });
      if (!action) return;
      keyboardEvent.preventDefault();
      runHotkeyRef.current(action);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const boothScreen = session.screen === 'ready' ? 'start'
    : session.screen === 'template' ? 'template'
      : session.screen === 'capturing' ? 'capture'
        : session.screen === 'processing' ? 'processing'
          : session.screen === 'browse' ? 'browse' : 'share';
  const boothTemplates = useMemo(() => layoutChoices.flatMap((summary) => {
    const document = layoutDocuments[summary.id];
    return document ? [templateToBooth(document, event?.name ?? null)] : [];
  }), [layoutChoices, layoutDocuments, event?.name]);

  const effectiveTab: OperatorTab = session.screen === 'ready' ? activeTab : 'studio';

  return (
    <main className={`booth-app${adminLocked ? ' kiosk' : ''}`} style={{ '--event-primary': event?.primaryColor ?? DEFAULT_PRIMARY_COLOR, '--event-accent': event?.accentColor ?? DEFAULT_ACCENT_COLOR } as React.CSSProperties}>
      {!adminLocked && <header className="topbar">
        <div className="brand">
          <span className="brand-mark">B</span>
          <span className="brand-name">Boothwright</span>
          {event?.name && <span className="brand-event">{event.name}</span>}
        </div>
        <nav className="nav-tabs" role="tablist" aria-label="Workspace sections">
          {OPERATOR_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={effectiveTab === tab.id}
              className={`nav-tab${effectiveTab === tab.id ? ' active' : ''}`}
              disabled={session.screen !== 'ready'}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
              {tab.id === 'sharing' && !pinConfigured && <span className="nav-dot" aria-hidden="true" />}
            </button>
          ))}
        </nav>
        <div className="connection">
          <span className="status-pill"><span className={`connection-dot ${cameraReady ? 'online' : ''}`} /><span>{status}</span></span>
          {pinConfigured && <button type="button" className="start-button topbar-launch" disabled={session.screen !== 'ready'} onClick={lockGuestMode}>Launch Booth</button>}
        </div>
      </header>}
      <section className={`workspace${adminLocked ? ' booth-workspace' : effectiveTab === 'studio' ? ' studio-workspace' : ''}`}>
        {adminLocked ? <BoothFlow
          screen={boothScreen}
          eventName={event?.name ?? 'Boothwright'}
          templates={boothTemplates}
          selectedTemplateId={selectedLayoutId}
          onSelectTemplate={setSelectedLayoutId}
          videoRef={videoRef}
          cameraReady={cameraReady}
          countdown={session.countdown}
          flash={session.boothFlash}
          lastShotUrl={session.photoPreviewUrl || null}
          currentSlot={session.currentSlot}
          slotCount={slotCount}
          capturedSlots={session.capturedSlots.size}
          finishedUrl={session.finalOutputUrl || null}
          shareQrUrl={session.shareQrDataUrl || null}
          shareStatus={session.shareStatus}
          printStatus={printStatus}
          shareSecondsLeft={session.shareSecondsLeft}
          busy={session.busy || isBusy}
          sessionId={session.sessionId}
          gallery={gallery}
          galleryBusy={galleryBusy}
          recentThumbs={gallery.slice(0, 3).map((item) => item.url)}
          remoteQrUrl={remoteQrUrl || null}
          menuOpen={boothMenuOpen}
          onToggleMenu={() => setBoothMenuOpen((open) => !open)}
          message={errorMessage}
          sendLinkEnabled={event?.sendLinkEnabled ?? true}
          consentNotice={effectiveConsentText}
          captureMode={captureMode}
          onSelectCaptureMode={setCaptureMode}
          mirrorPreview={mirrorPreview}
          liveFilterCss={liveFilterCss}
          framingAspect={framingAspect}
          maxPrintCopies={maxPrintCopies}
          animationUrl={session.animationUrl || null}
          filterPicker={event?.filterChoiceEnabled ? <FilterPicker selected={selectedFilterId} onSelect={setSelectedFilterId} disabled={isBusy || unfinishedSessions.length > 0} /> : undefined}
          shareFilterPicker={event?.filterChoiceEnabled && session.screen === 'finished' ? <FilterPicker selected={session.sessionFilterId} onSelect={handleFinishedFilterChange} disabled={session.busy} /> : undefined}
          onStart={() => session.handleStartSession()}
          onNext={() => setConsentOpen(true)}
          onBackTemplate={() => session.setScreen('ready')}
          onSharePromptChange={setSharePromptOpen}
          onDone={() => session.returnToReady()}
          onPrint={(targetSession, copies) => void sendPrintJob(targetSession, copies)}
          onSendLink={sendLinkFor}
          onOpenBrowse={() => { setBoothMenuOpen(false); session.setScreen('browse'); }}
          onCloseBrowse={() => { setBoothMenuOpen(false); session.setScreen('ready'); }}
          onOpenSettings={() => { setBoothMenuOpen(false); setShowUnlock(true); }}
          onExit={() => { setBoothMenuOpen(false); setExitPrompt(true); setExitPin(''); setPinError(''); }}
          onOpenConsent={() => setConsentOpen(true)}
        /> : (<>
          {/* Keep the Studio pane mounted so the live <video> element never detaches across tab switches. */}
          <div className="tab-pane studio-desk" role="tabpanel" hidden={effectiveTab !== 'studio'}>
            <div className="studio-stage">
              <div className="preview-card">
                <video
                  ref={videoRef}
                  className={`camera-video${mirrorPreview ? '' : ' unmirrored'}`}
                  style={liveFilterCss !== 'none' ? { filter: liveFilterCss } : undefined}
                  autoPlay
                  playsInline
                  muted
                  aria-label="Mirrored live camera preview"
                />
                {framingAspect && session.screen !== 'finished' && cameraReady && (
                  <div className="preview-framing-guide" style={{ aspectRatio: String(framingAspect) }} aria-hidden="true" />
                )}
                {!cameraReady && <div className="preview-empty"><div className="camera-glyph">{ICON_CAMERA}</div><strong>{cameras.length ? 'Connecting to camera…' : 'No camera connected'}</strong><span>Plug in a DSLR or webcam, or choose a camera on the right.</span></div>}
                {testShot && session.screen === 'ready' && (
                  <div className="test-shot-overlay" role="status">
                    <img src={testShot.url} alt="Quick camera test shot" />
                    <div className="test-shot-bar">
                      <span className="mono-readout">Test shot · {testShot.width} × {testShot.height}</span>
                      <button type="button" className="secondary-button" onClick={clearTestShot}>Close</button>
                    </div>
                  </div>
                )}
                {session.screen === 'finished' && session.finalOutputUrl && <div className="final-output"><img src={session.finalOutputUrl} alt="Finished 4 by 6 photo layout" /></div>}
                {session.photoPreviewUrl && <div className="captured-photo"><img src={session.photoPreviewUrl} alt={`Saved photo ${session.currentSlot}`} /><span>PHOTO {session.currentSlot} SAVED</span></div>}
                {session.countdown !== null && <div className="countdown-overlay" aria-live="assertive"><small className="countdown-cue">{session.countdown === 1 ? 'SMILE!' : 'GET READY'}</small><span>{session.countdown}</span></div>}
                <div className="preview-meta">
                  <span className="live-pill"><i className={cameraReady ? 'online' : ''} aria-hidden="true" />{session.screen === 'capturing' ? `Photo ${session.currentSlot} of ${slotCount}` : session.screen === 'review' ? 'Review' : session.screen === 'finished' ? 'Layout ready' : isSimulatedDeviceId(selectedCameraId) ? 'Test camera' : 'Live'}</span>
                  <span className="mono-readout">{actualResolution || (cameraReady ? 'Camera ready' : 'No signal')}</span>
                  <span className="mirror-label">{mirrorPreview ? 'MIRRORED' : 'UNMIRRORED'}</span>
                </div>
              </div>
              <div className="studio-toolbar" aria-label="Booth mode and studio tools">
                <div className="mode-pills" role="radiogroup" aria-label="Capture mode">
                  {CAPTURE_MODES.map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      role="radio"
                      aria-checked={captureMode === mode.id}
                      className={`mode-pill${captureMode === mode.id ? ' active' : ''}`}
                      disabled={isBusy || session.screen !== 'ready'}
                      onClick={() => setCaptureMode(mode.id)}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
                <div className="studio-toggles">
                  <button type="button" className={`tool-pill${soundEnabled ? ' active' : ''}`} aria-pressed={soundEnabled} onClick={() => togglePreference('soundEnabled', !soundEnabled, setSoundEnabled)}>Sound {soundEnabled ? 'on' : 'off'}</button>
                  <button type="button" className={`tool-pill${mirrorPreview ? ' active' : ''}`} aria-pressed={mirrorPreview} onClick={() => togglePreference('mirrorPreview', !mirrorPreview, setMirrorPreview)}>Mirror {mirrorPreview ? 'on' : 'off'}</button>
                  <button type="button" className={`tool-pill${framingGuide ? ' active' : ''}`} aria-pressed={framingGuide} onClick={() => togglePreference('framingGuide', !framingGuide, setFramingGuide)}>Guide {framingGuide ? 'on' : 'off'}</button>
                  <button type="button" className="tool-pill" disabled={!cameraReady || testShotBusy || isBusy || session.screen !== 'ready'} onClick={() => void handleQuickTestShot()}>{testShotBusy ? 'Snapping…' : 'Test shot'}</button>
                  <button type="button" className="tool-pill" onClick={() => { setStudioGalleryOpen(true); void refreshBoothGallery(); }}>Gallery{gallery.length ? ` (${gallery.length})` : ''}</button>
                </div>
              </div>
              {session.screen === 'capturing' && <SlotProgress slotCount={slotCount} currentSlot={session.currentSlot} capturedSlots={session.capturedSlots} />}
              {session.screen === 'review' && session.reviewRecord && <ReviewSection record={session.reviewRecord} images={session.reviewImages} isBusy={isBusy} cameraReady={cameraReady} onRetake={(slot) => void session.handleRetake(slot)} onRevert={(slot) => void session.handleRevert(slot)} />}
              {session.screen === 'finished' && (session.animationUrl || session.animationNote) && <div className="animation-extra" aria-label="Animated extra">
                {session.animationUrl && <img src={session.animationUrl} alt="Animated loop of this session" />}
                {session.animationNote && <p className="gallery-hint">{session.animationNote}</p>}
              </div>}
              {session.screen === 'finished' && <p className="share-status" role="status">{session.shareUrl ? <>Scan to download: <a href={session.shareUrl} target="_blank" rel="noreferrer">{session.shareUrl}</a> · {session.shareStatus}</> : session.shareStatus}</p>}
              {session.screen === 'finished' && session.shareUrl && <SendLinkCard
                qrDataUrl={session.shareQrDataUrl}
                link={session.shareUrl}
                enabled={event?.sendLinkEnabled ?? true}
                busy={session.busy}
                onSend={handleSendLink} />}
            </div>

            <aside className="studio-inspector" aria-label="Session inspector">
              <div className="inspector-header">
                {eventLogoDataUrl && <img className="event-brand-logo" src={eventLogoDataUrl} alt={`${event?.name ?? 'Event'} logo`} />}
                <div>
                  <h1>{session.screen === 'capturing' ? `Photo ${session.currentSlot} of ${slotCount}` : session.screen === 'review' ? 'Review shots' : session.screen === 'finished' ? (event?.thankYouText || DEFAULT_THANK_YOU_TEXT) : (event?.name ?? 'Default Event')}</h1>
                  <p className="subheading">{event?.eventDate ? `${event.eventDate} · ` : ''}{slotCount} {slotCount === 1 ? 'shot' : 'shots'} · {captureMode.toUpperCase()}</p>
                </div>
              </div>

              {!pinConfigured && session.screen === 'ready' && (
                <div className="setup-banner" role="status">
                  <span>Set an admin PIN to enable guest sessions.</span>
                  <button type="button" className="secondary-button" onClick={() => setActiveTab('sharing')}>Set up PIN</button>
                </div>
              )}

              {session.screen === 'ready' && unfinishedSessions.length > 0 && <RecoveryCard session={unfinishedSessions[0]!} busy={session.busy} cameraReady={cameraReady} onResume={() => void session.handleResumeSession(unfinishedSessions[0]!)} onDiscard={() => void session.handleDiscardSession(unfinishedSessions[0]!)} />}

              <div className="inspector-section">
                <div className="inspector-primary-action">
                  {session.screen === 'review' ? <button className="start-button full-width" type="button" onClick={() => void session.handleContinue()} disabled={isBusy}>Continue to print</button>
                    : session.screen === 'finished' ? <div className="finished-actions"><button className="start-button" type="button" onClick={() => session.returnToReady()} disabled={session.busy}>New session</button><button className="secondary-button" type="button" onClick={() => void handleReprint()} disabled={session.busy || !selectedPrinterName}>Reprint</button><ConfirmAction className="secondary-button" label="Delete" question="Delete this session and its photos?" confirmLabel="Yes, delete session" onConfirm={() => void session.handleDeleteSession()} disabled={session.busy} /></div>
                      : <button className="start-button full-width" type="button" onClick={() => session.handleStartSession()} disabled={!cameraReady || !event || !pinConfigured || isBusy || unfinishedSessions.length > 0}>Start session</button>}
                </div>
                {session.screen === 'finished' && <p className={`print-status ${printStatus.startsWith('Failed') ? 'failed' : printStatus.startsWith('Done') ? 'done' : ''}`} role="status">{printStatus}</p>}
                {session.screen === 'finished' && event && <p className="print-limit-note">Prints this session: {usedSessionPrints} of {event.printLimitPerSession}{printSummary?.paperWarning ? ` · ${printSummary.paperWarning}` : ''}</p>}

                <div className="controls-grid">
                  <label className="control-field span-2"><span>Camera</span><select value={selectedCameraId} onChange={(e) => void handleCameraChange(e.target.value)} disabled={isBusy || session.screen === 'review' || session.screen === 'finished' || !cameras.length}><option value="" disabled>Select a camera</option>{cameras.map((item, index) => <option key={item.deviceId || index} value={item.deviceId}>{item.label || `Camera ${index + 1}`}</option>)}</select></label>
                  <label className="control-field countdown-setting"><span>First shot</span><select aria-label="First shot countdown" value={countdownSeconds} onChange={(e) => void handleCountdownChange(Number(e.target.value))} disabled={isBusy || session.screen === 'review' || session.screen === 'finished'}>{Array.from({ length: 8 }, (_, index) => index + 3).map((seconds) => <option key={seconds} value={seconds}>{seconds} s</option>)}</select></label>
                  <label className="control-field countdown-setting"><span>Next shots</span><select aria-label="Next shot countdown" value={nextShotCountdown} onChange={(e) => void handleNextShotCountdownChange(Number(e.target.value))} disabled={isBusy || session.screen === 'review' || session.screen === 'finished'}>{Array.from({ length: 10 }, (_, index) => index + 1).map((seconds) => <option key={seconds} value={seconds}>{seconds} s</option>)}</select></label>
                  {session.screen === 'ready' && <label className="control-field span-2"><span>Retakes per session</span><div className="retake-limit-control"><input aria-label="Retakes per session" type="number" min="0" step="1" value={retakeLimitDraft} placeholder="0+" onChange={(e) => setRetakeLimitDraft(e.target.value)} onBlur={saveRetakeLimitDraft} disabled={session.busy || !window.photobooth || event?.retakeLimit === -1} /><button type="button" className="unlimited-button" onClick={() => void handleRetakeLimitChange(event?.retakeLimit === -1 ? 3 : -1)} disabled={session.busy || !window.photobooth}>{event?.retakeLimit === -1 ? 'Set limit' : 'Unlimited'}</button></div></label>}
                  {(session.screen === 'ready' || session.screen === 'finished') && <label className="control-field span-2"><span>Printer</span><select aria-label="Printer" value={selectedPrinterName} onChange={(e) => handlePrinterChange(e.target.value)} disabled={session.busy || !window.photobooth}><option value="">Select a printer</option>{printers.map((printer) => <option key={printer.name} value={printer.name}>{printer.displayName || printer.name}{printer.isDefault ? ' · Default' : ''}</option>)}</select></label>}
                </div>
              </div>

              {session.screen === 'ready' && <div className="inspector-section"><FilterPicker selected={selectedFilterId} onSelect={setSelectedFilterId} disabled={isBusy || unfinishedSessions.length > 0} /></div>}
              {session.screen === 'finished' && <div className="inspector-section"><FilterPicker selected={session.sessionFilterId} onSelect={handleFinishedFilterChange} disabled={session.busy} /></div>}
              {session.screen === 'ready' && <div className="inspector-section"><LayoutPicker choices={layoutChoices.map((summary) => ({ summary, document: layoutDocuments[summary.id] ?? null }))} selectedId={selectedLayoutId} onSelect={setSelectedLayoutId} disabled={isBusy || unfinishedSessions.length > 0} /></div>}
            </aside>
          </div>

          {effectiveTab === 'event' && (
            <div className="tab-pane" role="tabpanel">
              <EventSetupCard
                event={event}
                events={events}
                eventDraft={eventDraft}
                eventLogoDataUrl={eventLogoDataUrl}
                eventMessage={eventMessage}
                templates={templates}
                attractMedia={attractMedia}
                galleryPasswordDraft={galleryPasswordDraft}
                galleryLink={galleryLink}
                busy={session.busy}
                hasUnfinishedSessions={unfinishedSessions.length > 0}
                hasDesktopBridge={Boolean(window.photobooth)}
                onDraftChange={setEventDraft}
                onSelectEvent={(id) => void handleSelectEvent(id)}
                onNewEvent={handleNewEvent}
                onDuplicateEvent={() => void handleDuplicateEvent()}
                onDeleteEvent={() => void handleDeleteEvent()}
                onOpenLayoutEditor={() => setEditorOpen(true)}
                onGalleryPasswordChange={setGalleryPasswordDraft}
                onShowGalleryLink={() => void handleShowGalleryLink()}
                onRemoveGalleryPassword={() => void handleRemoveGalleryPassword()}
                onPreviewAttract={() => setAttractVisible(true)}
                onAddAttractMedia={() => void handleAddAttractMedia()}
                onRemoveAttractMedia={(mediaId) => void handleRemoveAttractMedia(mediaId)}
                onChooseEventLogo={() => void handleChooseEventLogo()}
                onExportEvent={() => void handleExportEvent()}
                onSaveEvent={() => void handleSaveEvent()} />
            </div>
          )}

          {effectiveTab === 'hardware' && (
            <div className="tab-pane" role="tabpanel">
              <div className="tab-header">
                <h1>Hardware</h1>
                <p className="subheading">Camera host, preview quality, printers, and storage alerts.</p>
              </div>
              <section className="panel" aria-label="Camera">
                <h2>Camera</h2>
                <div className="settings-bar">
                  <label className="control-field"><span>Preview quality</span><select value={resolution} onChange={(e) => void handleResolutionChange(e.target.value as CameraResolution)} disabled={isBusy}>{resolutionOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
                </div>
                <CameraSourceCard
                  status={tetherStatus}
                  selectedCameraId={selectedCameraId}
                  busy={session.busy}
                  onRefresh={() => { void refreshTetherStatus(); void refreshCameras(); }}
                  onUseWebcam={useWebcamFallback} />
                <CameraSettingsCard
                  camera={edsdkCamera}
                  deviceId={selectedCameraId}
                  simulatedEnabled={simulatedCameraEnabled}
                  busy={session.busy || isBusy}
                  onToggleSimulated={handleSimulatedCameraToggle}
                  onNotice={setErrorMessage} />
              </section>
              <section className="panel" aria-label="Printing and storage">
                <h2>Printing &amp; storage</h2>
                <div className="settings-bar">
                  <label className="control-field"><span>Low-disk warning (GB)</span><input aria-label="Low-disk warning threshold in gigabytes" type="number" min="0" max="1000" step="0.1" value={diskWarningGB} onChange={(e) => setDiskWarningGB(e.target.value)} onBlur={saveDiskWarning} disabled={session.busy || !window.photobooth} /></label>
                </div>
                {printSummary && <PrintQueueCard summary={printSummary} jobs={printJobs} busy={session.busy} onSetPaused={(paused) => void handleSetPrintPaused(paused)} onCancel={(jobId) => void handleCancelPrintJob(jobId)} />}
                <PrinterProfileCard
                  profiles={printerProfiles}
                  printers={printers.map((printer) => ({ name: printer.name, displayName: printer.displayName }))}
                  busy={session.busy}
                  onSave={handleSavePrinterProfile}
                  onDelete={handleDeletePrinterProfile}
                  onChecked={handleCheckPrinterProfile}
                  onTestPrint={handleTestPrintProfile} />
              </section>
            </div>
          )}

          {effectiveTab === 'sharing' && (
            <div className="tab-pane" role="tabpanel">
              <div className="tab-header">
                <h1>Sharing &amp; access</h1>
                <p className="subheading">Guest download links, secondary screens, sync queue, and operator PIN.</p>
              </div>
              {!pinConfigured && <AdminSecurityCard
                pinConfigured={pinConfigured}
                pinDraft={pinDraft}
                pinConfirm={pinConfirm}
                currentPinDraft={currentPinDraft}
                pinError={pinError}
                consentText={consentText}
                onPinDraftChange={setPinDraft}
                onPinConfirmChange={setPinConfirm}
                onCurrentPinChange={setCurrentPinDraft}
                onSavePin={() => void savePin()}
                onConsentChange={setConsentText}
                onConsentBlur={() => void savePreference('consentText', consentText).then(() => setPinError('')).catch(async (error: unknown) => {
                  setPinError(toErrorMessage(error, 'Could not save consent text.'));
                  setConsentText((await readPreference('consentText').catch(() => null)) || DEFAULT_CONSENT_TEXT);
                })}
                onLockGuestMode={lockGuestMode}
                onOpenHelp={() => setHelpOpen(true)}
                onRequestExit={() => { setExitPrompt(true); setExitPin(''); setPinError(''); }} />}
              <section className="panel" aria-label="Guests and sharing">
                <h2>Guest sharing &amp; sync</h2>
                <div className="settings-bar">
                  <label className="control-field"><span>Local Wi-Fi QR sharing</span><button type="button" className={`tool-pill${localWifiShare ? ' active' : ''}`} aria-pressed={localWifiShare} onClick={() => togglePreference('localWifiShare', !localWifiShare, setLocalWifiShare)}>{localWifiShare ? 'Enabled · Works offline on event Wi-Fi' : 'Disabled · HTTPS URL only'}</button></label>
                  <label className="control-field"><span>Public download URL (HTTPS · optional)</span><input aria-label="Public HTTPS download URL" type="url" placeholder="https://photos.example.com" value={downloadBaseUrl} onChange={(e) => setDownloadBaseUrl(e.target.value)} onBlur={() => {
                    const normalized = downloadBaseUrl.trim().replace(/\/$/, '');
                    void savePreference('downloadBaseUrl', normalized)
                      .then(() => { setDownloadBaseUrl(normalized); setErrorMessage(''); })
                      .catch(async () => {
                        setErrorMessage('Enter a valid HTTPS site URL.');
                        setDownloadBaseUrl((await readPreference('downloadBaseUrl').catch(() => null)) ?? '');
                      });
                  }} disabled={session.busy || !window.photobooth} /></label>
                </div>
                <RemoteGuestCard info={remoteInfo} qrUrl={remoteQrUrl} busy={session.busy} error={remoteError}
                  onToggle={(enabled) => void handleRemoteToggle(enabled)} onRotate={() => void handleRemoteRotateLink()} />
                <UsbScreenCard
                  status={usbLink}
                  remoteEnabled={Boolean(remoteInfo?.enabled)}
                  busy={session.busy}
                  onRefresh={() => void refreshUsbLink()}
                  onConnect={async () => {
                    if (!window.photobooth) throw new Error('The cable link needs the desktop app.');
                    const next = await window.photobooth.connectUsbLink();
                    setUsbLink(next);
                    if (!next?.portForwarded) throw new Error(next?.reason ?? 'Could not open the screen over USB.');
                  }}
                  onDisconnect={async () => { if (window.photobooth) setUsbLink(await window.photobooth.disconnectUsbLink()); }} />
                <AnalyticsCard downloadBaseUrl={downloadBaseUrl} />
                {uploadQueue && <UploadQueueCard summary={uploadQueue} />}
                {retention && <RetentionNote status={retention} />}
              </section>
              {pinConfigured && <section className="panel" aria-label="Operator access">
                <h2>Operator access</h2>
                <AdminSecurityCard
                  pinConfigured={pinConfigured}
                  pinDraft={pinDraft}
                  pinConfirm={pinConfirm}
                  currentPinDraft={currentPinDraft}
                  pinError={pinError}
                  consentText={consentText}
                  onPinDraftChange={setPinDraft}
                  onPinConfirmChange={setPinConfirm}
                  onCurrentPinChange={setCurrentPinDraft}
                  onSavePin={() => void savePin()}
                  onConsentChange={setConsentText}
                  onConsentBlur={() => void savePreference('consentText', consentText).then(() => setPinError('')).catch(async (error: unknown) => {
                    setPinError(toErrorMessage(error, 'Could not save consent text.'));
                    setConsentText((await readPreference('consentText').catch(() => null)) || DEFAULT_CONSENT_TEXT);
                  })}
                  onLockGuestMode={lockGuestMode}
                  onOpenHelp={() => setHelpOpen(true)}
                  onRequestExit={() => { setExitPrompt(true); setExitPin(''); setPinError(''); }} />
              </section>}
            </div>
          )}

          {editorOpen && window.photobooth && <TemplateEditor
            bridge={window.photobooth}
            logoDataUrl={eventLogoDataUrl}
            onClose={() => setEditorOpen(false)}
            onTemplatesChanged={(listing) => {
              setTemplates(listing);
              setLayoutDocuments({});
              setSelectedLayoutId((current) => listing.some((item) => item.id === current) ? current : listing[0]?.id ?? current);
            }} />}
          <StudioGalleryDrawer
            open={studioGalleryOpen}
            eventName={event?.name ?? 'Default Event'}
            items={gallery}
            busy={galleryBusy || session.busy}
            maxCopies={event?.printLimitPerSession ?? 1}
            canPrint={Boolean(window.photobooth && selectedPrinterName)}
            onClose={() => setStudioGalleryOpen(false)}
            onRefresh={() => void refreshBoothGallery()}
            onPrint={(targetSession, copies) => void sendPrintJob(targetSession, copies)}
            onDelete={window.photobooth ? (targetSession) => void handleDeleteGallerySession(targetSession) : undefined}
          />
        </>)}
        {consentOpen && <ConsentDialog text={event?.consentText.trim() ? event.consentText : consentText} onDecline={() => setConsentOpen(false)} onAccept={() => void session.confirmConsentAndStart()} />}
        {helpOpen && <HotkeyHelp onClose={() => setHelpOpen(false)} />}
        {exitPrompt && <ExitDialog pin={exitPin} error={pinError} onPinChange={setExitPin} onCancel={() => { setExitPrompt(false); setExitPin(''); setPinError(''); }} onSubmit={() => void submitExit()} />}
        {!adminLocked && queueWarning && <p className="camera-error" role="alert"><span>{queueWarning}</span><button type="button" onClick={() => setQueueWarning('')}>Dismiss</button></p>}
        {!adminLocked && errorMessage && <p className="camera-error" role="alert"><span>{errorMessage}</span><span className="camera-error-actions"><button type="button" onClick={() => void refreshCameras()}>Retry</button><button type="button" onClick={() => setErrorMessage('')}>Dismiss</button></span></p>}
      </section>
      {adminLocked && <div className="kiosk-lock">
        {showUnlock ? <div className="kiosk-lock-form">
          <label>Admin PIN<input aria-label="Admin PIN to unlock settings" type="password" inputMode="numeric" maxLength={12} autoComplete="current-password" value={currentPinDraft} onChange={(e) => setCurrentPinDraft(e.target.value.replace(/\D/g, ''))} onKeyDown={(e) => { if (e.key === 'Enter') void unlockAdmin(); }} /></label>
          {pinError && <p className="pin-error" role="alert">{pinError}</p>}
          <div className="kiosk-lock-actions">
            <button type="button" className="secondary-button" onClick={() => { setShowUnlock(false); setCurrentPinDraft(''); setPinError(''); }}>Cancel</button>
            <button type="button" onClick={() => void unlockAdmin()}>Unlock</button>
          </div>
        </div> : <button type="button" className="kiosk-lock-button" aria-label="Operator unlock" onClick={() => { setShowUnlock(true); setPinError(''); }}>{ICON_LOCK}<span>Operator</span></button>}
      </div>}
      {attractVisible && event && <AttractScreen
        event={event}
        logoDataUrl={eventLogoDataUrl}
        slides={attractSlides}
        layouts={layoutChoices.flatMap((choice) => {
          const document = layoutDocuments[choice.id];
          return document ? [{ id: choice.id, label: choice.name, document }] : [];
        })}
        onStart={() => setAttractVisible(false)}
      />}
    </main>
  );
}
