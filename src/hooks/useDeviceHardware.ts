import { useCallback, useEffect, useRef, useState } from 'react';
import { clampTiltAngle } from '../utils/optics';

interface BatteryManagerLike extends EventTarget {
  level: number;
  charging: boolean;
  chargingTime: number;
  dischargingTime: number;
}

export interface BatteryTelemetry {
  supported: boolean;
  levelPercent: number | null;
  charging: boolean | null;
}

export function useBatteryTelemetry(): BatteryTelemetry {
  const [telemetry, setTelemetry] = useState<BatteryTelemetry>({
    supported: false,
    levelPercent: null,
    charging: null,
  });

  useEffect(() => {
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<BatteryManagerLike>;
    };
    if (typeof nav.getBattery !== 'function') return;

    let batteryRef: BatteryManagerLike | null = null;
    let active = true;

    const sync = (bat: BatteryManagerLike) => {
      if (!active) return;
      setTelemetry({
        supported: true,
        levelPercent: Math.round(bat.level * 100),
        charging: bat.charging,
      });
    };

    const onChange = () => {
      if (batteryRef) sync(batteryRef);
    };

    nav.getBattery()
      .then((bat) => {
        if (!active) return;
        batteryRef = bat;
        sync(bat);
        bat.addEventListener('levelchange', onChange);
        bat.addEventListener('chargingchange', onChange);
      })
      .catch(() => {
        // Ignore restricted battery API errors
      });

    return () => {
      active = false;
      if (batteryRef) {
        batteryRef.removeEventListener('levelchange', onChange);
        batteryRef.removeEventListener('chargingchange', onChange);
      }
    };
  }, []);

  return telemetry;
}

export function useWakeLock() {
  const [isActive, setIsActive] = useState(false);
  const [supported] = useState(() => typeof navigator !== 'undefined' && 'wakeLock' in navigator);
  const sentinelRef = useRef<{ release: () => Promise<void> } | null>(null);

  const toggleWakeLock = useCallback(async () => {
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void>; addEventListener: (ev: string, cb: () => void) => void }> };
    };
    if (!nav.wakeLock) return false;

    if (sentinelRef.current) {
      try {
        await sentinelRef.current.release();
      } catch {
        // Already released
      }
      sentinelRef.current = null;
      setIsActive(false);
      return false;
    }

    try {
      const sentinel = await nav.wakeLock.request('screen');
      sentinelRef.current = sentinel;
      setIsActive(true);
      sentinel.addEventListener('release', () => {
        sentinelRef.current = null;
        setIsActive(false);
      });
      return true;
    } catch {
      setIsActive(false);
      return false;
    }
  }, []);

  useEffect(() => {
    return () => {
      if (sentinelRef.current) {
        sentinelRef.current.release().catch(() => {});
      }
    };
  }, []);

  return { supported, isActive, toggleWakeLock };
}

export function useTiltSensor() {
  const [rollDeg, setRollDeg] = useState(0);
  const [pitchDeg, setPitchDeg] = useState(0);
  const [liveSensorActive, setLiveSensorActive] = useState(false);
  const [needsPermission, setNeedsPermission] = useState(false);

  useEffect(() => {
    const DevOrientation = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof DevOrientation?.requestPermission === 'function') {
      setNeedsPermission(true);
      return;
    }

    const onOrientation = (e: DeviceOrientationEvent) => {
      if (typeof e.gamma === 'number' || typeof e.beta === 'number') {
        setLiveSensorActive(true);
        setRollDeg(clampTiltAngle(e.gamma ?? 0));
        setPitchDeg(clampTiltAngle((e.beta ?? 0) - 45));
      }
    };

    window.addEventListener('deviceorientation', onOrientation);
    return () => window.removeEventListener('deviceorientation', onOrientation);
  }, []);

  const requestOrientationPermission = useCallback(async () => {
    const DevOrientation = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof DevOrientation?.requestPermission === 'function') {
      try {
        const res = await DevOrientation.requestPermission();
        if (res === 'granted') {
          setNeedsPermission(false);
          const onOrientation = (e: DeviceOrientationEvent) => {
            setLiveSensorActive(true);
            setRollDeg(clampTiltAngle(e.gamma ?? 0));
            setPitchDeg(clampTiltAngle((e.beta ?? 0) - 45));
          };
          window.addEventListener('deviceorientation', onOrientation);
          return true;
        }
      } catch {
        return false;
      }
    }
    return false;
  }, []);

  return {
    rollDeg,
    pitchDeg,
    liveSensorActive,
    needsPermission,
    setManualRoll: setRollDeg,
    requestOrientationPermission,
  };
}

export function triggerHaptic(enabled: boolean, pattern: number | number[] = 14) {
  if (!enabled) return;
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore browser blocks before user gesture
    }
  }
}
