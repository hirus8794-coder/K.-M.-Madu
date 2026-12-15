import React, { useEffect, useState } from 'react';
import {
  Camera,
  Compass,
  Flashlight,
  Maximize2,
  Mic,
  Smartphone,
  Sun,
  Timer,
  Vibrate,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { BatteryTelemetry, triggerHaptic } from '../hooks/useDeviceHardware';
import {
  ACTION_BUTTON_OPTIONS,
  ActionButtonTarget,
  FINISH_CONFIGS,
  FinishId,
  getFinishConfig,
} from '../utils/studioState';

const TITANIUM_BACKDROP = '/src/assets/images/titanium_finish_backdrop_1797270952591.jpg';

interface HomeStandByHubProps {
  finish: FinishId;
  onChangeFinish: (id: FinishId) => void;
  actionTarget: ActionButtonTarget;
  onChangeActionTarget: (target: ActionButtonTarget) => void;
  onTriggerActionButton: () => void;
  wakeLockSupported: boolean;
  wakeLockActive: boolean;
  onToggleWakeLock: () => void;
  flashlightOn: boolean;
  onToggleFlashlight: () => void;
  hapticsEnabled: boolean;
  onToggleHaptics: () => void;
  muted: boolean;
  onToggleMuted: () => void;
  battery: BatteryTelemetry;
  rollDeg: number;
  pitchDeg: number;
  liveSensorActive: boolean;
  needsOrientationPermission: boolean;
  onRequestOrientationPermission: () => void;
  onManualRollChange: (deg: number) => void;
  onNavigateTab: (tab: 'camera' | 'audio' | 'device') => void;
}

export const HomeStandByHub: React.FC<HomeStandByHubProps> = ({
  finish,
  onChangeFinish,
  actionTarget,
  onChangeActionTarget,
  onTriggerActionButton,
  wakeLockSupported,
  wakeLockActive,
  onToggleWakeLock,
  flashlightOn,
  onToggleFlashlight,
  hapticsEnabled,
  onToggleHaptics,
  muted,
  onToggleMuted,
  battery,
  rollDeg,
  pitchDeg,
  liveSensorActive,
  needsOrientationPermission,
  onRequestOrientationPermission,
  onManualRollChange,
  onNavigateTab,
}) => {
  const [now, setNow] = useState(() => new Date());
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
      triggerHaptic(hapticsEnabled, 12);
    } catch {
      // Ignore fullscreen denial
    }
  };

  const activeFinish = getFinishConfig(finish);
  const currentAction = ACTION_BUTTON_OPTIONS.find((a) => a.id === actionTarget) ?? ACTION_BUTTON_OPTIONS[0];
  const timeString = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const dateString = now.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
  const isLevel = Math.abs(rollDeg) < 1.5;

  return (
    <div className="space-y-8">
      {/* Hero StandBy & Titanium Finish Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 sm:p-8">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <span>{dateString}</span>
              <span className="font-mono-tabular">
                {battery.supported && battery.levelPercent !== null
                  ? `${battery.levelPercent}% Battery${battery.charging ? ' · Charging' : ''}`
                  : 'Cross-Platform PWA Ready'}
              </span>
            </div>

            <h1
              className="font-mono-tabular text-5xl sm:text-6xl font-bold tracking-tight text-zinc-900 dark:text-white"
              data-testid="standby-clock"
            >
              {timeString}
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
              Real camera optics, microphone voice studio, gyroscope spirit level, and hardware
              controls packaged as an installable app for Android and iOS.
            </p>
          </div>

          {/* Primary Action Button + Quick Launch Row */}
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onTriggerActionButton}
              data-testid="action-button-trigger"
              className="inline-flex min-h-[48px] items-center gap-2.5 rounded-xl bg-[var(--pm-accent)] px-5 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap cursor-pointer"
            >
              <Zap className="h-4 w-4" aria-hidden="true" />
              <span>Action Button · {currentAction.label}</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('camera')}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 px-4 py-3 text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 whitespace-nowrap cursor-pointer"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              <span>Pro Camera</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('audio')}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 px-4 py-3 text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 whitespace-nowrap cursor-pointer"
            >
              <Mic className="h-4 w-4" aria-hidden="true" />
              <span>Voice & Timer</span>
            </button>
          </div>
        </div>

        {/* Right Hero: Titanium Finish Showcase & Switcher */}
        <div className="lg:col-span-5 relative overflow-hidden rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-zinc-950 min-h-[280px] flex flex-col justify-end">
          <img
            src={TITANIUM_BACKDROP}
            alt="Brushed aerospace titanium chassis texture"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover opacity-80"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/15" />

          <div className="relative z-10 p-6 space-y-4 text-white">
            <div>
              <p className="text-xs text-zinc-300">Active Finish</p>
              <h2 className="text-xl font-semibold" data-testid="active-finish-name">
                {activeFinish.name}
              </h2>
              <p className="text-xs text-zinc-300 mt-0.5">{activeFinish.description}</p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2">
              {FINISH_CONFIGS.map((item) => {
                const selected = item.id === finish;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onChangeFinish(item.id);
                      triggerHaptic(hapticsEnabled, 12);
                    }}
                    className={`flex min-h-[42px] items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer ${
                      selected
                        ? 'bg-white text-zinc-950'
                        : 'bg-black/55 text-zinc-100 border border-white/15 hover:bg-black/75'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-white/40 shrink-0"
                      style={{ backgroundColor: item.swatchHex }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.name.replace(' Titanium', '')}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Control Center & Action Button Configuration */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-5">
          <div>
            <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              Control Center
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Hardware toggles powered by Android & Web platform APIs
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={onToggleFlashlight}
              className={`flex min-h-[84px] flex-col justify-between rounded-2xl p-4 text-left transition-colors cursor-pointer ${
                flashlightOn
                  ? 'bg-amber-400 text-zinc-950'
                  : 'border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800'
              }`}
            >
              <Flashlight className="h-5 w-5" aria-hidden="true" />
              <div>
                <p className="text-xs font-semibold">Screen Torch</p>
                <p className={`text-[11px] ${flashlightOn ? 'text-zinc-800' : 'text-zinc-500 dark:text-zinc-400'}`}>
                  {flashlightOn ? 'On' : 'Off'}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={onToggleWakeLock}
              disabled={!wakeLockSupported}
              className={`flex min-h-[84px] flex-col justify-between rounded-2xl p-4 text-left transition-colors disabled:opacity-50 cursor-pointer ${
                wakeLockActive
                  ? 'bg-[var(--pm-accent)] text-white'
                  : 'border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800'
              }`}
            >
              <Sun className="h-5 w-5" aria-hidden="true" />
              <div>
                <p className="text-xs font-semibold">Always-On Wake</p>
                <p className={`text-[11px] ${wakeLockActive ? 'text-white/80' : 'text-zinc-500 dark:text-zinc-400'}`}>
                  {!wakeLockSupported ? 'Unsupported' : wakeLockActive ? 'Screen Awake' : 'Auto Sleep'}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={onToggleHaptics}
              className={`flex min-h-[84px] flex-col justify-between rounded-2xl p-4 text-left transition-colors cursor-pointer ${
                hapticsEnabled
                  ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                  : 'border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800'
              }`}
            >
              <Vibrate className="h-5 w-5" aria-hidden="true" />
              <div>
                <p className="text-xs font-semibold">Taptic Haptics</p>
                <p className={`text-[11px] ${hapticsEnabled ? 'text-zinc-300 dark:text-zinc-600' : 'text-zinc-500 dark:text-zinc-400'}`}>
                  {hapticsEnabled ? 'Enabled' : 'Disabled'}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={onToggleMuted}
              className={`flex min-h-[84px] flex-col justify-between rounded-2xl p-4 text-left transition-colors cursor-pointer ${
                muted
                  ? 'bg-rose-600 text-white'
                  : 'border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800'
              }`}
            >
              {muted ? (
                <VolumeX className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Volume2 className="h-5 w-5" aria-hidden="true" />
              )}
              <div>
                <p className="text-xs font-semibold">Silent Mode</p>
                <p className={`text-[11px] ${muted ? 'text-rose-100' : 'text-zinc-500 dark:text-zinc-400'}`}>
                  {muted ? 'Muted' : 'Sound On'}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              className={`flex min-h-[84px] flex-col justify-between rounded-2xl p-4 text-left transition-colors cursor-pointer ${
                isFullscreen
                  ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                  : 'border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800'
              }`}
            >
              <Maximize2 className="h-5 w-5" aria-hidden="true" />
              <div>
                <p className="text-xs font-semibold">Fullscreen</p>
                <p className={`text-[11px] ${isFullscreen ? 'text-zinc-300 dark:text-zinc-600' : 'text-zinc-500 dark:text-zinc-400'}`}>
                  {isFullscreen ? 'Active' : 'Standard'}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('device')}
              className="flex min-h-[84px] flex-col justify-between rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 text-left text-zinc-800 dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <Smartphone className="h-5 w-5" aria-hidden="true" />
              <div>
                <p className="text-xs font-semibold">Phone Audit</p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Sensor & PWA check</p>
              </div>
            </button>
          </div>

          {/* Action Button Remapper */}
          <div className="border-t border-zinc-100 dark:border-zinc-800 pt-5">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Customize Action Button
            </h3>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              Choose what happens when you tap the primary Action Button
            </p>
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
              {ACTION_BUTTON_OPTIONS.map((opt) => {
                const selected = opt.id === actionTarget;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onChangeActionTarget(opt.id);
                      triggerHaptic(hapticsEnabled, 10);
                    }}
                    className={`flex min-h-[48px] items-center justify-between rounded-xl px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                        : 'border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-semibold">{opt.label}</p>
                      <p className={`text-[11px] ${selected ? 'text-zinc-300 dark:text-zinc-600' : 'text-zinc-500 dark:text-zinc-400'}`}>
                        {opt.hint}
                      </p>
                    </div>
                    {opt.id === 'timer' ? (
                      <Timer className="h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : opt.id === 'level' ? (
                      <Compass className="h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Spirit Level & Gyroscope Horizon */}
        <div
          id="spirit-level-card"
          className="lg:col-span-5 rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                Gyroscope Spirit Level
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {liveSensorActive
                  ? 'Streaming live phone orientation sensors'
                  : 'Test tilt horizon with phone motion or calibration slider'}
              </p>
            </div>
            <span
              className={`font-mono-tabular text-lg font-bold ${
                isLevel ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-900 dark:text-white'
              }`}
            >
              {rollDeg.toFixed(1)}°
            </span>
          </div>

          <div className="relative flex h-44 items-center justify-center overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-950">
            <div className="absolute inset-x-8 h-px bg-zinc-700" />
            <div className="absolute inset-y-8 w-px bg-zinc-700" />
            <div
              className={`h-1 w-44 rounded-full transition-transform duration-100 ${
                isLevel ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
              style={{ transform: `rotate(${rollDeg}deg)` }}
            />
            <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between font-mono-tabular text-[11px] text-zinc-400">
              <span>Roll {rollDeg.toFixed(1)}°</span>
              <span>{isLevel ? 'Level Aligned' : 'Tilt Detected'}</span>
              <span>Pitch {pitchDeg.toFixed(1)}°</span>
            </div>
          </div>

          {needsOrientationPermission && (
            <button
              type="button"
              onClick={onRequestOrientationPermission}
              className="w-full min-h-[44px] rounded-xl bg-zinc-900 dark:bg-zinc-100 text-xs font-semibold text-white dark:text-zinc-900 cursor-pointer"
            >
              Enable Motion Sensors
            </button>
          )}

          {!liveSensorActive && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="manual-tilt-slider" className="text-zinc-600 dark:text-zinc-400">
                  Desktop Tilt Test
                </label>
                <button
                  type="button"
                  onClick={() => onManualRollChange(0)}
                  className="text-xs font-medium text-[var(--pm-accent)] hover:underline cursor-pointer"
                >
                  Zero 0°
                </button>
              </div>
              <input
                id="manual-tilt-slider"
                type="range"
                min={-30}
                max={30}
                step={0.5}
                value={rollDeg}
                onChange={(e) => onManualRollChange(parseFloat(e.target.value))}
                className="w-full accent-[var(--pm-accent)] cursor-pointer"
              />
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
