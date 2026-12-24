export interface MidiDeviceInfo {
  id: string;
  name: string;
}

export interface WebMidiController {
  supported: boolean;
  devices: MidiDeviceInfo[];
  error: string | null;
}

export function isWebMidiSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
}

export async function connectWebMidi(
  onNoteOn: (midi: number, velocity: number) => void,
  onNoteOff: (midi: number) => void,
  onDevicesChange: (devices: MidiDeviceInfo[]) => void
): Promise<() => void> {
  if (!isWebMidiSupported()) {
    onDevicesChange([]);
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

  const syncInputs = () => {
    const list: MidiDeviceInfo[] = [];
    midiAccess.inputs.forEach((input) => {
      list.push({ id: input.id, name: input.name || 'MIDI-клавиатура' });
      input.onmidimessage = handleMessage;
    });
    onDevicesChange(list);
  };

  syncInputs();
  midiAccess.onstatechange = syncInputs;

  return () => {
    midiAccess.onstatechange = null;
    midiAccess.inputs.forEach((input) => {
      input.onmidimessage = null;
    });
  };
}
