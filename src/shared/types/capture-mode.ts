export type CaptureMode = 'photo' | 'gif' | 'boomerang';

export type CaptureModeOption = {
  id: CaptureMode;
  label: string;
  subtitle: string;
};

export const CAPTURE_MODES: CaptureModeOption[] = [
  { id: 'photo', label: 'Photo', subtitle: 'Print layout' },
  { id: 'gif', label: 'GIF', subtitle: 'Animated loop' },
  { id: 'boomerang', label: 'Boomerang', subtitle: 'Rapid burst' },
];

export function isCaptureMode(value: unknown): value is CaptureMode {
  return typeof value === 'string' && CAPTURE_MODES.some((mode) => mode.id === value);
}
