export {};

import type { ActiveEvent, EventSettings } from '../shared/types/event';
import type { SessionRecord, UnfinishedSession } from '../shared/types/session';
import type { LinkChannel, SendLinkOutcome, UploadQueueSummary } from '../features/sharing';
import type { DeletionResult, RetentionStatus } from '../features/retention';
import type { PagePresetId, TemplateDocument, TemplateSummary } from '../features/layouts';
import type { PrintJob, PrinterProfile, PrinterProfileDraft, PrintQueueSummary } from '../features/printing';
import type {
  CameraCapabilities, CameraHostStatus, CameraInfo, CameraSettingRole,
  CameraSettings, CameraSettingsPair, TetherStatus,
} from '../features/capture';
import type { UsbLinkStatus } from '../features/remote-guest';
import type { AttractMedia } from '../shared/types/attract';
import type { PhotoFilterId } from '../shared/types/photo-filter';
import type { AdminPinAttempt, AdminPinLockout } from '../shared/types/admin-pin';
import type { RemoteCommand, RemoteServerInfo, RemoteView } from '../shared/types/remote-guest';
import type { BoothSettingKey } from '../shared/constants/settings-keys';

interface PhotoRecord { photoId: string; width: number; height: number }

declare global {
  interface Window {
    photobooth?: {
      getSetting(key: BoothSettingKey): Promise<string | null>;
      setSetting(key: BoothSettingKey, value: string): Promise<void>;
      hasAdminPin(): Promise<boolean>;
      verifyAdminPin(pin: string): Promise<AdminPinAttempt>;
      getAdminPinLockout(): Promise<AdminPinLockout>;
      setAdminPin(pin: string, currentPin: string): Promise<AdminPinLockout>;
      exitKioskWithPin(pin: string): Promise<AdminPinAttempt>;
      getRemoteInfo(): Promise<RemoteServerInfo>;
      setRemoteEnabled(enabled: boolean): Promise<RemoteServerInfo>;
      rotateRemoteLink(): Promise<RemoteServerInfo>;
      publishRemoteView(view: RemoteView): Promise<void>;
      sendRemoteFrame(jpeg: Uint8Array): Promise<void>;
      setRemoteSlotPhoto(slotNumber: number, jpeg: Uint8Array): Promise<void>;
      setRemoteFinishedPhoto(jpeg: Uint8Array): Promise<void>;
      clearRemoteMedia(): Promise<void>;
      getUsbLinkStatus(): Promise<UsbLinkStatus | null>;
      connectUsbLink(): Promise<UsbLinkStatus | null>;
      disconnectUsbLink(): Promise<UsbLinkStatus | null>;
      onRemoteCommand(listener: (command: RemoteCommand) => void): () => void;
      onRemoteStatus(listener: (info: RemoteServerInfo) => void): () => void;
      dslrStatus(): Promise<TetherStatus>;
      startDslrLiveView(): Promise<TetherStatus>;
      stopDslrLiveView(): Promise<void>;
      captureDslrPhoto(): Promise<Uint8Array>;
      onDslrFrame(listener: (jpeg: Uint8Array) => void): () => void;
      onDslrError(listener: (message: string) => void): () => void;
      cameraHostStatus(): Promise<CameraHostStatus>;
      cameraList(): Promise<CameraInfo[]>;
      cameraCapabilities(deviceId: string): Promise<CameraCapabilities>;
      cameraSettings(deviceId: string): Promise<CameraSettingsPair>;
      setCameraSettings(deviceId: string, role: CameraSettingRole, settings: CameraSettings): Promise<void>;
      startCameraLiveView(deviceId: string): Promise<void>;
      stopCameraLiveView(): Promise<void>;
      focusCamera(deviceId: string): Promise<void>;
      cameraShutter(deviceId: string): Promise<void>;
      downloadCameraPhoto(deviceId: string): Promise<Uint8Array>;
      onCameraFrame(listener: (jpeg: Uint8Array) => void): () => void;
      onCameraError(listener: (message: string) => void): () => void;
      onCameraHostStatus(listener: (status: CameraHostStatus) => void): () => void;
      onExitRequested(callback: () => void): () => void;
      getActiveEvent(): Promise<ActiveEvent>;
      listBoothGallery(eventId: string, limit?: number): Promise<Array<{ id: string; sessionId: string; createdAt: string; url: string }>>;
      saveBoothThumbnail(outputPath: string, bytes: Uint8Array): Promise<void>;
      listEvents(): Promise<EventSettings[]>;
      saveEvent(input: unknown): Promise<EventSettings>;
      duplicateEvent(eventId: string): Promise<EventSettings>;
      selectActiveEvent(eventId: string): Promise<ActiveEvent>;
      chooseEventLogo(eventId: string): Promise<string | null>;
      getEventLogoDataUrl(eventId: string): Promise<string | null>;
      createShareLink(sessionId: string): Promise<{ url: string; expiresAt: string; local?: boolean }>;
      sendSessionLink(sessionId: string, channel: LinkChannel, target: string): Promise<SendLinkOutcome>;
      listAttractMedia(eventId: string): Promise<AttractMedia[]>;
      addAttractMedia(eventId: string): Promise<AttractMedia[]>;
      removeAttractMedia(eventId: string, mediaId: string): Promise<AttractMedia[]>;
      readAttractMedia(eventId: string, mediaId: string): Promise<{ kind: 'image' | 'video'; mimeType: string; bytes: Uint8Array }>;
      createGalleryLink(eventId: string): Promise<{ url: string; token: string; passwordProtected: boolean }>;
      setGalleryPassword(eventId: string, password: string | null): Promise<boolean>;
      getUploadQueue(): Promise<UploadQueueSummary>;
      getRetentionStatus(): Promise<RetentionStatus>;
      deleteSession(sessionId: string): Promise<DeletionResult>;
      deleteEvent(eventId: string): Promise<DeletionResult>;
      enqueueSessionUploads(sessionId: string): Promise<number>;
      skipPendingUploads(sessionId?: string): Promise<number>;
      listPrinters(): Promise<Array<{ name: string; displayName: string; isDefault?: boolean; status?: number }>>;
      enqueuePrintJob(sessionId: string, printerName: string): Promise<PrintJob>;
      reprintJob(jobId: string): Promise<PrintJob>;
      listPrintJobs(eventId?: string): Promise<PrintJob[]>;
      getPrintQueueSummary(eventId?: string): Promise<PrintQueueSummary>;
      setPrintQueuePaused(paused: boolean): Promise<boolean>;
      cancelPrintJob(jobId: string): Promise<PrintJob>;
      listPrinterProfiles(): Promise<PrinterProfile[]>;
      savePrinterProfile(draft: PrinterProfileDraft): Promise<PrinterProfile>;
      deletePrinterProfile(profileId: string): Promise<boolean>;
      markPrinterProfileChecked(profileId: string, checked: boolean): Promise<PrinterProfile>;
      printProfileTestSheet(profileId: string, printerName?: string): Promise<{ printed: boolean; description: string }>;
      exportEvent(eventId: string): Promise<string | null>;
      checkDiskSpace(thresholdGB: number): Promise<boolean>;
      setActiveEventRetakeLimit(limit: number): Promise<ActiveEvent>;
      createSession(layoutId: string, filterId?: PhotoFilterId): Promise<{ sessionId: string; event: ActiveEvent; shots: number; layoutId: string; filterId: PhotoFilterId }>;
      listTemplates(): Promise<TemplateSummary[]>;
      getTemplate(templateId: string): Promise<TemplateDocument>;
      saveTemplate(document: TemplateDocument): Promise<TemplateSummary[]>;
      createTemplate(request: { pageId: PagePresetId; shots: number; name: string }): Promise<TemplateDocument>;
      duplicateTemplate(templateId: string): Promise<TemplateDocument>;
      deleteTemplate(templateId: string): Promise<TemplateSummary[]>;
      renameTemplate(templateId: string, name: string): Promise<TemplateSummary[]>;
      pickLayoutAsset(): Promise<{ assetName: string; bytes: number } | null>;
      readLayoutAsset(assetName: string): Promise<Uint8Array>;
      listUnfinishedSessions(): Promise<UnfinishedSession[]>;
      loadSession(sessionId: string): Promise<SessionRecord>;
      saveOriginalPhoto(sessionId: string, slotNumber: number, bytes: Uint8Array, width: number, height: number): Promise<PhotoRecord>;
      saveRetakeOriginalPhoto(sessionId: string, slotNumber: number, bytes: Uint8Array, width: number, height: number): Promise<PhotoRecord>;
      saveDownloadCopy(photoId: string, bytes: Uint8Array): Promise<void>;
      commitRetake(sessionId: string, slotNumber: number, photoId: string): Promise<void>;
      revertRetake(sessionId: string, slotNumber: number): Promise<void>;
      readOriginalPhoto(photoId: string): Promise<Uint8Array>;
      savePrintSheet(sessionId: string, bytes: Uint8Array, width: number, height: number): Promise<string>;
      saveSessionAnimation(sessionId: string, bytes: Uint8Array, kind: 'gif' | 'boomerang'): Promise<string>;
      saveSessionOutput(sessionId: string, bytes: Uint8Array, width: number, height: number): Promise<string>;
      abandonSession(sessionId: string): Promise<void>;
      discardSession(sessionId: string): Promise<void>;
    };
  }
}
