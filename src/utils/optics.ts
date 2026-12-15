export type ApertureStop = 1.48 | 1.8 | 2.8 | 4.0;

export type FocalOption = {
  id: '0.5x' | '1x' | '2x' | '5x';
  label: string;
  focalMm: number;
  zoomScale: number;
  sensorNote: string;
};

export type PhotoStyleId = 'standard' | 'apple-log-2' | 'rich-contrast' | 'vibrant' | 'warm-gold';

export interface PhotoStylePreset {
  id: PhotoStyleId;
  name: string;
  subtitle: string;
  contrast: number;
  saturate: number;
  sepia: number;
  hueRotateDeg: number;
}

export const APERTURE_STOPS: { value: ApertureStop; label: string; bokehLabel: string }[] = [
  { value: 1.48, label: 'ƒ/1.48', bokehLabel: 'Shallow Depth · Low Light' },
  { value: 1.8, label: 'ƒ/1.8', bokehLabel: 'Natural Portrait Separation' },
  { value: 2.8, label: 'ƒ/2.8', bokehLabel: 'Balanced Street Sharpness' },
  { value: 4.0, label: 'ƒ/4.0', bokehLabel: 'Edge-to-Edge Crisp Focus' },
];

export const FOCAL_OPTIONS: FocalOption[] = [
  { id: '0.5x', label: '0.5×', focalMm: 13, zoomScale: 0.5, sensorNote: '48MP Ultra Wide' },
  { id: '1x', label: '1×', focalMm: 24, zoomScale: 1.0, sensorNote: '48MP Fusion Main' },
  { id: '2x', label: '3×', focalMm: 72, zoomScale: 3.0, sensorNote: 'Telephoto Portrait' },
  { id: '5x', label: '10×', focalMm: 240, zoomScale: 10.0, sensorNote: 'Periscope Optical Reach' },
];

export const ULTRA_ZOOM_PRESETS: { label: string; zoom: number; sensorNote: string }[] = [
  { label: '0.5×', zoom: 0.5, sensorNote: 'Ultra Wide · 12mm' },
  { label: '1×', zoom: 1, sensorNote: 'Main Sensor · 24mm' },
  { label: '3×', zoom: 3, sensorNote: 'Telephoto · 72mm' },
  { label: '10×', zoom: 10, sensorNote: 'Periscope Optical · 240mm' },
  { label: '30×', zoom: 30, sensorNote: 'Hybrid Telephoto · 720mm' },
  { label: '100×', zoom: 100, sensorNote: 'Space Zoom · 2400mm' },
];

export const PHOTO_STYLES: PhotoStylePreset[] = [
  {
    id: 'standard',
    name: 'Standard',
    subtitle: 'True-to-life Smart HDR',
    contrast: 1.02,
    saturate: 1.04,
    sepia: 0,
    hueRotateDeg: 0,
  },
  {
    id: 'apple-log-2',
    name: 'Apple Log 2',
    subtitle: 'Flat dynamic range for grading',
    contrast: 0.84,
    saturate: 0.68,
    sepia: 0.04,
    hueRotateDeg: 0,
  },
  {
    id: 'rich-contrast',
    name: 'Rich Contrast',
    subtitle: 'Deep shadows and crisp highlights',
    contrast: 1.2,
    saturate: 1.06,
    sepia: 0.03,
    hueRotateDeg: 0,
  },
  {
    id: 'vibrant',
    name: 'Vibrant',
    subtitle: 'Punchy color separation',
    contrast: 1.08,
    saturate: 1.32,
    sepia: 0,
    hueRotateDeg: -2,
  },
  {
    id: 'warm-gold',
    name: 'Warm Gold',
    subtitle: 'Golden-hour tungsten warmth',
    contrast: 1.05,
    saturate: 1.14,
    sepia: 0.18,
    hueRotateDeg: -4,
  },
];

export function computeDepthBlurPx(aperture: ApertureStop): number {
  switch (aperture) {
    case 1.48:
      return 7.5;
    case 1.8:
      return 5.0;
    case 2.8:
      return 2.2;
    case 4.0:
      return 0;
  }
}

export function computeExposureBrightness(exposureEv: number): number {
  const clamped = Math.max(-2.0, Math.min(2.0, exposureEv));
  return Number((1 + clamped * 0.22).toFixed(3));
}

export function buildCanvasFilterString(styleId: PhotoStyleId, exposureEv: number): string {
  const preset = PHOTO_STYLES.find((s) => s.id === styleId) ?? PHOTO_STYLES[0];
  const brightness = computeExposureBrightness(exposureEv);
  const parts = [
    `brightness(${brightness})`,
    `contrast(${preset.contrast})`,
    `saturate(${preset.saturate})`,
  ];
  if (preset.sepia > 0) parts.push(`sepia(${preset.sepia})`);
  if (preset.hueRotateDeg !== 0) parts.push(`hue-rotate(${preset.hueRotateDeg}deg)`);
  return parts.join(' ');
}

export function formatShutterSpeed(aperture: ApertureStop, exposureEv: number): string {
  const baseDenominator = 120 * Math.pow(1.48 / aperture, 2);
  const evFactor = Math.pow(2, -exposureEv);
  const denom = Math.max(15, Math.min(4000, Math.round(baseDenominator * evFactor)));
  return `1/${denom}s`;
}

export function clampTiltAngle(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  return Math.max(-45, Math.min(45, Number(deg.toFixed(1))));
}

export type FocusMode = 'AF-C' | 'AF-S' | 'MF';

export interface FocusPoint {
  x: number;
  y: number;
}

export function clampFocusPoint(x: number, y: number): FocusPoint {
  const safeX = Number.isFinite(x) ? Math.max(0.08, Math.min(0.92, x)) : 0.5;
  const safeY = Number.isFinite(y) ? Math.max(0.08, Math.min(0.92, y)) : 0.65;
  return {
    x: Number(safeX.toFixed(3)),
    y: Number(safeY.toFixed(3)),
  };
}

export function formatFocusDistanceLabel(normalized: number): string {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(normalized) ? normalized : 0.35));
  if (clamped >= 0.96) return '∞';
  const meters = 0.15 * Math.pow(65, clamped);
  if (meters < 1) {
    return `${Math.round(meters * 100)}cm`;
  }
  return `${meters.toFixed(1)}m`;
}

export function clampZoomFactor(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1;
  return Number(Math.max(0.5, Math.min(100, zoom)).toFixed(2));
}

export function computeEffectiveFocalMm(zoom: number): number {
  const safe = clampZoomFactor(zoom);
  return Math.round(safe * 24);
}

export function zoomToSliderNorm(zoom: number): number {
  const safe = clampZoomFactor(zoom);
  const minLog = Math.log(0.5);
  const maxLog = Math.log(100);
  return Number(((Math.log(safe) - minLog) / (maxLog - minLog)).toFixed(4));
}

export function sliderNormToZoom(norm: number): number {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(norm) ? norm : 0.13));
  const minLog = Math.log(0.5);
  const maxLog = Math.log(100);
  const raw = Math.exp(minLog + clamped * (maxLog - minLog));
  return raw >= 10 ? Math.round(raw) : Number(raw.toFixed(1));
}

export function splitHardwareAndDigitalZoom(
  desiredZoom: number,
  hwMin: number,
  hwMax: number
): { hwZoom: number; digitalZoom: number } {
  const safeDesired = clampZoomFactor(desiredZoom);
  const safeMin = Number.isFinite(hwMin) && hwMin > 0 ? hwMin : 1;
  const safeMax = Number.isFinite(hwMax) && hwMax >= safeMin ? hwMax : safeMin;
  const hwZoom = Number(Math.min(safeMax, Math.max(safeMin, safeDesired)).toFixed(2));
  const digitalZoom = Number(Math.max(0.5, safeDesired / hwZoom).toFixed(2));
  return { hwZoom, digitalZoom };
}

export function computeCanvasCropRect(
  srcW: number,
  srcH: number,
  targetW: number,
  targetH: number,
  digitalZoom: number,
  panX = 0.5,
  panY = 0.5
): { sx: number; sy: number; sw: number; sh: number } {
  const safeZoom = Math.max(0.5, digitalZoom);
  const targetRatio = targetW / targetH;
  const srcRatio = srcW / srcH;

  let baseW = srcW;
  let baseH = srcH;
  if (srcRatio > targetRatio) {
    baseW = srcH * targetRatio;
  } else {
    baseH = srcW / targetRatio;
  }

  // At 0.5x Ultra Wide we show full base frame; >=1x crops cleanly inward
  const effectiveZoom = safeZoom < 1 ? 1 : safeZoom;
  const sw = Math.max(8, baseW / effectiveZoom);
  const sh = Math.max(8, baseH / effectiveZoom);

  const clampedPanX = Math.max(0, Math.min(1, panX));
  const clampedPanY = Math.max(0, Math.min(1, panY));
  const maxOffsetX = Math.max(0, srcW - sw);
  const maxOffsetY = Math.max(0, srcH - sh);

  const sx = Math.max(0, Math.min(maxOffsetX, clampedPanX * srcW - sw / 2));
  const sy = Math.max(0, Math.min(maxOffsetY, clampedPanY * srcH - sh / 2));

  return { sx, sy, sw, sh };
}

export type ResolutionProfileId = 'fhd' | '4k' | 'hd';

export const CAMERA_RESOLUTION_PROFILES: {
  id: ResolutionProfileId;
  label: string;
  shortLabel: string;
  width: number;
  height: number;
}[] = [
  { id: 'fhd', label: 'Full HD 1080p', shortLabel: 'FHD', width: 1920, height: 1080 },
  { id: '4k', label: '4K Ultra HD', shortLabel: '4K', width: 3840, height: 2160 },
  { id: 'hd', label: 'HD 720p', shortLabel: 'HD', width: 1280, height: 720 },
];

export function formatResolutionBadge(width: number, height: number): string {
  const longEdge = Math.max(width || 0, height || 0);
  const shortEdge = Math.min(width || 0, height || 0);
  if (longEdge >= 3840 && shortEdge >= 2160) return '4K UHD';
  if (longEdge >= 1920 && shortEdge >= 1080) return 'FHD 1080p';
  if (longEdge >= 1280 && shortEdge >= 720) return 'HD 720p';
  if (longEdge > 0 && shortEdge > 0) return `${longEdge}×${shortEdge}`;
  return 'FHD 1080p';
}

export function computeFullscreenCanvasSize(
  containerW: number,
  containerH: number,
  maxDim = 1920,
  dpr = 1
): { width: number; height: number } {
  const safeW = Number.isFinite(containerW) && containerW > 1 ? containerW : 960;
  const safeH = Number.isFinite(containerH) && containerH > 1 ? containerH : 720;
  const safeDpr = Number.isFinite(dpr) && dpr >= 1 ? Math.min(3, dpr) : 1;
  const scaledW = safeW * safeDpr;
  const scaledH = safeH * safeDpr;
  const longest = Math.max(scaledW, scaledH);
  const scale = longest > maxDim ? maxDim / longest : 1;
  return {
    width: Math.max(160, Math.round(scaledW * scale)),
    height: Math.max(160, Math.round(scaledH * scale)),
  };
}

export function computeZoomSharpenStrength(digitalZoom: number): number {
  if (!Number.isFinite(digitalZoom) || digitalZoom <= 1.1) return 0;
  const strength = 0.35 + Math.log10(digitalZoom) * 0.65;
  return Number(Math.max(0, Math.min(1.65, strength)).toFixed(3));
}

export function applyUnsharpSharpen(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  strength: number
): void {
  if (strength <= 0 || width < 3 || height < 3) return;
  const src = new Uint8ClampedArray(pixels);
  const s = Math.min(1.8, Math.max(0, strength));
  const rowStride = width * 4;

  for (let y = 1; y < height - 1; y++) {
    let idx = y * rowStride + 4;
    for (let x = 1; x < width - 1; x++) {
      for (let c = 0; c < 3; c++) {
        const center = src[idx + c];
        const avgNeighbors =
          (src[idx - 4 + c] +
            src[idx + 4 + c] +
            src[idx - rowStride + c] +
            src[idx + rowStride + c]) *
          0.25;
        const delta = center - avgNeighbors;
        // Soft threshold avoids amplifying faint ISO sensor noise while snapping real edges
        if (Math.abs(delta) > 2.5) {
          const val = center + delta * s;
          pixels[idx + c] = val < 0 ? 0 : val > 255 ? 255 : Math.round(val);
        }
      }
      idx += 4;
    }
  }
}

