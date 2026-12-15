import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyUnsharpSharpen,
  buildCanvasFilterString,
  clampFocusPoint,
  clampTiltAngle,
  clampZoomFactor,
  computeCanvasCropRect,
  computeDepthBlurPx,
  computeEffectiveFocalMm,
  computeExposureBrightness,
  computeFullscreenCanvasSize,
  computeZoomSharpenStrength,
  formatFocusDistanceLabel,
  formatResolutionBadge,
  formatShutterSpeed,
  sliderNormToZoom,
  splitHardwareAndDigitalZoom,
  zoomToSliderNorm,
} from './optics';

test('computeDepthBlurPx decreases blur as aperture stops down', () => {
  assert.equal(computeDepthBlurPx(1.48) > computeDepthBlurPx(1.8), true);
  assert.equal(computeDepthBlurPx(1.8) > computeDepthBlurPx(2.8), true);
  assert.equal(computeDepthBlurPx(4.0), 0);
});

test('computeExposureBrightness clamps extremes to safe EV bounds', () => {
  assert.equal(computeExposureBrightness(0), 1);
  assert.equal(computeExposureBrightness(5), computeExposureBrightness(2));
  assert.equal(computeExposureBrightness(-5), computeExposureBrightness(-2));
});

test('buildCanvasFilterString formats Apple Log 2 grading cleanly', () => {
  const filter = buildCanvasFilterString('apple-log-2', 0);
  assert.match(filter, /brightness\(1\)/);
  assert.match(filter, /contrast\(0\.84\)/);
  assert.match(filter, /saturate\(0\.68\)/);
});

test('formatShutterSpeed scales faster at wide aperture', () => {
  assert.equal(formatShutterSpeed(1.48, 0), '1/120s');
  assert.equal(formatShutterSpeed(4.0, 0), '1/16s');
});

test('clampTiltAngle handles bounds and invalid floats', () => {
  assert.equal(clampTiltAngle(95), 45);
  assert.equal(clampTiltAngle(-80), -45);
  assert.equal(clampTiltAngle(Number.NaN), 0);
});

test('clampFocusPoint clamps coordinates inside viewfinder safe margin', () => {
  assert.deepEqual(clampFocusPoint(-0.5, 1.4), { x: 0.08, y: 0.92 });
  assert.deepEqual(clampFocusPoint(0.5, 0.65), { x: 0.5, y: 0.65 });
  assert.deepEqual(clampFocusPoint(Number.NaN, 0.4), { x: 0.5, y: 0.4 });
});

test('formatFocusDistanceLabel formats macro cm, meters, and infinity', () => {
  assert.equal(formatFocusDistanceLabel(0), '15cm');
  assert.equal(formatFocusDistanceLabel(0.5), '1.2m');
  assert.equal(formatFocusDistanceLabel(1), '∞');
});

test('100x zoom clamping, focal length, and logarithmic slider roundtrip', () => {
  assert.equal(clampZoomFactor(250), 100);
  assert.equal(clampZoomFactor(0.1), 0.5);
  assert.equal(computeEffectiveFocalMm(100), 2400);
  assert.equal(sliderNormToZoom(1), 100);
  assert.equal(sliderNormToZoom(0), 0.5);
  assert.equal(Math.abs(sliderNormToZoom(zoomToSliderNorm(10)) - 10) <= 0.5, true);
});

test('splitHardwareAndDigitalZoom uses hardware optical zoom before digital crop', () => {
  const split = splitHardwareAndDigitalZoom(30, 1, 10);
  assert.equal(split.hwZoom, 10);
  assert.equal(split.digitalZoom, 3);
});

test('computeCanvasCropRect zooms smoothly within source image bounds', () => {
  const crop100 = computeCanvasCropRect(1200, 900, 960, 720, 100, 0.5, 0.5);
  assert.equal(crop100.sw, 12);
  assert.equal(crop100.sh, 9);
  assert.equal(crop100.sx >= 0 && crop100.sx + crop100.sw <= 1200, true);
  assert.equal(crop100.sy >= 0 && crop100.sy + crop100.sh <= 900, true);
});

test('computeFullscreenCanvasSize locks exact aspect ratio and caps long edge with DPR', () => {
  assert.deepEqual(computeFullscreenCanvasSize(390, 844, 1280), { width: 390, height: 844 });
  assert.deepEqual(computeFullscreenCanvasSize(390, 844, 1920, 3), { width: 887, height: 1920 });
  assert.deepEqual(computeFullscreenCanvasSize(1440, 900, 1280), { width: 1280, height: 800 });
  assert.deepEqual(computeFullscreenCanvasSize(0, Number.NaN, 1280), { width: 960, height: 720 });
});

test('formatResolutionBadge detects 4K, Full HD, HD, and fallback sizes', () => {
  assert.equal(formatResolutionBadge(3840, 2160), '4K UHD');
  assert.equal(formatResolutionBadge(1920, 1080), 'FHD 1080p');
  assert.equal(formatResolutionBadge(1280, 720), 'HD 720p');
  assert.equal(formatResolutionBadge(640, 480), '640×480');
});

test('computeZoomSharpenStrength scales cleanly and applyUnsharpSharpen boosts edge contrast safely', () => {
  assert.equal(computeZoomSharpenStrength(1), 0);
  assert.equal(computeZoomSharpenStrength(30) > computeZoomSharpenStrength(3), true);
  assert.equal(computeZoomSharpenStrength(100) <= 1.65, true);

  // 3x3 RGBA pixel patch: dark surroundings (40), bright center pixel (140)
  const pixels = new Uint8ClampedArray(9 * 4);
  for (let i = 0; i < 9; i++) {
    const v = i === 4 ? 140 : 40;
    pixels[i * 4] = v;
    pixels[i * 4 + 1] = v;
    pixels[i * 4 + 2] = v;
    pixels[i * 4 + 3] = 255;
  }
  applyUnsharpSharpen(pixels, 3, 3, 0.8);
  assert.equal(pixels[4 * 4] > 140, true);
  assert.equal(pixels[4 * 4] <= 255, true);
});



