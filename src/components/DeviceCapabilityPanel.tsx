import React, { useMemo, useState } from 'react';
import { Bell, CheckCircle2, Cpu, Info, Smartphone } from 'lucide-react';
import { evaluateDeviceCapabilities } from '../utils/studioState';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { PWAInstallButton } from './PWAInstallButton';

interface DeviceCapabilityPanelProps {
  wakeLockSupported: boolean;
  batterySupported: boolean;
  liveOrientationActive: boolean;
}

export const DeviceCapabilityPanel: React.FC<DeviceCapabilityPanelProps> = ({
  wakeLockSupported,
  batterySupported,
  liveOrientationActive,
}) => {
  const { isInstalled, isAndroid, isIOS } = usePWAInstall();
  const [notifStatus, setNotifStatus] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  const capabilities = useMemo(() => {
    const hasCamera =
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function');
    const hasVibration =
      typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
    const hasOrientation =
      liveOrientationActive ||
      (typeof window !== 'undefined' && 'DeviceOrientationEvent' in window);
    const hasMediaSession = typeof navigator !== 'undefined' && 'mediaSession' in navigator;

    return evaluateDeviceCapabilities({
      hasCameraApi: hasCamera,
      hasMicApi: hasCamera,
      hasBatteryApi: batterySupported,
      hasWakeLockApi: wakeLockSupported,
      hasVibrationApi: hasVibration,
      hasOrientationApi: hasOrientation,
      hasMediaSessionApi: hasMediaSession,
      isStandalone: isInstalled,
    });
  }, [batterySupported, isInstalled, liveOrientationActive, wakeLockSupported]);

  const requestNotifications = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const result = await Notification.requestPermission();
      setNotifStatus(result);
    } catch {
      setNotifStatus('denied');
    }
  };

  const platformLabel = isAndroid
    ? 'Android Phone Browser'
    : isIOS
      ? 'iPhone / iPad Safari'
      : 'Desktop / Cross-Platform Browser';

  return (
    <div className="space-y-6">
      {/* Install & Platform Banner */}
      <section className="rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <Smartphone className="h-4 w-4" aria-hidden="true" />
            <span>{platformLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{isInstalled ? 'Installed Standalone App' : 'Browser Preview Mode'}</span>
          </div>
          <h2 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
            Install & Android Hardware Compatibility
          </h2>
          <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
            Install ProMax 18 onto your Android or iPhone home screen so camera optics, voice
            memos, timer notifications, haptics, and offline caching work like a native phone app.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            onClick={requestNotifications}
            disabled={notifStatus === 'unsupported' || notifStatus === 'granted'}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-zinc-200 dark:border-zinc-800 px-4 py-2 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-60 cursor-pointer"
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
            <span>
              {notifStatus === 'granted'
                ? 'Alerts Enabled'
                : notifStatus === 'unsupported'
                  ? 'Alerts Unavailable'
                  : 'Enable Timer Alerts'}
            </span>
          </button>
        </div>
      </section>

      {/* Capability Audit Table */}
      <section className="rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
        <div className="border-b border-zinc-200 dark:border-zinc-800 px-6 py-4 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Live Feature & Hardware Audit
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Transparent check of what runs natively on this device vs. simulated or Apple-exclusive hardware
            </p>
          </div>
        </div>

        <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {capabilities.map((row) => (
            <div
              key={row.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-4"
            >
              <div className="space-y-1 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {row.feature}
                  </span>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    · {row.mode}
                  </span>
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">{row.detail}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0 text-xs font-medium">
                {row.mode === 'Hardware Exclusive' ? (
                  <span className="inline-flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400">
                    <Cpu className="h-4 w-4" aria-hidden="true" />
                    <span>Apple Silicon Only</span>
                  </span>
                ) : row.supportedOnDevice ? (
                  <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>Working on Device</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                    <Info className="h-4 w-4" aria-hidden="true" />
                    <span>Fallback Active</span>
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
