import { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { isRemoteCommandAllowed, remoteViewSignature } from '../../features/remote-guest';
import { toErrorMessage } from '../../shared/errors';
import type { RemoteCommand, RemoteServerInfo, RemoteView } from '../../shared/types/remote-guest';

type UseRemoteGuestSyncOptions = {
  view: RemoteView;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  onCommand: (command: RemoteCommand) => void;
  onEnabledRefreshUsb: () => Promise<void>;
};

/**
 * Manages the tablet guest screen (F22): status, QR code, view publishing, command subscription,
 * and preview frame streaming while at least one tablet is connected.
 */
export function useRemoteGuestSync({ view, videoRef, onCommand, onEnabledRefreshUsb }: UseRemoteGuestSyncOptions) {
  const [remoteInfo, setRemoteInfo] = useState<RemoteServerInfo | null>(null);
  const [remoteError, setRemoteError] = useState('');
  const [remoteQrUrl, setRemoteQrUrl] = useState('');
  const viewRef = useRef<RemoteView>(view);
  const publishedRef = useRef('');
  const onCommandRef = useRef(onCommand);
  viewRef.current = view;
  onCommandRef.current = onCommand;

  useEffect(() => {
    const bridge = window.photobooth;
    if (!bridge) return;
    void bridge.getRemoteInfo().then(setRemoteInfo).catch(() => setRemoteInfo(null));
    return bridge.onRemoteStatus((info) => setRemoteInfo(info));
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!remoteInfo?.enabled || !remoteInfo.url) { setRemoteQrUrl(''); return undefined; }
    void QRCode.toDataURL(remoteInfo.url, { width: 240, margin: 1, errorCorrectionLevel: 'M' })
      .then((url) => { if (!cancelled) setRemoteQrUrl(url); })
      .catch(() => { if (!cancelled) setRemoteQrUrl(''); });
    return () => { cancelled = true; };
  }, [remoteInfo?.enabled, remoteInfo?.url]);

  const signature = remoteViewSignature(view);
  useEffect(() => {
    const bridge = window.photobooth;
    if (!bridge || signature === publishedRef.current) return;
    publishedRef.current = signature;
    void bridge.publishRemoteView(viewRef.current).catch(() => { /* the booth never depends on this */ });
  }, [signature]);

  // Subscribe once; read latest view and callback through refs so renders never churn IPC listeners.
  useEffect(() => {
    const bridge = window.photobooth;
    if (!bridge) return;
    return bridge.onRemoteCommand((command) => {
      if (!isRemoteCommandAllowed(viewRef.current, command)) return;
      onCommandRef.current(command);
    });
  }, []);

  useEffect(() => {
    const bridge = window.photobooth;
    if (!bridge || (remoteInfo?.clients ?? 0) === 0) return;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) return;
    let sending = false;
    const timer = window.setInterval(() => {
      const video = videoRef.current;
      if (sending || !video || video.readyState < 2 || !video.videoWidth) return;
      const scale = Math.min(1, 640 / video.videoWidth);
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
      sending = true;
      try { context.drawImage(video, 0, 0, canvas.width, canvas.height); } catch { sending = false; return; }
      canvas.toBlob((blob) => {
        if (!blob) { sending = false; return; }
        void blob.arrayBuffer()
          .then((buffer) => bridge.sendRemoteFrame(new Uint8Array(buffer)))
          .catch(() => { /* a dropped frame is not a problem */ })
          .finally(() => { sending = false; });
      }, 'image/jpeg', 0.6);
    }, 160);
    return () => window.clearInterval(timer);
  }, [remoteInfo?.clients, videoRef]);

  const handleRemoteToggle = useCallback(async (enabled: boolean): Promise<void> => {
    const bridge = window.photobooth;
    if (!bridge) return;
    setRemoteError('');
    try {
      setRemoteInfo(await bridge.setRemoteEnabled(enabled));
      if (enabled) await onEnabledRefreshUsb();
    } catch (error) { setRemoteError(toErrorMessage(error, 'Could not change the tablet screen.')); }
  }, [onEnabledRefreshUsb]);

  const handleRemoteRotateLink = useCallback(async (): Promise<void> => {
    const bridge = window.photobooth;
    if (!bridge) return;
    setRemoteError('');
    try {
      setRemoteInfo(await bridge.rotateRemoteLink());
      // The rotated server starts with view = null; clear cached signature and immediately republish.
      publishedRef.current = '';
      void bridge.publishRemoteView(viewRef.current).catch(() => undefined);
    } catch (error) { setRemoteError(toErrorMessage(error, 'Could not make a new link.')); }
  }, []);

  return { remoteInfo, remoteError, remoteQrUrl, handleRemoteToggle, handleRemoteRotateLink };
}
