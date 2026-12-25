export interface MidiDeviceInfo {
  id: string;
  name: string;
}

export interface MidiOutputInfo {
  id: string;
  name: string;
  source: 'winmm' | 'webmidi';
  open: () => Promise<boolean>;
  send: (bytes: number[]) => boolean;
}

interface NativeWinMmBridge {
  isSupported: boolean;
  listOutputs: () => Promise<Array<{ id: number; name: string }>>;
  openOutput: (deviceId: number) => Promise<boolean>;
  send: (bytes: number[]) => void;
  reset: () => void;
  closeOutput: () => void;
}

function getWinMmBridge(): NativeWinMmBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as unknown as { neothesiaMidi?: NativeWinMmBridge }).neothesiaMidi;
  if (bridge && bridge.isSupported) return bridge;
  return null;
}

export function isNativeWinMmAvailable(): boolean {
  return getWinMmBridge() !== null;
}

export function isWebMidiSupported(): boolean {
  return (
    isNativeWinMmAvailable() ||
    (typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function')
  );
}

export function pickPreferredGmOutput(
  outputs: MidiOutputInfo[],
  preferredId?: string
): MidiOutputInfo | null {
  if (outputs.length === 0) return null;
  if (preferredId) {
    const exact = outputs.find((o) => o.id === preferredId);
    if (exact) return exact;
  }
  const winmmGm = outputs.find(
    (o) =>
      o.source === 'winmm' &&
      /microsoft gs|wavetable|gm|general midi|synth/i.test(o.name)
  );
  if (winmmGm) return winmmGm;

  const anyWinmm = outputs.find((o) => o.source === 'winmm');
  if (anyWinmm) return anyWinmm;

  const webGm = outputs.find((o) =>
    /microsoft gs|wavetable|gm|general midi|synth/i.test(o.name)
  );
  return webGm || outputs[0];
}

export async function listWinMmOutputs(): Promise<MidiOutputInfo[]> {
  const bridge = getWinMmBridge();
  if (!bridge) return [];
  try {
    const raw = await bridge.listOutputs();
    if (!Array.isArray(raw)) return [];
    return raw.map((dev) => ({
      id: `winmm:${dev.id}`,
      name: `${dev.name || `MIDI Out ${dev.id}`} (WinMM)`,
      source: 'winmm' as const,
      open: async () => {
        try {
          return Boolean(await bridge.openOutput(dev.id));
        } catch {
          return false;
        }
      },
      send: (bytes: number[]) => {
        try {
          bridge.send(bytes);
          return true;
        } catch {
          return false;
        }
      },
    }));
  } catch {
    return [];
  }
}

function collectWebMidiOutputs(midiAccess: MIDIAccess): MidiOutputInfo[] {
  const list: MidiOutputInfo[] = [];
  midiAccess.outputs.forEach((output) => {
    list.push({
      id: `webmidi:${output.id}`,
      name: output.name || 'MIDI-выход',
      source: 'webmidi',
      open: async () => {
        try {
          if (output.connection !== 'open') {
            await output.open();
          }
          return output.connection === 'open';
        } catch {
          return false;
        }
      },
      send: (bytes: number[]) => {
        try {
          if (output.connection !== 'open') {
            // Kick off opening lazily; caller should await open() beforehand
            void output.open().catch(() => undefined);
          }
          output.send(bytes);
          return true;
        } catch {
          return false;
        }
      },
    });
  });
  return list;
}

export async function connectWebMidi(
  onNoteOn: (midi: number, velocity: number) => void,
  onNoteOff: (midi: number) => void,
  onDevicesChange: (devices: MidiDeviceInfo[]) => void,
  onOutputsChange?: (outputs: MidiOutputInfo[]) => void
): Promise<() => void> {
  const winmmOutputs = await listWinMmOutputs();

  const hasBrowserMidi =
    typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';

  if (!hasBrowserMidi) {
    onDevicesChange([]);
    onOutputsChange?.(winmmOutputs);
    return () => undefined;
  }

  let midiAccess: MIDIAccess | null = null;
  try {
    midiAccess = await navigator.requestMIDIAccess({ sysex: false });
  } catch {
    onDevicesChange([]);
    onOutputsChange?.(winmmOutputs);
    return () => undefined;
  }

  const handleMessage = (event: MIDIMessageEvent) => {
    const data = event.data;
    if (!data || data.length < 2) return;
    const status = data[0] & 0xf0;
    const note = data[1];
    const velocity = data.length >= 3 ? data[2] : 0;

    if (status === 0x90 && velocity > 0) {
      onNoteOn(note, velocity / 127);
    } else if (status === 0x80 || (status === 0x90 && velocity === 0)) {
      onNoteOff(note);
    }
  };

  const syncAll = () => {
    if (!midiAccess) return;
    const list: MidiDeviceInfo[] = [];
    midiAccess.inputs.forEach((input) => {
      list.push({ id: input.id, name: input.name || 'MIDI-клавиатура' });
      input.onmidimessage = handleMessage;
    });
    onDevicesChange(list);
    // WinMM native outputs first (preferred on Windows Electron, matching Neothesia/midir)
    const webOutputs = collectWebMidiOutputs(midiAccess);
    onOutputsChange?.([...winmmOutputs, ...webOutputs]);
  };

  syncAll();
  midiAccess.onstatechange = syncAll;

  return () => {
    if (!midiAccess) return;
    midiAccess.onstatechange = null;
    midiAccess.inputs.forEach((input) => {
      input.onmidimessage = null;
    });
  };
}
