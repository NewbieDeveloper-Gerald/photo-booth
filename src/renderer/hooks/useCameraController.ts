import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BrowserCameraDevice, EdsdkCameraDevice, SIMULATED_DEVICE_ID, TetherCameraDevice,
  cameraErrorMessage, createCameraSources, createSimulatedCamera, isTetherDeviceId, webcamFallback,
  type CameraInfo, type CameraResolution, type TetherStatus,
} from '../../features/capture';
import { createCameraHostBridge } from '../lib/camera-host-bridge';
import { savePreference } from '../lib/preferences';
import { createTetherBridge } from '../lib/tether-bridge';

type UseCameraControllerOptions = {
  adminLocked: boolean;
  errorMessage: string;
  setStatus: (status: string) => void;
  setErrorMessage: (message: string) => void;
  clearCountdown: () => void;
};

/**
 * Owns camera discovery, live-view MediaStream lifecycle, DSLR/EDSDK/webcam fallback,
 * device-change reconnects, and re-attaching `<video>` when locking/unlocking booth mode.
 */
export function useCameraController({
  adminLocked, errorMessage, setStatus, setErrorMessage, clearCountdown,
}: UseCameraControllerOptions) {
  const [tetherError, setTetherError] = useState('');
  const [tetherStatus, setTetherStatus] = useState<TetherStatus | null>(null);
  const [simulatedCameraEnabled, setSimulatedCameraEnabled] = useState(false);
  const [cameras, setCameras] = useState<CameraInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState('');
  const [resolution, setResolution] = useState<CameraResolution>('best');
  const [actualResolution, setActualResolution] = useState('');
  const [cameraReady, setCameraReady] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const currentStream = useRef<MediaStream | null>(null);
  const startSequence = useRef(0);

  const tetherCamera = useMemo(() => {
    if (!window.photobooth) return null;
    return new TetherCameraDevice(createTetherBridge(), undefined, (message) => setTetherError(message));
  }, []);

  const edsdkCamera = useMemo(() => {
    if (!window.photobooth) return null;
    return new EdsdkCameraDevice(createCameraHostBridge(), undefined, (message) => setTetherError(message));
  }, []);

  const simulatedCamera = useMemo(() => (simulatedCameraEnabled ? createSimulatedCamera() : null), [simulatedCameraEnabled]);

  const camera = useMemo(() => {
    const webcam = typeof navigator !== 'undefined' && navigator.mediaDevices ? new BrowserCameraDevice() : null;
    return createCameraSources({ webcam, tether: tetherCamera, edsdk: edsdkCamera, simulated: simulatedCamera });
  }, [tetherCamera, edsdkCamera, simulatedCamera]);

  const cameraRef = useRef(camera);
  cameraRef.current = camera;

  // Keep `<video>` bound whenever the stream, device, or guest/operator view swaps the video element.
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = currentStream.current;
      if (currentStream.current) void videoRef.current.play().catch(() => undefined);
    }
  }, [cameras, selectedCameraId, resolution, cameraReady, adminLocked]);

  const stopCurrentStream = useCallback(() => {
    startSequence.current += 1;
    cameraRef.current?.stopPreview(currentStream.current);
    currentStream.current = null;
    setCameraReady(false);
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const startCameraRef = useRef<(deviceId: string, quality: CameraResolution) => Promise<void>>(async () => undefined);

  const startCamera = useCallback(async (deviceId: string, quality: CameraResolution, sourceOverride = cameraRef.current): Promise<void> => {
    if (!sourceOverride) { setStatus('Camera access is not available in this environment.'); return; }
    const sequence = ++startSequence.current;
    sourceOverride.stopPreview(currentStream.current);
    currentStream.current = null;
    setCameraReady(false);
    setErrorMessage('');
    setActualResolution('');
    setStatus('Connecting to camera…');
    try {
      const stream = await sourceOverride.startPreview(deviceId, quality);
      if (sequence !== startSequence.current) { sourceOverride.stopPreview(stream); return; }
      currentStream.current = stream;
      if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play().catch(() => undefined); }
      const settings = stream.getVideoTracks()[0]?.getSettings();
      if (settings?.width && settings.height) setActualResolution(`${settings.width} × ${settings.height}`);
      setCameraReady(true);
      setStatus('Camera is ready');
      const devices = await sourceOverride.listCameras();
      if (sequence === startSequence.current) setCameras(devices);
    } catch (error) {
      if (sequence !== startSequence.current) return;
      setCameraReady(false);
      clearCountdown();
      setStatus('Camera unavailable');
      const devices = await sourceOverride.listCameras().catch(() => []);
      setCameras(devices);
      const fallback = isTetherDeviceId(deviceId) ? webcamFallback(devices) : '';
      if (fallback) {
        setErrorMessage(`${cameraErrorMessage(error)} The booth is using the webcam instead.`);
        await startCameraRef.current(fallback, quality);
        return;
      }
      setErrorMessage(cameraErrorMessage(error));
    }
  }, [clearCountdown, setErrorMessage, setStatus]);
  useEffect(() => { startCameraRef.current = startCamera; }, [startCamera]);

  const refreshTetherStatus = useCallback(async (): Promise<void> => {
    if (!window.photobooth) return;
    setTetherStatus(await window.photobooth.dslrStatus().catch(() => null));
  }, []);

  useEffect(() => { void refreshTetherStatus(); }, [refreshTetherStatus]);

  useEffect(() => {
    if (!tetherError) return;
    void (async () => {
      const devices = await camera?.listCameras().catch(() => []) ?? [];
      setCameras(devices);
      const fallback = webcamFallback(devices);
      setErrorMessage(fallback ? `${tetherError} The booth is using the webcam instead.` : tetherError);
      setTetherError('');
      await refreshTetherStatus();
      if (fallback && isTetherDeviceId(selectedCameraId)) {
        setSelectedCameraId(fallback);
        await startCameraRef.current(fallback, resolution);
      }
    })();
  }, [tetherError, camera, refreshTetherStatus, resolution, selectedCameraId, setErrorMessage]);

  /** Bootstraps initial camera list with the persisted test-camera flag already applied. */
  const initializeCamera = useCallback(async (savedCamera: string | null, initialResolution: CameraResolution, enableSimulated: boolean): Promise<void> => {
    if (enableSimulated) setSimulatedCameraEnabled(true);
    setResolution(initialResolution);
    const webcam = typeof navigator !== 'undefined' && navigator.mediaDevices ? new BrowserCameraDevice() : null;
    const bootSources = enableSimulated
      ? createCameraSources({ webcam, tether: tetherCamera, edsdk: edsdkCamera, simulated: createSimulatedCamera() })
      : cameraRef.current;
    if (!bootSources) { setStatus('Camera access is not available.'); return; }
    const devices = await bootSources.listCameras().catch(() => []);
    setCameras(devices);
    const chosen = savedCamera && devices.some((item) => item.deviceId === savedCamera) ? savedCamera : devices[0]?.deviceId ?? '';
    setSelectedCameraId(chosen);
    await startCamera(chosen, initialResolution, bootSources);
  }, [edsdkCamera, setStatus, startCamera, tetherCamera]);

  const handleSimulatedCameraToggle = useCallback((enabled: boolean) => {
    setSimulatedCameraEnabled(enabled);
    void savePreference('simulatedCamera', enabled ? 'on' : 'off').catch(() => setErrorMessage('Could not save the camera setting.'));
    const fallback = enabled ? SIMULATED_DEVICE_ID : webcamFallback(cameras);
    if (fallback) {
      setSelectedCameraId(fallback);
      const webcam = typeof navigator !== 'undefined' && navigator.mediaDevices ? new BrowserCameraDevice() : null;
      const nextSources = createCameraSources({ webcam, tether: tetherCamera, edsdk: edsdkCamera, simulated: enabled ? createSimulatedCamera() : null });
      void startCamera(fallback, resolution, nextSources);
    }
  }, [cameras, edsdkCamera, resolution, setErrorMessage, startCamera, tetherCamera]);

  const refreshCameras = useCallback(async () => {
    if (!camera) return;
    const devices = await camera.listCameras().catch(() => []);
    setCameras(devices);
    if (!selectedCameraId && devices.length) {
      const firstCamera = devices[0]!.deviceId;
      setSelectedCameraId(firstCamera);
      await savePreference('selectedCameraId', firstCamera).catch(() => undefined);
      await startCamera(firstCamera, resolution);
    } else if (selectedCameraId && !devices.some((item) => item.deviceId === selectedCameraId)) {
      stopCurrentStream();
      clearCountdown();
      setStatus('Camera disconnected');
      setErrorMessage('Camera disconnected. Reconnect it to resume the preview.');
    } else if (selectedCameraId && !currentStream.current) {
      await startCamera(selectedCameraId, resolution);
    }
  }, [camera, clearCountdown, resolution, selectedCameraId, setErrorMessage, setStatus, startCamera, stopCurrentStream]);

  useEffect(() => {
    const onDeviceChange = (): void => { void refreshCameras(); };
    navigator.mediaDevices?.addEventListener('devicechange', onDeviceChange);
    return () => navigator.mediaDevices?.removeEventListener('devicechange', onDeviceChange);
  }, [refreshCameras]);

  useEffect(() => {
    if (!errorMessage || !selectedCameraId || errorMessage.includes('permission')) return undefined;
    const retry = window.setInterval(() => { if (!currentStream.current) void startCamera(selectedCameraId, resolution); }, 5000);
    return () => window.clearInterval(retry);
  }, [errorMessage, resolution, selectedCameraId, startCamera]);

  const handleCameraChange = useCallback(async (deviceId: string): Promise<void> => {
    setSelectedCameraId(deviceId);
    await savePreference('selectedCameraId', deviceId).catch(() => setErrorMessage('Could not save the selected camera setting.'));
    await startCamera(deviceId, resolution);
  }, [resolution, setErrorMessage, startCamera]);

  const handleResolutionChange = useCallback(async (value: CameraResolution): Promise<void> => {
    setResolution(value);
    await savePreference('cameraResolution', value).catch(() => setErrorMessage('Could not save the resolution setting.'));
    if (selectedCameraId) await startCamera(selectedCameraId, value);
  }, [selectedCameraId, setErrorMessage, startCamera]);

  const useWebcamFallback = useCallback(() => {
    const fallback = webcamFallback(cameras);
    if (fallback) { setSelectedCameraId(fallback); void startCamera(fallback, resolution); }
  }, [cameras, resolution, startCamera]);

  return {
    camera, edsdkCamera, videoRef, currentStream,
    cameras, selectedCameraId, resolution, actualResolution, cameraReady,
    tetherStatus, simulatedCameraEnabled,
    initializeCamera, stopCurrentStream, refreshCameras, refreshTetherStatus,
    handleCameraChange, handleResolutionChange, handleSimulatedCameraToggle, useWebcamFallback,
  };
}
