import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  Flag,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AMBIENT_SCENES,
  AmbientSceneId,
  studioAudio,
} from '../utils/audioEngine';
import { formatCountdownSeconds, formatStopwatchMs } from '../utils/studioState';
import { triggerHaptic } from '../hooks/useDeviceHardware';

export interface VoiceMemoItem {
  id: string;
  title: string;
  url: string;
  durationSec: number;
  createdAt: string;
}

interface AudioAndTimerStudioProps {
  hapticsEnabled: boolean;
  timerSeconds: number;
  timerRunning: boolean;
  onSelectPresetMinutes: (minutes: number) => void;
  onToggleTimer: () => void;
  onResetTimer: () => void;
  ambientScene: AmbientSceneId;
  onSelectAmbientScene: (id: AmbientSceneId) => void;
  ambientVolume: number;
  onChangeAmbientVolume: (vol: number) => void;
  isRecordingVoice: boolean;
  voiceElapsedSec: number;
  voiceError: string | null;
  onStartVoiceRecording: (analyser: AnalyserNode | null) => void;
  onStopVoiceRecording: () => void;
  voiceMemos: VoiceMemoItem[];
  onDeleteMemo: (id: string) => void;
  analyserNode: AnalyserNode | null;
}

export const AudioAndTimerStudio: React.FC<AudioAndTimerStudioProps> = ({
  hapticsEnabled,
  timerSeconds,
  timerRunning,
  onSelectPresetMinutes,
  onToggleTimer,
  onResetTimer,
  ambientScene,
  onSelectAmbientScene,
  ambientVolume,
  onChangeAmbientVolume,
  isRecordingVoice,
  voiceElapsedSec,
  voiceError,
  onStartVoiceRecording,
  onStopVoiceRecording,
  voiceMemos,
  onDeleteMemo,
  analyserNode,
}) => {
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Precision Stopwatch
  const [swRunning, setSwRunning] = useState(false);
  const [swMs, setSwMs] = useState(0);
  const [laps, setLaps] = useState<string[]>([]);
  const swStartRef = useRef<number>(0);

  useEffect(() => {
    if (!swRunning) return;
    swStartRef.current = performance.now() - swMs;
    const id = window.setInterval(() => {
      setSwMs(performance.now() - swStartRef.current);
    }, 50);
    return () => window.clearInterval(id);
  }, [swRunning]);

  // Real-time Microphone Spectrum Visualizer (animates only while recording)
  useEffect(() => {
    let rafId = 0;
    const drawWave = () => {
      const canvas = waveCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const barCount = 36;
      const gap = 4;
      const barW = (w - gap * (barCount - 1)) / barCount;

      if (isRecordingVoice && analyserNode) {
        const data = new Uint8Array(analyserNode.frequencyBinCount);
        analyserNode.getByteFrequencyData(data);
        for (let i = 0; i < barCount; i++) {
          const val = data[Math.floor((i / barCount) * data.length)] ?? 0;
          const barH = Math.max(6, (val / 255) * (h - 12));
          ctx.fillStyle = '#e11d48';
          ctx.fillRect(i * (barW + gap), (h - barH) / 2, barW, barH);
        }
        rafId = requestAnimationFrame(drawWave);
      } else {
        ctx.fillStyle = '#52525b';
        for (let i = 0; i < barCount; i++) {
          const idleH = 6;
          ctx.fillRect(i * (barW + gap), (h - idleH) / 2, barW, idleH);
        }
      }
    };

    drawWave();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [analyserNode, isRecordingVoice]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Voice Memos & Live Mic */}
      <div className="lg:col-span-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              Voice Memos Studio
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Real microphone capture with live waveform spectrum
            </p>
          </div>
          <span className="font-mono-tabular text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {formatCountdownSeconds(voiceElapsedSec)}
          </span>
        </div>

        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-950 p-4">
          <canvas
            ref={waveCanvasRef}
            width={520}
            height={88}
            data-testid="voice-waveform-canvas"
            className="h-20 w-full"
          />
        </div>

        {voiceError && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300">
            {voiceError}
          </div>
        )}

        <div className="flex items-center gap-3">
          {isRecordingVoice ? (
            <button
              type="button"
              onClick={onStopVoiceRecording}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-500 cursor-pointer"
            >
              <Square className="h-4 w-4" aria-hidden="true" />
              <span>Stop & Save Memo</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onStartVoiceRecording(null)}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--pm-accent)] px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90 cursor-pointer"
            >
              <Mic className="h-4 w-4" aria-hidden="true" />
              <span>Record Voice Memo</span>
            </button>
          )}
        </div>

        <div className="border-t border-zinc-100 dark:border-zinc-800 pt-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Saved Memos
            </h3>
            <span className="font-mono-tabular text-xs text-zinc-500 dark:text-zinc-400">
              {voiceMemos.length} {voiceMemos.length === 1 ? 'clip' : 'clips'}
            </span>
          </div>

          {voiceMemos.length === 0 ? (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Tap Record Voice Memo to capture audio directly on your phone microphone.
            </p>
          ) : (
            <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
              {voiceMemos.map((memo) => (
                <div
                  key={memo.id}
                  className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        {memo.title}
                      </p>
                      <p className="font-mono-tabular text-[11px] text-zinc-500 dark:text-zinc-400">
                        {formatCountdownSeconds(memo.durationSec)} · {memo.createdAt}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <a
                        href={memo.url}
                        download={`${memo.id}.webm`}
                        aria-label={`Download ${memo.title}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <Download className="h-4 w-4" aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        onClick={() => onDeleteMemo(memo.id)}
                        aria-label={`Delete ${memo.title}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <audio controls src={memo.url} className="w-full h-9" />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right Column: Focus Timer + Stopwatch + Spatial Ambient Audio */}
      <div className="lg:col-span-6 space-y-6">
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                Dynamic Island Focus Timer
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Continues ticking in the Dynamic Island across every tab
              </p>
            </div>
            <span className="font-mono-tabular text-3xl font-bold text-zinc-900 dark:text-white" data-testid="focus-timer-display">
              {formatCountdownSeconds(timerSeconds)}
            </span>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {[5, 15, 25, 45].map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() => {
                  onSelectPresetMinutes(mins);
                  triggerHaptic(hapticsEnabled, 10);
                }}
                className="min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 font-mono-tabular text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                {mins}m
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onToggleTimer}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 py-2.5 text-sm font-semibold text-white dark:text-zinc-900 hover:opacity-90 cursor-pointer"
            >
              {timerRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              <span>{timerRunning ? 'Pause Timer' : 'Start Timer'}</span>
            </button>
            <button
              type="button"
              onClick={onResetTimer}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 px-4 py-2.5 text-sm font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Spatial Ambient Soundscapes */}
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Focus Soundscapes
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Real-time Web Audio synthesis · Syncs with lockscreen MediaSession
              </p>
            </div>
            {ambientScene !== 'off' && (
              <button
                type="button"
                onClick={() => {
                  studioAudio.stopAmbient();
                  onSelectAmbientScene('off');
                }}
                aria-label="Stop ambient soundscape"
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer"
              >
                <VolumeX className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {AMBIENT_SCENES.map((scene) => {
              const active = ambientScene === scene.id;
              return (
                <button
                  key={scene.id}
                  type="button"
                  onClick={() => {
                    const next = active ? 'off' : scene.id;
                    onSelectAmbientScene(next);
                    triggerHaptic(hapticsEnabled, 12);
                  }}
                  className={`flex min-h-[56px] flex-col justify-between rounded-xl p-3 text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--pm-accent)] text-white'
                      : 'border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">{scene.title}</span>
                    <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </div>
                  <span className={`mt-1 text-[11px] ${active ? 'text-white/80' : 'text-zinc-500 dark:text-zinc-400'}`}>
                    {scene.subtitle}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 pt-1">
            <label htmlFor="ambient-volume" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Volume
            </label>
            <input
              id="ambient-volume"
              type="range"
              min={0.05}
              max={0.6}
              step={0.05}
              value={ambientVolume}
              onChange={(e) => onChangeAmbientVolume(parseFloat(e.target.value))}
              className="flex-1 accent-[var(--pm-accent)] cursor-pointer"
            />
            <span className="font-mono-tabular text-xs text-zinc-500 dark:text-zinc-400">
              {Math.round((ambientVolume / 0.6) * 100)}%
            </span>
          </div>
        </div>

        {/* Precision Stopwatch */}
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Precision Stopwatch
            </h3>
            <span className="font-mono-tabular text-2xl font-bold text-zinc-900 dark:text-white">
              {formatStopwatchMs(swMs)}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSwRunning((r) => !r)}
              className="min-h-[42px] flex-1 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 py-2 text-xs font-semibold text-white dark:text-zinc-900 cursor-pointer"
            >
              {swRunning ? 'Stop' : 'Start'}
            </button>
            <button
              type="button"
              onClick={() => setLaps((prev) => [formatStopwatchMs(swMs), ...prev].slice(0, 6))}
              disabled={!swRunning && swMs === 0}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 px-4 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 disabled:opacity-40 cursor-pointer"
            >
              <Flag className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Lap</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSwRunning(false);
                setSwMs(0);
                setLaps([]);
              }}
              className="min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-800 px-4 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer"
            >
              Clear
            </button>
          </div>
          {laps.length > 0 && (
            <div className="flex flex-wrap gap-3 border-t border-zinc-100 dark:border-zinc-800 pt-3 font-mono-tabular text-xs text-zinc-600 dark:text-zinc-400">
              {laps.map((lap, idx) => (
                <span key={`${lap}-${idx}`}>
                  Lap {laps.length - idx}: {lap}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
