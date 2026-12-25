export interface MidiDeviceInfo {
  id: string;
  name: string;
}

export interface MidiOutputInfo {
  id: string;
  name: string;
  output: MIDIOutput;
}

export interface WebMidiController {
  supported: boolean;
  devices: MidiDeviceInfo[];
  error: string | null;
}

export function isWebMidiSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
}

export function pickPreferredGmOutput(outputs: MidiOutputInfo[], preferredId?: string): MidiOutputInfo | null {
  if (outputs.length === 0) return null;
  if (preferredId) {
    const exact = outputs.find((o) => o.id === preferredId);
    if (exact) return exact;
  }
  const gmMatch = outputs.find((o) =>
    /microsoft gs|wavetable|gm|general midi|synth/i.test(o.name)
  );
  return gmMatch || outputs[0];
}

function collectOutputs(midiAccess: MIDIAccess): MidiOutputInfo[] {
  const list: MidiOutputInfo[] = [];
  midiAccess.outputs.forEach((output) => {
    list.push({ id: output.id, name: output.name || 'MIDI-выход', output });
  });
  return list;
}

export async function connectWebMidi(
  onNoteOn: (midi: number, velocity: number) => void,
  onNoteOff: (midi: number) => void,
  onDevicesChange: (devices: MidiDeviceInfo[]) => void,
  onOutputsChange?: (outputs: MidiOutputInfo[]) => void
): Promise<() => void> {
  if (!isWebMidiSupported()) {
    onDevicesChange([]);
    onOutputsChange?.([]);
    return () => undefined;
  }

  const midiAccess = await navigator.requestMIDIAccess();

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
    const list: MidiDeviceInfo[] = [];
    midiAccess.inputs.forEach((input) => {
      list.push({ id: input.id, name: input.name || 'MIDI-клавиатура' });
      input.onmidimessage = handleMessage;
    });
    onDevicesChange(list);
    onOutputsChange?.(collectOutputs(midiAccess));
  };

  syncAll();
  midiAccess.onstatechange = syncAll;

  return () => {
    midiAccess.onstatechange = null;
    midiAccess.inputs.forEach((input) => {
      input.onmidimessage = null;
    });
  };
}
