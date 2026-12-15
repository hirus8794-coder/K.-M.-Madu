export type FinishId = 'black' | 'silver' | 'glacier' | 'burgundy';

export type ActionButtonTarget = 'camera' | 'flashlight' | 'voice-memo' | 'timer' | 'level';

export type StudioTab = 'home' | 'camera' | 'audio' | 'device';

export interface FinishConfig {
  id: FinishId;
  name: string;
  swatchHex: string;
  isDark: boolean;
  accentHex: string;
  description: string;
}

export const FINISH_CONFIGS: FinishConfig[] = [
  {
    id: 'black',
    name: 'Black Titanium',
    swatchHex: '#18181B',
    isDark: true,
    accentHex: '#3B82F6',
    description: 'Deep matte obsidian titanium finish',
  },
  {
    id: 'burgundy',
    name: 'Burgundy',
    swatchHex: '#6D1D2C',
    isDark: true,
    accentHex: '#E11D48',
    description: 'Anodized deep crimson titanium finish',
  },
  {
    id: 'glacier',
    name: 'Glacier',
    swatchHex: '#CBD5E1',
    isDark: false,
    accentHex: '#0284C7',
    description: 'Cool frost-slate daylight finish',
  },
  {
    id: 'silver',
    name: 'Silver',
    swatchHex: '#E4E4E7',
    isDark: false,
    accentHex: '#2563EB',
    description: 'Brushed natural aerospace silver finish',
  },
];

export const ACTION_BUTTON_OPTIONS: { id: ActionButtonTarget; label: string; hint: string }[] = [
  { id: 'camera', label: 'Open Pro Camera', hint: 'Launch Pro Fusion viewfinder' },
  { id: 'flashlight', label: 'Toggle Flashlight', hint: 'Screen & rear LED torch' },
  { id: 'voice-memo', label: 'Record Voice Memo', hint: 'Start or stop microphone capture' },
  { id: 'timer', label: 'Start Focus Timer', hint: 'Toggle Dynamic Island countdown' },
  { id: 'level', label: 'Open Spirit Level', hint: 'Check tilt horizon sensors' },
];

export function getFinishConfig(id: FinishId): FinishConfig {
  return FINISH_CONFIGS.find((f) => f.id === id) ?? FINISH_CONFIGS[0];
}

export function formatCountdownSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatStopwatchMs(ms: number): string {
  const safe = Math.max(0, Math.floor(ms));
  const totalSeconds = Math.floor(safe / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  const tenths = Math.floor((safe % 1000) / 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export interface CapabilityInput {
  hasCameraApi: boolean;
  hasMicApi: boolean;
  hasBatteryApi: boolean;
  hasWakeLockApi: boolean;
  hasVibrationApi: boolean;
  hasOrientationApi: boolean;
  hasMediaSessionApi: boolean;
  isStandalone: boolean;
}

export interface CapabilityRow {
  id: string;
  feature: string;
  mode: 'Native Device API' | 'Software Simulation' | 'Hardware Exclusive';
  supportedOnDevice: boolean;
  detail: string;
}

export function evaluateDeviceCapabilities(input: CapabilityInput): CapabilityRow[] {
  return [
    {
      id: 'camera-api',
      feature: 'Pro Fusion Live Camera & Video',
      mode: 'Native Device API',
      supportedOnDevice: input.hasCameraApi,
      detail: input.hasCameraApi
        ? 'Uses rear & front phone lenses with hardware zoom and torch when exposed by Android Chrome.'
        : 'Browser camera API unavailable; optical studio preview remains active.',
    },
    {
      id: 'mic-api',
      feature: 'Voice Memos & Live Audio Waveform',
      mode: 'Native Device API',
      supportedOnDevice: input.hasMicApi,
      detail: input.hasMicApi
        ? 'Records real microphone audio with live Web Audio spectrum analysis.'
        : 'Microphone capture API unavailable in this browser context.',
    },
    {
      id: 'battery-api',
      feature: 'Live Battery & Charging Telemetry',
      mode: 'Native Device API',
      supportedOnDevice: input.hasBatteryApi,
      detail: input.hasBatteryApi
        ? 'Reads real battery percentage and charging status on Android Chrome.'
        : 'Battery Status API restricted by browser privacy policy (iOS Safari / Desktop Firefox).',
    },
    {
      id: 'wakelock-api',
      feature: 'Always-On StandBy Screen Wake Lock',
      mode: 'Native Device API',
      supportedOnDevice: input.hasWakeLockApi,
      detail: input.hasWakeLockApi
        ? 'Prevents the phone screen from sleeping while StandBy or Camera is open.'
        : 'Wake Lock API unsupported in this browser.',
    },
    {
      id: 'vibration-api',
      feature: 'Taptic Haptic Feedback',
      mode: 'Native Device API',
      supportedOnDevice: input.hasVibrationApi,
      detail: input.hasVibrationApi
        ? 'Triggers real tactile vibration pulses on Android phones.'
        : 'Vibration API not exposed by iOS Safari or desktop browsers.',
    },
    {
      id: 'orientation-api',
      feature: 'Gyroscope Spirit Level',
      mode: 'Native Device API',
      supportedOnDevice: input.hasOrientationApi,
      detail: input.hasOrientationApi
        ? 'Reads real phone pitch and roll angles via DeviceOrientation sensors.'
        : 'Motion sensor stream unavailable; manual calibration test remains active.',
    },
    {
      id: 'media-session',
      feature: 'Dynamic Island Lockscreen Media Sync',
      mode: 'Native Device API',
      supportedOnDevice: input.hasMediaSessionApi,
      detail: input.hasMediaSessionApi
        ? 'Syncs ambient focus audio playback with Android notification & lockscreen controls.'
        : 'MediaSession lockscreen integration unavailable.',
    },
    {
      id: 'pwa-install',
      feature: 'Offline Standalone App Install',
      mode: 'Native Device API',
      supportedOnDevice: true,
      detail: input.isStandalone
        ? 'Currently running as an installed standalone home-screen app.'
        : 'Ready to install to Android or iOS home screen with offline cache.',
    },
    {
      id: 'variable-aperture',
      feature: 'Variable Aperture Blades (ƒ/1.48 – ƒ/4.0) & Apple Log 2',
      mode: 'Software Simulation',
      supportedOnDevice: true,
      detail: 'Real-time optical depth blur and color LUT grading computed in browser canvas.',
    },
    {
      id: 'apple-silicon',
      feature: 'A20 Pro Silicon, Face ID IR & 25W MagSafe Coil',
      mode: 'Hardware Exclusive',
      supportedOnDevice: false,
      detail: 'Physical Apple silicon and sensors cannot be added via software to Android hardware.',
    },
  ];
}
