import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Compass, Mic, Smartphone, X } from 'lucide-react';
import { DynamicIslandBar } from './components/DynamicIslandBar';
import { ProCameraStudio, CapturedMedia } from './components/ProCameraStudio';
import { AudioAndTimerStudio, VoiceMemoItem } from './components/AudioAndTimerStudio';
import { HomeStandByHub } from './components/HomeStandByHub';
import { DeviceCapabilityPanel } from './components/DeviceCapabilityPanel';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import {
  triggerHaptic,
  useBatteryTelemetry,
  useTiltSensor,
  useWakeLock,
} from './hooks/useDeviceHardware';
import { AmbientSceneId, studioAudio } from './utils/audioEngine';
import { deleteCaptureFromDb, loadCapturesFromDb } from './utils/mediaStore';
import {
  ActionButtonTarget,
  FinishId,
  getFinishConfig,
  StudioTab,
} from './utils/studioState';

const STORAGE_FINISH = 'promax18_finish';
const STORAGE_ACTION = 'promax18_action';
const STORAGE_HAPTICS = 'promax18_haptics';
const STORAGE_MUTED = 'promax18_muted';

export default function App() {
  const [activeTab, setActiveTab] = useState<StudioTab>('home');

  const [finish, setFinish] = useState<FinishId>(() => {
    const saved = localStorage.getItem(STORAGE_FINISH) as FinishId | null;
    return saved && ['black', 'silver', 'glacier', 'burgundy'].includes(saved) ? saved : 'black';
  });

  const [actionTarget, setActionTarget] = useState<ActionButtonTarget>(() => {
    const saved = localStorage.getItem(STORAGE_ACTION) as ActionButtonTarget | null;
    return saved && ['camera', 'flashlight', 'voice-memo', 'timer', 'level'].includes(saved)
      ? saved
      : 'camera';
  });

  const [hapticsEnabled, setHapticsEnabled] = useState<boolean>(() => {
    return localStorage.getItem(STORAGE_HAPTICS) !== 'false';
  });

  const [muted, setMuted] = useState<boolean>(() => {
    return localStorage.getItem(STORAGE_MUTED) === 'true';
  });

  const [flashlightOn, setFlashlightOn] = useState(false);

  // Focus Timer (synced with Dynamic Island)
  const [timerPresetSec, setTimerPresetSec] = useState(25 * 60);
  const [timerSeconds, setTimerSeconds] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);

  // Ambient Soundscapes
  const [ambientScene, setAmbientScene] = useState<AmbientSceneId>('off');
  const [ambientVolume, setAmbientVolume] = useState(0.25);

  // Voice Memo Recorder (synced with Dynamic Island)
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [voiceElapsedSec, setVoiceElapsedSec] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceMemos, setVoiceMemos] = useState<VoiceMemoItem[]>([]);
  const [analyserNode, setAnalyserNode] = useState<AnalyserNode | null>(null);
  const voiceRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceStreamRef = useRef<MediaStream | null>(null);
  const voiceAudioCtxRef = useRef<AudioContext | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const voiceElapsedRef = useRef<number>(0);

  // Camera Gallery (persisted in IndexedDB)
  const [captures, setCaptures] = useState<CapturedMedia[]>([]);

  useEffect(() => {
    let active = true;
    loadCapturesFromDb().then((records) => {
      if (!active || !records.length) return;
      setCaptures(
        records.map((r) => ({
          id: r.id,
          kind: r.kind,
          url: URL.createObjectURL(r.blob),
          blob: r.blob,
          mimeType: r.mimeType,
          extension: r.extension,
          aperture: r.aperture,
          focalLabel: r.focalLabel,
          styleName: r.styleName,
          createdAt: r.createdAt,
        }))
      );
    });
    return () => {
      active = false;
    };
  }, []);

  // Device Hardware Hooks
  const battery = useBatteryTelemetry();
  const wakeLock = useWakeLock();
  const tilt = useTiltSensor();

  // Sync Finish Theme Class & Meta Theme Color
  useEffect(() => {
    localStorage.setItem(STORAGE_FINISH, finish);
    const cfg = getFinishConfig(finish);
    const root = document.documentElement;
    root.classList.remove('finish-black', 'finish-silver', 'finish-glacier', 'finish-burgundy', 'dark');
    root.classList.add(`finish-${finish}`);
    if (cfg.isDark) {
      root.classList.add('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', cfg.isDark ? '#0b0c10' : '#f4f5f7');
    }
  }, [finish]);

  useEffect(() => {
    localStorage.setItem(STORAGE_ACTION, actionTarget);
  }, [actionTarget]);

  useEffect(() => {
    localStorage.setItem(STORAGE_HAPTICS, String(hapticsEnabled));
  }, [hapticsEnabled]);

  useEffect(() => {
    localStorage.setItem(STORAGE_MUTED, String(muted));
  }, [muted]);

  // Focus Timer Countdown Interval
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerSeconds((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          studioAudio.playTimerChime(muted);
          triggerHaptic(hapticsEnabled, [120, 60, 120]);
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            new Notification('ProMax 18 Focus Timer', {
              body: 'Your focus session is complete.',
            });
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [hapticsEnabled, muted, timerRunning]);

  // Voice Memo Elapsed Counter
  useEffect(() => {
    if (!isRecordingVoice) {
      setVoiceElapsedSec(0);
      voiceElapsedRef.current = 0;
      return;
    }
    const id = window.setInterval(() => {
      setVoiceElapsedSec((prev) => {
        const next = prev + 1;
        voiceElapsedRef.current = next;
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRecordingVoice]);

  const stopVoiceRecording = useCallback(() => {
    if (voiceRecorderRef.current && voiceRecorderRef.current.state !== 'inactive') {
      voiceRecorderRef.current.stop();
    }
    if (voiceStreamRef.current) {
      voiceStreamRef.current.getTracks().forEach((t) => t.stop());
      voiceStreamRef.current = null;
    }
    if (voiceAudioCtxRef.current) {
      voiceAudioCtxRef.current.close().catch(() => {});
      voiceAudioCtxRef.current = null;
    }
    setAnalyserNode(null);
    setIsRecordingVoice(false);
    triggerHaptic(hapticsEnabled, 18);
  }, [hapticsEnabled]);

  const startVoiceRecording = useCallback(async () => {
    setVoiceError(null);
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      setVoiceError('Microphone capture is not available in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      voiceStreamRef.current = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const audioCtx = new AudioCtx();
        voiceAudioCtxRef.current = audioCtx;
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 128;
        source.connect(analyser);
        setAnalyserNode(analyser);
      }

      const recorder = new MediaRecorder(stream);
      voiceChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) voiceChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(voiceChunksRef.current, { type: 'audio/webm' });
        const url = URL.createObjectURL(blob);
        const durationSec = Math.max(1, voiceElapsedRef.current);
        setVoiceMemos((prev) => [
          {
            id: `memo-${Date.now()}`,
            title: `Voice Memo ${prev.length + 1}`,
            url,
            durationSec,
            createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
          ...prev,
        ]);
      };

      recorder.start();
      voiceRecorderRef.current = recorder;
      setIsRecordingVoice(true);
      triggerHaptic(hapticsEnabled, 22);
    } catch {
      setVoiceError('Microphone access denied. Allow mic permission in browser settings to record.');
    }
  }, [hapticsEnabled]);

  const handleSelectAmbientScene = (id: AmbientSceneId) => {
    setAmbientScene(id);
    if (id === 'off') {
      studioAudio.stopAmbient();
    } else {
      studioAudio.startAmbient(id, ambientVolume);
    }
  };

  const handleChangeAmbientVolume = (vol: number) => {
    setAmbientVolume(vol);
    studioAudio.setAmbientVolume(vol);
  };

  const handleTriggerActionButton = () => {
    triggerHaptic(hapticsEnabled, [18, 25, 18]);
    switch (actionTarget) {
      case 'camera':
        setActiveTab('camera');
        break;
      case 'flashlight':
        setFlashlightOn((f) => !f);
        break;
      case 'voice-memo':
        setActiveTab('audio');
        if (isRecordingVoice) {
          stopVoiceRecording();
        } else {
          startVoiceRecording();
        }
        break;
      case 'timer':
        setTimerRunning((r) => !r);
        break;
      case 'level':
        setActiveTab('home');
        window.setTimeout(() => {
          document.getElementById('spirit-level-card')?.scrollIntoView({ behavior: 'smooth' });
        }, 50);
        break;
    }
  };

  const navItems: { id: StudioTab; label: string; icon: React.ReactNode }[] = [
    { id: 'home', label: 'Home', icon: <Compass className="h-5 w-5" aria-hidden="true" /> },
    { id: 'camera', label: 'Camera', icon: <Camera className="h-5 w-5" aria-hidden="true" /> },
    { id: 'audio', label: 'Audio', icon: <Mic className="h-5 w-5" aria-hidden="true" /> },
    { id: 'device', label: 'Device', icon: <Smartphone className="h-5 w-5" aria-hidden="true" /> },
  ];

  return (
    <div className="min-h-dvh flex flex-col">
      {activeTab === 'camera' ? (
        <ProCameraStudio
          hapticsEnabled={hapticsEnabled}
          muted={muted}
          rollDeg={tilt.rollDeg}
          captures={captures}
          onAddCapture={(item) => setCaptures((prev) => [item, ...prev])}
          onDeleteCapture={(id) => {
            deleteCaptureFromDb(id);
            setCaptures((prev) => prev.filter((c) => c.id !== id));
          }}
          onExitCamera={() => {
            if (document.fullscreenElement && document.exitFullscreen) {
              document.exitFullscreen().catch(() => {});
            }
            setActiveTab('home');
          }}
        />
      ) : (
        <>
          {/* Three-Zone Top Bar */}
          <header className="sticky top-0 z-30 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white/85 dark:bg-zinc-950/85 backdrop-blur-md pt-safe">
            <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6">
              <a
                href="#top"
                onClick={(e) => {
                  e.preventDefault();
                  setActiveTab('home');
                }}
                className="text-lg font-bold tracking-tight text-zinc-900 dark:text-white whitespace-nowrap shrink-0"
              >
                ProMax 18
              </a>

              <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-6">
                {navItems.map((item) => {
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 ${
                        active
                          ? 'text-zinc-900 dark:text-white border-b-2 border-[var(--pm-accent)]'
                          : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </nav>

              <div className="flex items-center shrink-0">
                <PWAInstallButton compact />
              </div>
            </div>
          </header>

          {/* Main Content */}
          <main id="top" className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 pt-5 pb-24 lg:pb-12 space-y-6">
            <DynamicIslandBar
              timerSeconds={timerSeconds}
              timerRunning={timerRunning}
              onToggleTimer={() => {
                if (timerSeconds === 0) setTimerSeconds(timerPresetSec);
                setTimerRunning((r) => !r);
              }}
              onResetTimer={() => {
                setTimerRunning(false);
                setTimerSeconds(timerPresetSec);
              }}
              isRecordingVoice={isRecordingVoice}
              voiceElapsedSec={voiceElapsedSec}
              onStopVoice={stopVoiceRecording}
              ambientScene={ambientScene}
              onStopAmbient={() => handleSelectAmbientScene('off')}
              battery={battery}
              flashlightOn={flashlightOn}
              onToggleFlashlight={() => setFlashlightOn((f) => !f)}
              onOpenCamera={() => setActiveTab('camera')}
            />

            {activeTab === 'home' && (
              <HomeStandByHub
                finish={finish}
                onChangeFinish={setFinish}
                actionTarget={actionTarget}
                onChangeActionTarget={setActionTarget}
                onTriggerActionButton={handleTriggerActionButton}
                wakeLockSupported={wakeLock.supported}
                wakeLockActive={wakeLock.isActive}
                onToggleWakeLock={wakeLock.toggleWakeLock}
                flashlightOn={flashlightOn}
                onToggleFlashlight={() => setFlashlightOn((f) => !f)}
                hapticsEnabled={hapticsEnabled}
                onToggleHaptics={() => {
                  const next = !hapticsEnabled;
                  setHapticsEnabled(next);
                  if (next) triggerHaptic(true, 20);
                }}
                muted={muted}
                onToggleMuted={() => setMuted((m) => !m)}
                battery={battery}
                rollDeg={tilt.rollDeg}
                pitchDeg={tilt.pitchDeg}
                liveSensorActive={tilt.liveSensorActive}
                needsOrientationPermission={tilt.needsPermission}
                onRequestOrientationPermission={tilt.requestOrientationPermission}
                onManualRollChange={tilt.setManualRoll}
                onNavigateTab={(tab) => setActiveTab(tab)}
              />
            )}

            {activeTab === 'audio' && (
              <AudioAndTimerStudio
                hapticsEnabled={hapticsEnabled}
                timerSeconds={timerSeconds}
                timerRunning={timerRunning}
                onSelectPresetMinutes={(mins) => {
                  setTimerRunning(false);
                  setTimerPresetSec(mins * 60);
                  setTimerSeconds(mins * 60);
                }}
                onToggleTimer={() => {
                  if (timerSeconds === 0) setTimerSeconds(timerPresetSec);
                  setTimerRunning((r) => !r);
                }}
                onResetTimer={() => {
                  setTimerRunning(false);
                  setTimerSeconds(timerPresetSec);
                }}
                ambientScene={ambientScene}
                onSelectAmbientScene={handleSelectAmbientScene}
                ambientVolume={ambientVolume}
                onChangeAmbientVolume={handleChangeAmbientVolume}
                isRecordingVoice={isRecordingVoice}
                voiceElapsedSec={voiceElapsedSec}
                voiceError={voiceError}
                onStartVoiceRecording={startVoiceRecording}
                onStopVoiceRecording={stopVoiceRecording}
                voiceMemos={voiceMemos}
                onDeleteMemo={(id) =>
                  setVoiceMemos((prev) => prev.filter((m) => m.id !== id))
                }
                analyserNode={analyserNode}
              />
            )}

            {activeTab === 'device' && (
              <DeviceCapabilityPanel
                wakeLockSupported={wakeLock.supported}
                batterySupported={battery.supported}
                liveOrientationActive={tilt.liveSensorActive}
              />
            )}
          </main>

          {/* Mobile Bottom Tab Navigation (<= 64px, keeping combined sticky height under 15%) */}
          <nav
            aria-label="Mobile bottom navigation"
            className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-zinc-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md pb-safe"
          >
            <div className="grid grid-cols-4 h-16 items-center">
              {navItems.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      triggerHaptic(hapticsEnabled, 8);
                    }}
                    className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 cursor-pointer ${
                      active
                        ? 'text-[var(--pm-accent)] font-semibold'
                        : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    {item.icon}
                    <span className="text-[11px] tracking-tight">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        </>
      )}

      {/* Full-Screen Screen Flashlight Overlay */}
      {flashlightOn && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Screen Flashlight Active"
          className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-white p-8 text-zinc-900"
        >
          <p className="text-sm font-semibold">Screen Torch Active</p>
          <button
            type="button"
            onClick={() => setFlashlightOn(false)}
            className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl bg-zinc-900 px-6 py-3 text-sm font-semibold text-white shadow-lg cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
            <span>Turn Off Torch</span>
          </button>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
