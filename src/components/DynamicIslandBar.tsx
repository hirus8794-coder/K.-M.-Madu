import React, { useState } from 'react';
import {
  Battery,
  BatteryCharging,
  ChevronDown,
  ChevronUp,
  Flashlight,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Timer,
  Volume2,
} from 'lucide-react';
import { BatteryTelemetry } from '../hooks/useDeviceHardware';
import { AmbientSceneId, AMBIENT_SCENES } from '../utils/audioEngine';
import { formatCountdownSeconds } from '../utils/studioState';

interface DynamicIslandBarProps {
  timerSeconds: number;
  timerRunning: boolean;
  onToggleTimer: () => void;
  onResetTimer: () => void;
  isRecordingVoice: boolean;
  voiceElapsedSec: number;
  onStopVoice: () => void;
  ambientScene: AmbientSceneId;
  onStopAmbient: () => void;
  battery: BatteryTelemetry;
  flashlightOn: boolean;
  onToggleFlashlight: () => void;
  onOpenCamera: () => void;
}

export const DynamicIslandBar: React.FC<DynamicIslandBarProps> = ({
  timerSeconds,
  timerRunning,
  onToggleTimer,
  onResetTimer,
  isRecordingVoice,
  voiceElapsedSec,
  onStopVoice,
  ambientScene,
  onStopAmbient,
  battery,
  flashlightOn,
  onToggleFlashlight,
  onOpenCamera,
}) => {
  const [expanded, setExpanded] = useState(false);

  const activeAmbient = AMBIENT_SCENES.find((s) => s.id === ambientScene);

  let statusHeadline = 'Dynamic Island · Idle';
  let statusSub = battery.supported && battery.levelPercent !== null
    ? `${battery.levelPercent}% Battery${battery.charging ? ' · Charging' : ''}`
    : 'Tap to open live controls';

  if (isRecordingVoice) {
    statusHeadline = 'Recording Voice Memo';
    statusSub = formatCountdownSeconds(voiceElapsedSec);
  } else if (timerRunning) {
    statusHeadline = 'Focus Timer Active';
    statusSub = formatCountdownSeconds(timerSeconds);
  } else if (activeAmbient) {
    statusHeadline = activeAmbient.title;
    statusSub = 'Audio Playing';
  }

  return (
    <div className="mx-auto w-full max-w-2xl">
      <div className="rounded-3xl border border-zinc-800 bg-zinc-950 text-zinc-100 shadow-lg transition-all duration-200">
        <div className="flex items-center justify-between gap-3 px-4 py-2.5">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            aria-label="Toggle Dynamic Island live controls"
            className="flex min-h-[40px] flex-1 items-center justify-between gap-3 text-left cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-900 border border-zinc-800">
                {isRecordingVoice ? (
                  <Mic className="h-4 w-4 text-rose-400" aria-hidden="true" />
                ) : timerRunning ? (
                  <Timer className="h-4 w-4 text-sky-400" aria-hidden="true" />
                ) : activeAmbient ? (
                  <Volume2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                ) : battery.charging ? (
                  <BatteryCharging className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Battery className="h-4 w-4 text-zinc-300" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-white">{statusHeadline}</p>
                <p className="truncate font-mono-tabular text-[11px] text-zinc-400">{statusSub}</p>
              </div>
            </div>
            <span className="shrink-0 text-zinc-400">
              {expanded ? (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              )}
            </span>
          </button>

          {isRecordingVoice ? (
            <button
              type="button"
              onClick={onStopVoice}
              className="min-h-[36px] rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Stop Mic
            </button>
          ) : timerRunning ? (
            <button
              type="button"
              onClick={onToggleTimer}
              aria-label="Pause focus timer"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-800 text-white hover:bg-zinc-700 shrink-0 cursor-pointer"
            >
              <Pause className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : activeAmbient ? (
            <button
              type="button"
              onClick={onStopAmbient}
              className="min-h-[36px] rounded-xl bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-100 hover:bg-zinc-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Mute
            </button>
          ) : null}
        </div>

        {expanded && (
          <div className="border-t border-zinc-800/80 px-4 py-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="flex items-center justify-between rounded-xl bg-zinc-900/90 px-3 py-2.5">
              <div>
                <p className="text-[11px] text-zinc-400">Focus Timer</p>
                <p className="font-mono-tabular text-sm font-semibold text-white">
                  {formatCountdownSeconds(timerSeconds)}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onToggleTimer}
                  aria-label={timerRunning ? 'Pause timer' : 'Start timer'}
                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-zinc-800 text-white hover:bg-zinc-700 cursor-pointer"
                >
                  {timerRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={onResetTimer}
                  aria-label="Reset timer"
                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-zinc-800 text-zinc-300 hover:bg-zinc-700 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={onToggleFlashlight}
              className={`flex min-h-[44px] items-center justify-between rounded-xl px-3 py-2.5 text-left transition-colors cursor-pointer ${
                flashlightOn
                  ? 'bg-amber-400 text-zinc-950'
                  : 'bg-zinc-900/90 text-zinc-100 hover:bg-zinc-800'
              }`}
            >
              <div>
                <p className={`text-[11px] ${flashlightOn ? 'text-zinc-800' : 'text-zinc-400'}`}>
                  Torch / Screen Light
                </p>
                <p className="text-xs font-semibold">{flashlightOn ? 'Active' : 'Off'}</p>
              </div>
              <Flashlight className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => {
                setExpanded(false);
                onOpenCamera();
              }}
              className="flex min-h-[44px] items-center justify-between rounded-xl bg-zinc-900/90 px-3 py-2.5 text-left text-zinc-100 hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <div>
                <p className="text-[11px] text-zinc-400">Pro Fusion</p>
                <p className="text-xs font-semibold">Launch Camera</p>
              </div>
              <span className="font-mono-tabular text-xs text-zinc-400">48MP</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
