import { AudioOutputMode, GmInstrumentId } from '../types';

export interface GmInstrumentInfo {
  id: GmInstrumentId;
  name: string;
  program: number; // GM 0-indexed Program Change number
}

export const GM_INSTRUMENTS: GmInstrumentInfo[] = [
  { id: 'piano', name: 'Пианино', program: 0 },
  { id: 'accordion', name: 'Аккордеон', program: 21 },
  { id: 'celesta', name: 'Челеста', program: 8 },
];

const GM_PROGRAM_BY_ID: Record<GmInstrumentId, number> = {
  piano: 0,
  celesta: 8,
  accordion: 21,
};

/**
 * Dual audio engine:
 * 1) Built-in warm Web Audio API piano synthesizer (zero external samples).
 * 2) Windows / Web MIDI GM output (e.g. Microsoft GS Wavetable Synth) with Program Change.
 */
class PianoAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeVoices = new Map<number, { stop: () => void }>();
  private gmTimers = new Map<number, number>();
  private volume = 0.72;
  private enabled = true;
  private outputMode: AudioOutputMode = 'synth';
  private gmInstrument: GmInstrumentId = 'piano';
  private midiOutput: MIDIOutput | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.enabled ? this.volume : 0;

      // Soft compressor so chords stay lush and never clip
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      comp.attack.value = 0.005;
      comp.release.value = 0.15;

      this.masterGain.connect(comp);
      comp.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  public unlock(): void {
    if (this.outputMode === 'synth' || !this.midiOutput) {
      this.ensureContext();
    }
  }

  public setOutputConfig(
    mode: AudioOutputMode,
    gmInstrument: GmInstrumentId,
    midiOutput: MIDIOutput | null
  ): void {
    const modeChanged = this.outputMode !== mode || this.midiOutput !== midiOutput;
    if (modeChanged) {
      this.stopAll();
    }
    this.outputMode = mode;
    this.gmInstrument = gmInstrument;
    this.midiOutput = midiOutput;

    if (mode === 'gm' && midiOutput) {
      this.sendGmProgramChange(GM_PROGRAM_BY_ID[gmInstrument]);
    }
  }

  private sendGmProgramChange(program: number): void {
    if (!this.midiOutput) return;
    try {
      this.midiOutput.send([0xc0, Math.max(0, Math.min(127, program))]);
    } catch {
      // Ignore transient MIDI port errors
    }
  }

  private isUsingGm(): boolean {
    return this.outputMode === 'gm' && this.midiOutput !== null;
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.enabled ? this.volume : 0, this.ctx.currentTime, 0.02);
    }
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.stopAll();
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.enabled ? this.volume : 0, this.ctx.currentTime, 0.02);
    }
  }

  private midiToFreq(midi: number): number {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  public noteOn(midi: number, velocity = 0.8, autoStopAfterSec?: number): void {
    if (!this.enabled) return;

    const safeMidi = Math.max(0, Math.min(127, Math.round(midi)));
    const vel = Math.max(0.15, Math.min(1, velocity));

    if (this.isUsingGm() && this.midiOutput) {
      this.noteOff(safeMidi);
      const midiVel = Math.max(12, Math.min(127, Math.round(vel * this.volume * 127)));
      let sent = false;
      try {
        this.midiOutput.send([0x90, safeMidi, midiVel]);
        sent = true;
      } catch {
        sent = false;
      }
      if (sent) {
        if (typeof autoStopAfterSec === 'number' && autoStopAfterSec > 0) {
          const timer = window.setTimeout(() => {
            this.gmTimers.delete(safeMidi);
            this.noteOff(safeMidi);
          }, Math.max(120, autoStopAfterSec * 1000));
          this.gmTimers.set(safeMidi, timer);
        }
        return;
      }
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    this.noteOff(safeMidi);

    const now = ctx.currentTime;
    const freq = this.midiToFreq(safeMidi);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.32 * vel, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.14 * vel, now + 0.25);
    env.gain.exponentialRampToValueAtTime(0.0008, now + 2.8);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(7200, 1400 + vel * 2800 + (safeMidi - 48) * 55), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 2.2), now + 1.8);

    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, now);
    osc2.detune.value = 1.8;

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = 0.22;

    const osc3 = ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 0.5, now);
    const osc3Gain = ctx.createGain();
    osc3Gain.gain.value = safeMidi >= 60 ? 0.08 : 0.14;

    osc1.connect(filter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(filter);
    osc3.connect(osc3Gain);
    osc3Gain.connect(filter);

    filter.connect(env);
    env.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    osc3.start(now);

    let stopped = false;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      const t = ctx.currentTime;
      env.gain.cancelScheduledValues(t);
      env.gain.setValueAtTime(Math.max(0.0001, env.gain.value), t);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      const end = t + 0.22;
      try {
        osc1.stop(end);
        osc2.stop(end);
        osc3.stop(end);
      } catch {
        // already stopped
      }
      if (this.activeVoices.get(safeMidi)?.stop === stop) {
        this.activeVoices.delete(safeMidi);
      }
    };

    this.activeVoices.set(safeMidi, { stop });

    if (typeof autoStopAfterSec === 'number' && autoStopAfterSec > 0) {
      window.setTimeout(stop, Math.max(120, autoStopAfterSec * 1000));
    }
  }

  public noteOff(midi: number): void {
    const safeMidi = Math.max(0, Math.min(127, Math.round(midi)));
    const gmTimer = this.gmTimers.get(safeMidi);
    if (gmTimer !== undefined) {
      window.clearTimeout(gmTimer);
      this.gmTimers.delete(safeMidi);
    }
    if (this.midiOutput) {
      try {
        this.midiOutput.send([0x80, safeMidi, 0]);
      } catch {
        // ignore
      }
    }
    const voice = this.activeVoices.get(safeMidi);
    if (voice) {
      voice.stop();
    }
  }

  public stopAll(): void {
    for (const timer of this.gmTimers.values()) {
      window.clearTimeout(timer);
    }
    this.gmTimers.clear();
    if (this.midiOutput) {
      try {
        this.midiOutput.send([0xb0, 123, 0]); // All Notes Off
      } catch {
        // ignore
      }
    }
    for (const voice of Array.from(this.activeVoices.values())) {
      voice.stop();
    }
  }

  public previewInstrument(): void {
    if (!this.enabled) return;
    if (this.isUsingGm()) {
      this.sendGmProgramChange(GM_PROGRAM_BY_ID[this.gmInstrument]);
    }
    const notes = [60, 64, 67, 72];
    notes.forEach((n, idx) => {
      window.setTimeout(() => this.noteOn(n, 0.72, 0.45), idx * 110);
    });
  }

  public playVictoryChime(): void {
    if (!this.enabled) return;
    const notes = [60, 64, 67, 72];
    notes.forEach((n, idx) => {
      window.setTimeout(() => this.noteOn(n, 0.55, 0.9), idx * 95);
    });
  }
}

export const pianoAudio = new PianoAudioEngine();
