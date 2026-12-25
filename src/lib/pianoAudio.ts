import { AudioOutputMode, GmInstrumentId } from '../types';
import { MidiOutputInfo } from './webMidi';

export interface GmInstrumentInfo {
  id: GmInstrumentId;
  name: string;
  program: number; // GM 0-indexed Program Change number
}

export const GM_INSTRUMENTS: GmInstrumentInfo[] = [
  { id: 'piano', name: 'Пианино', program: 0 },
  { id: 'celesta', name: 'Челеста', program: 8 },
  { id: 'organ', name: 'Орган', program: 19 },
];

const GM_PROGRAM_BY_ID: Record<GmInstrumentId, number> = {
  piano: 0,
  celesta: 8,
  organ: 19,
};

const MAX_POLYPHONY = 20;

interface SynthVoice {
  id: number;
  midi: number;
  release: (soft?: boolean) => void;
}

/**
 * Dual audio engine:
 * 1) Built-in click-free Web Audio API synthesizer (Piano / Celesta / Organ).
 * 2) Native Windows WinMM / Web MIDI GM output (matching PolyMeilex/Neothesia's midir approach):
 *    - Explicitly opens output port before sending
 *    - Tracks active GM notes so stopAll() sends explicit NoteOff per note
 *    - Sends Channel Volume / Expression / Program Change on channel 0 reliably
 */
class PianoAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private nextVoiceId = 1;
  private voices: SynthVoice[] = [];
  private activeGmNotes = new Set<number>();
  private gmTimers = new Map<number, number>();
  private volume = 0.72;
  private enabled = true;
  private outputMode: AudioOutputMode = 'synth';
  private gmInstrument: GmInstrumentId = 'piano';
  private midiOutput: MidiOutputInfo | null = null;
  private gmOpened = false;
  private gmOpenSeq = 0;
  private gmProgramDirty = true;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.enabled ? this.volume * 0.78 : 0;

      // Gentle headroom limiter/compressor so thick chords stay clean without pumping or clicks
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -8;
      comp.knee.value = 26;
      comp.ratio.value = 2.5;
      comp.attack.value = 0.014;
      comp.release.value = 0.28;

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
    midiOutput: MidiOutputInfo | null
  ): void {
    const prevId = this.midiOutput?.id ?? null;
    const nextId = midiOutput?.id ?? null;
    const portChanged = this.outputMode !== mode || prevId !== nextId;
    const instChanged = this.gmInstrument !== gmInstrument;

    if (portChanged) {
      this.stopAll();
      this.gmOpened = false;
      this.gmProgramDirty = true;
    } else if (instChanged) {
      this.gmProgramDirty = true;
    }

    this.outputMode = mode;
    this.gmInstrument = gmInstrument;
    this.midiOutput = midiOutput;

    if (mode !== 'gm' || !midiOutput) {
      this.gmOpenSeq++;
      return;
    }

    if (portChanged || !this.gmOpened) {
      const seq = ++this.gmOpenSeq;
      const targetOutput = midiOutput;
      void targetOutput.open().then((ok) => {
        if (seq !== this.gmOpenSeq) return;
        this.gmOpened = ok;
        if (ok) {
          this.initGmChannel();
        }
      });
    } else if (instChanged && this.gmOpened) {
      this.sendGmProgramChange(GM_PROGRAM_BY_ID[gmInstrument]);
    }
  }

  private initGmChannel(): void {
    if (!this.midiOutput || !this.gmOpened) return;
    // Ensure audible defaults on channel 0 (some Windows drivers/synths keep stale CC values)
    this.midiOutput.send([0xb0, 7, 118]); // Main Volume
    this.midiOutput.send([0xb0, 10, 64]); // Pan Center
    this.midiOutput.send([0xb0, 11, 127]); // Expression
    this.sendGmProgramChange(GM_PROGRAM_BY_ID[this.gmInstrument]);
  }

  private sendGmProgramChange(program: number): void {
    if (!this.midiOutput || !this.gmOpened) return;
    const safeProgram = Math.max(0, Math.min(127, program));
    if (this.midiOutput.send([0xc0, safeProgram])) {
      this.gmProgramDirty = false;
    }
  }

  private isUsingGm(): boolean {
    return this.outputMode === 'gm' && this.midiOutput !== null && this.gmOpened;
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.enabled ? this.volume * 0.78 : 0,
        this.ctx.currentTime,
        0.025
      );
    }
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.stopAll();
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.enabled ? this.volume * 0.78 : 0,
        this.ctx.currentTime,
        0.025
      );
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
      if (this.gmProgramDirty) {
        this.sendGmProgramChange(GM_PROGRAM_BY_ID[this.gmInstrument]);
      }
      // Only send NoteOff first if this exact note is currently held (like Neothesia)
      if (this.activeGmNotes.has(safeMidi)) {
        this.midiOutput.send([0x80, safeMidi, 0]);
        this.activeGmNotes.delete(safeMidi);
      }
      const prevTimer = this.gmTimers.get(safeMidi);
      if (prevTimer !== undefined) {
        window.clearTimeout(prevTimer);
        this.gmTimers.delete(safeMidi);
      }

      const midiVel = Math.max(16, Math.min(127, Math.round(vel * this.volume * 127)));
      const sent = this.midiOutput.send([0x90, safeMidi, midiVel]);
      if (sent) {
        this.activeGmNotes.add(safeMidi);
        if (typeof autoStopAfterSec === 'number' && autoStopAfterSec > 0) {
          const timer = window.setTimeout(() => {
            this.gmTimers.delete(safeMidi);
            if (this.midiOutput && this.activeGmNotes.has(safeMidi)) {
              this.midiOutput.send([0x80, safeMidi, 0]);
              this.activeGmNotes.delete(safeMidi);
            }
          }, Math.max(120, autoStopAfterSec * 1000));
          this.gmTimers.set(safeMidi, timer);
        }
        return;
      }
    }

    this.playSynthNote(safeMidi, vel, autoStopAfterSec);
  }

  private playSynthNote(safeMidi: number, vel: number, autoStopAfterSec?: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    // Gently fade out any already-ringing voice on the same key (never hard-cut)
    for (const v of this.voices) {
      if (v.midi === safeMidi) {
        v.release(true);
      }
    }

    // Smooth polyphony cap so chords never overload the compressor
    while (this.voices.length >= MAX_POLYPHONY) {
      const oldest = this.voices.shift();
      oldest?.release(true);
    }

    // Small 4ms lookahead guarantees attack starts strictly from 0 (zero click)
    const now = ctx.currentTime + 0.004;
    const freq = this.midiToFreq(safeMidi);
    const voiceId = this.nextVoiceId++;

    const env = ctx.createGain();
    const releaseGain = ctx.createGain();
    releaseGain.gain.setValueAtTime(1, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';

    const oscs: OscillatorNode[] = [];
    const extraNodes: AudioNode[] = [];

    const addPartial = (
      type: OscillatorType,
      ratio: number,
      gainAmount: number,
      detuneCents = 0
    ) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freq * ratio, now);
      if (detuneCents !== 0) osc.detune.setValueAtTime(detuneCents, now);
      if (gainAmount === 1) {
        osc.connect(filter);
      } else {
        const g = ctx.createGain();
        g.gain.setValueAtTime(gainAmount, now);
        osc.connect(g);
        g.connect(filter);
        extraNodes.push(g);
      }
      oscs.push(osc);
    };

    if (this.gmInstrument === 'celesta') {
      const peak = 0.14 * vel;
      env.gain.setValueAtTime(0, now);
      env.gain.linearRampToValueAtTime(peak, now + 0.01);
      env.gain.setTargetAtTime(peak * 0.25, now + 0.012, 0.22);
      env.gain.setTargetAtTime(0, now + 0.45, 0.65);

      filter.frequency.setValueAtTime(Math.min(9000, 3200 + vel * 2400), now);
      filter.frequency.setTargetAtTime(Math.max(1200, freq * 3), now + 0.05, 0.5);

      addPartial('sine', 1, 1);
      addPartial('sine', 2, 0.26);
      addPartial('sine', 4, 0.14, 1.5);
    } else if (this.gmInstrument === 'organ') {
      const peak = 0.12 * vel;
      env.gain.setValueAtTime(0, now);
      env.gain.linearRampToValueAtTime(peak, now + 0.022);
      env.gain.setTargetAtTime(peak * 0.88, now + 0.025, 0.18);

      filter.frequency.setValueAtTime(Math.min(5200, 1800 + vel * 1800), now);

      addPartial('sine', 0.5, 0.42);
      addPartial('sine', 1, 0.82);
      addPartial('sine', 2, 0.46, 0.8);
      addPartial('sine', 3, 0.2);
      addPartial('sine', 4, 0.12, -0.8);
    } else {
      // Warm acoustic-style piano
      const peak = 0.18 * vel;
      env.gain.setValueAtTime(0, now);
      env.gain.linearRampToValueAtTime(peak, now + 0.014);
      env.gain.setTargetAtTime(peak * 0.42, now + 0.016, 0.18);
      env.gain.setTargetAtTime(0, now + 0.35, 0.9);

      filter.frequency.setValueAtTime(Math.min(5800, 1200 + vel * 2200 + (safeMidi - 48) * 45), now);
      filter.frequency.setTargetAtTime(Math.max(380, freq * 1.9), now + 0.03, 0.65);

      addPartial('triangle', 1, 1);
      addPartial('sine', 2, 0.18, 1.4);
      addPartial('sine', 0.5, safeMidi >= 60 ? 0.06 : 0.12);
    }

    filter.connect(env);
    env.connect(releaseGain);
    releaseGain.connect(this.masterGain);

    let released = false;
    let cleanedUp = false;
    let oscStopScheduled = false;

    const scheduleHardStop = (stopTime: number) => {
      if (oscStopScheduled) return;
      oscStopScheduled = true;
      for (const osc of oscs) {
        try {
          osc.stop(stopTime);
        } catch {
          // already stopped
        }
      }
    };

    const cleanup = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      this.voices = this.voices.filter((v) => v.id !== voiceId);
      try {
        filter.disconnect();
        env.disconnect();
        releaseGain.disconnect();
        for (const n of extraNodes) n.disconnect();
      } catch {
        // ignore
      }
    };

    const release = (soft = false) => {
      if (released) return;
      released = true;
      this.voices = this.voices.filter((v) => v.id !== voiceId);
      const t = ctx.currentTime + 0.002;
      const tau = soft ? 0.025 : 0.045;
      // Separate releaseGain node means ZERO cancelScheduledValues discontinuity = zero clicks!
      releaseGain.gain.setTargetAtTime(0, t, tau);
      scheduleHardStop(t + tau * 7.5);
    };

    const voice: SynthVoice = { id: voiceId, midi: safeMidi, release };
    this.voices.push(voice);

    oscs[0].onended = cleanup;
    for (const osc of oscs) {
      osc.start(now);
    }

    if (typeof autoStopAfterSec === 'number' && autoStopAfterSec > 0) {
      // Sample-accurate release directly on Web Audio clock (no JS setTimeout jitter!)
      const autoReleaseAt = now + Math.max(0.08, autoStopAfterSec);
      releaseGain.gain.setTargetAtTime(0, autoReleaseAt, 0.05);
      scheduleHardStop(autoReleaseAt + 0.42);
    } else {
      // Safety ceiling for sustained voices so oscillators always recycle cleanly
      const maxHold = this.gmInstrument === 'organ' ? 12 : 6;
      releaseGain.gain.setTargetAtTime(0, now + maxHold, 0.08);
      scheduleHardStop(now + maxHold + 0.65);
    }
  }

  public noteOff(midi: number): void {
    const safeMidi = Math.max(0, Math.min(127, Math.round(midi)));
    const gmTimer = this.gmTimers.get(safeMidi);
    if (gmTimer !== undefined) {
      window.clearTimeout(gmTimer);
      this.gmTimers.delete(safeMidi);
    }
    if (this.midiOutput && this.activeGmNotes.has(safeMidi)) {
      this.midiOutput.send([0x80, safeMidi, 0]);
      this.activeGmNotes.delete(safeMidi);
    }
    for (const v of this.voices.slice()) {
      if (v.midi === safeMidi) {
        v.release(false);
      }
    }
  }

  public stopAll(): void {
    for (const timer of this.gmTimers.values()) {
      window.clearTimeout(timer);
    }
    this.gmTimers.clear();
    if (this.midiOutput) {
      // Explicit NoteOff for every active note (matching PolyMeilex/Neothesia)
      for (const note of Array.from(this.activeGmNotes)) {
        this.midiOutput.send([0x80, note, 0]);
      }
      this.activeGmNotes.clear();
      this.midiOutput.send([0xb0, 123, 0]); // All Notes Off safety
    }
    for (const v of this.voices.slice()) {
      v.release(true);
    }
  }

  public previewInstrument(): void {
    if (!this.enabled) return;
    if (this.isUsingGm()) {
      this.sendGmProgramChange(GM_PROGRAM_BY_ID[this.gmInstrument]);
    }
    const notes = [60, 64, 67, 72];
    const startDelay = this.isUsingGm() ? 25 : 0;
    notes.forEach((n, idx) => {
      window.setTimeout(() => this.noteOn(n, 0.72, 0.45), startDelay + idx * 115);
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
