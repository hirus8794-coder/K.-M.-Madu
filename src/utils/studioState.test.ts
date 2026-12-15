import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateDeviceCapabilities,
  formatCountdownSeconds,
  formatStopwatchMs,
  getFinishConfig,
} from './studioState';

test('getFinishConfig returns matching finish polarity and fallback', () => {
  const burgundy = getFinishConfig('burgundy');
  assert.equal(burgundy.isDark, true);
  assert.equal(burgundy.name, 'Burgundy');

  const silver = getFinishConfig('silver');
  assert.equal(silver.isDark, false);
});

test('formatCountdownSeconds pads minutes and seconds deterministically', () => {
  assert.equal(formatCountdownSeconds(0), '00:00');
  assert.equal(formatCountdownSeconds(1500), '25:00');
  assert.equal(formatCountdownSeconds(-10), '00:00');
});

test('formatStopwatchMs includes tenths of a second', () => {
  assert.equal(formatStopwatchMs(65400), '01:05.4');
});

test('evaluateDeviceCapabilities classifies native vs software vs hardware-exclusive items', () => {
  const rows = evaluateDeviceCapabilities({
    hasCameraApi: true,
    hasMicApi: true,
    hasBatteryApi: false,
    hasWakeLockApi: true,
    hasVibrationApi: true,
    hasOrientationApi: false,
    hasMediaSessionApi: true,
    isStandalone: false,
  });

  const battery = rows.find((r) => r.id === 'battery-api');
  const aperture = rows.find((r) => r.id === 'variable-aperture');
  const silicon = rows.find((r) => r.id === 'apple-silicon');

  assert.equal(battery?.supportedOnDevice, false);
  assert.equal(aperture?.mode, 'Software Simulation');
  assert.equal(silicon?.mode, 'Hardware Exclusive');
});
