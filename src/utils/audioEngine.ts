export type AmbientSceneId = 'off' | 'rain' | 'warm-tone' | 'cafe-hum';

export interface AmbientScene {
  id: AmbientSceneId;
  title: string;
  subtitle: string;
}

export const AMBIENT_SCENES: AmbientScene[] = [
  { id: 'rain', title: 'Rainfall Filter', subtitle: 'Soft pink-noise rainfall ambience' },
  { id: 'warm-tone', title: 'Warm 432Hz Drone', subtitle: 'Gentle harmonic focus sine pad' },
  { id: 'cafe-hum', title: 'Deep Brown Noise', subtitle: 'Low-frequency acoustic masking' },
];

class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private activeSource: AudioNode | null = null;
  private activeGain: GainNode | null = null;
  private extraOsc: OscillatorNode | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playShutterClick(muted: boolean) {
    if (muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1100, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.045);

    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  playTimerChime(muted: boolean) {
    if (muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.linearRampToValueAtTime(0.16, now + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.6);
    });
  }

  stopAmbient() {
    if (this.activeSource) {
      try {
        if ('stop' in this.activeSource && typeof (this.activeSource as AudioBufferSourceNode).stop === 'function') {
          (this.activeSource as AudioBufferSourceNode).stop();
        }
        this.activeSource.disconnect();
      } catch {
        // Ignore already stopped
      }
      this.activeSource = null;
    }
    if (this.extraOsc) {
      try {
        this.extraOsc.stop();
        this.extraOsc.disconnect();
      } catch {
        // Ignore
      }
      this.extraOsc = null;
    }
    if (this.activeGain) {
      this.activeGain.disconnect();
      this.activeGain = null;
    }
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      try {
        navigator.mediaSession.playbackState = 'paused';
      } catch {
        // Ignore
      }
    }
  }

  startAmbient(sceneId: AmbientSceneId, volume = 0.25) {
    this.stopAmbient();
    if (sceneId === 'off') return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const masterGain = ctx.createGain();
    masterGain.gain.value = Math.max(0.02, Math.min(0.6, volume));
    masterGain.connect(ctx.destination);
    this.activeGain = masterGain;

    if (sceneId === 'warm-tone') {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.value = 216;
      osc2.type = 'sine';
      osc2.frequency.value = 432;
      const subGain = ctx.createGain();
      subGain.gain.value = 0.35;
      osc1.connect(masterGain);
      osc2.connect(subGain);
      subGain.connect(masterGain);
      osc1.start();
      osc2.start();
      this.activeSource = osc1;
      this.extraOsc = osc2;
    } else {
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        if (sceneId === 'cafe-hum') {
          lastOut = (lastOut + 0.02 * white) / 1.02;
          output[i] = lastOut * 2.4;
        } else {
          lastOut = (lastOut + 0.08 * white) / 1.08;
          output[i] = lastOut * 1.4;
        }
      }
      const whiteNoise = ctx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;
      whiteNoise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = sceneId === 'cafe-hum' ? 420 : 1450;

      whiteNoise.connect(filter);
      filter.connect(masterGain);
      whiteNoise.start();
      this.activeSource = whiteNoise;
    }

    const sceneMeta = AMBIENT_SCENES.find((s) => s.id === sceneId);
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator && sceneMeta) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: sceneMeta.title,
          artist: 'ProMax 18 Audio Studio',
          album: 'Spatial Focus',
        });
        navigator.mediaSession.playbackState = 'playing';
      } catch {
        // Ignore unsupported MediaMetadata environments
      }
    }
  }

  setAmbientVolume(volume: number) {
    if (this.activeGain) {
      this.activeGain.gain.value = Math.max(0.02, Math.min(0.6, volume));
    }
  }
}

export const studioAudio = new StudioAudioEngine();
