import { HandFilter, LearningGroup, MidiSong, NoteEvent } from '../types';

interface RawMidiEvent {
  tick: number;
  type: 'noteOn' | 'noteOff' | 'tempo';
  trackIndex: number;
  midi?: number;
  velocity?: number;
  tempo?: number; // microseconds per quarter note
}

function readUint16(view: DataView, offset: number): number {
  return view.getUint16(offset, false);
}

function readUint32(view: DataView, offset: number): number {
  return view.getUint32(offset, false);
}

function readString(bytes: Uint8Array, offset: number, length: number): string {
  let s = '';
  for (let i = 0; i < length; i++) {
    s += String.fromCharCode(bytes[offset + i]);
  }
  return s;
}

function readVLQ(bytes: Uint8Array, offset: number): { value: number; next: number } {
  let value = 0;
  let idx = offset;
  while (idx < bytes.length) {
    const byte = bytes[idx++];
    value = (value << 7) | (byte & 0x7f);
    if ((byte & 0x80) === 0) break;
  }
  return { value, next: idx };
}

/**
 * Parses a standard binary MIDI file (.mid, Format 0 or Format 1) into a MidiSong.
 */
export function parseMidiFile(buffer: ArrayBuffer, fileName: string): MidiSong {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  if (bytes.length < 14 || readString(bytes, 0, 4) !== 'MThd') {
    throw new Error('Файл не похож на корректный MIDI (.mid).');
  }

  const headerLength = readUint32(view, 4);
  const trackCount = readUint16(view, 10);
  const division = readUint16(view, 12);

  if (division & 0x8000) {
    throw new Error('Формат времени SMPTE пока не поддерживается.');
  }
  const ticksPerBeat = Math.max(1, division);

  const rawEvents: RawMidiEvent[] = [];
  let offset = 8 + headerLength;
  const trackNoteTracks = new Set<number>();

  for (let t = 0; t < trackCount; t++) {
    if (offset + 8 > bytes.length) break;
    const chunkId = readString(bytes, offset, 4);
    const chunkLength = readUint32(view, offset + 4);
    offset += 8;
    const chunkEnd = Math.min(bytes.length, offset + chunkLength);

    if (chunkId !== 'MTrk') {
      offset = chunkEnd;
      continue;
    }

    let pos = offset;
    let tick = 0;
    let runningStatus = 0;

    while (pos < chunkEnd) {
      const delta = readVLQ(bytes, pos);
      tick += delta.value;
      pos = delta.next;
      if (pos >= chunkEnd) break;

      let status = bytes[pos];
      if (status < 0x80) {
        if (!runningStatus) break;
        status = runningStatus;
      } else {
        pos++;
        if (status < 0xf0) {
          runningStatus = status;
        }
      }

      if (status === 0xff) {
        // Meta event
        if (pos >= chunkEnd) break;
        const metaType = bytes[pos++];
        const lenInfo = readVLQ(bytes, pos);
        pos = lenInfo.next;
        if (metaType === 0x51 && lenInfo.value === 3 && pos + 3 <= chunkEnd) {
          const tempo = (bytes[pos] << 16) | (bytes[pos + 1] << 8) | bytes[pos + 2];
          rawEvents.push({ tick, type: 'tempo', trackIndex: t, tempo });
        }
        pos += lenInfo.value;
      } else if (status === 0xf0 || status === 0xf7) {
        // SysEx event
        const lenInfo = readVLQ(bytes, pos);
        pos = lenInfo.next + lenInfo.value;
      } else {
        const command = status & 0xf0;
        const channel = status & 0x0f;
        // Skip percussion channel 10 (index 9)
        const isDrum = channel === 9;

        if (command === 0x80) {
          const midi = bytes[pos++];
          pos++; // velocity
          if (!isDrum) {
            rawEvents.push({ tick, type: 'noteOff', trackIndex: t, midi });
          }
        } else if (command === 0x90) {
          const midi = bytes[pos++];
          const vel = bytes[pos++];
          if (!isDrum) {
            if (vel === 0) {
              rawEvents.push({ tick, type: 'noteOff', trackIndex: t, midi });
            } else {
              trackNoteTracks.add(t);
              rawEvents.push({ tick, type: 'noteOn', trackIndex: t, midi, velocity: vel / 127 });
            }
          }
        } else if (command === 0xa0 || command === 0xb0 || command === 0xe0) {
          pos += 2;
        } else if (command === 0xc0 || command === 0xd0) {
          pos += 1;
        }
      }
    }

    offset = chunkEnd;
  }

  // Sort events by tick (tempo before noteOff before noteOn)
  const priority = { tempo: 0, noteOff: 1, noteOn: 2 };
  rawEvents.sort((a, b) => a.tick - b.tick || priority[a.type] - priority[b.type]);

  // Build tempo map & convert ticks to seconds
  let currentTick = 0;
  let currentSeconds = 0;
  let currentTempo = 500000; // default 120 BPM
  const initialBpm = (() => {
    const firstTempo = rawEvents.find((e) => e.type === 'tempo' && e.tempo);
    return firstTempo && firstTempo.tempo ? Math.round(60000000 / firstTempo.tempo) : 120;
  })();

  const activeNotes = new Map<string, { start: number; velocity: number; trackIndex: number }>();
  const notes: NoteEvent[] = [];
  let noteCounter = 0;

  for (const ev of rawEvents) {
    if (ev.tick > currentTick) {
      const dtTicks = ev.tick - currentTick;
      currentSeconds += (dtTicks / ticksPerBeat) * (currentTempo / 1_000_000);
      currentTick = ev.tick;
    }

    if (ev.type === 'tempo' && ev.tempo) {
      currentTempo = ev.tempo;
    } else if (ev.type === 'noteOn' && typeof ev.midi === 'number') {
      const key = `${ev.trackIndex}:${ev.midi}`;
      const existing = activeNotes.get(key);
      if (existing) {
        const dur = Math.max(0.08, currentSeconds - existing.start);
        notes.push({
          id: `m-${noteCounter++}`,
          midi: ev.midi,
          start: existing.start,
          duration: dur,
          velocity: existing.velocity,
          hand: 'right',
          trackIndex: existing.trackIndex,
        });
      }
      activeNotes.set(key, {
        start: currentSeconds,
        velocity: Math.max(0.2, Math.min(1, ev.velocity ?? 0.8)),
        trackIndex: ev.trackIndex,
      });
    } else if (ev.type === 'noteOff' && typeof ev.midi === 'number') {
      const key = `${ev.trackIndex}:${ev.midi}`;
      const existing = activeNotes.get(key);
      if (existing) {
        const dur = Math.max(0.08, currentSeconds - existing.start);
        notes.push({
          id: `m-${noteCounter++}`,
          midi: ev.midi,
          start: existing.start,
          duration: dur,
          velocity: existing.velocity,
          hand: 'right',
          trackIndex: existing.trackIndex,
        });
        activeNotes.delete(key);
      }
    }
  }

  // Close any lingering notes
  for (const [key, existing] of activeNotes.entries()) {
    const midi = Number(key.split(':')[1]);
    notes.push({
      id: `m-${noteCounter++}`,
      midi,
      start: existing.start,
      duration: 0.4,
      velocity: existing.velocity,
      hand: 'right',
      trackIndex: existing.trackIndex,
    });
  }

  if (notes.length === 0) {
    throw new Error('В этом MIDI-файле не найдено мелодических нот.');
  }

  // Normalize start so the first note begins shortly after 0.6s
  const minStart = Math.min(...notes.map((n) => n.start));
  const shift = minStart - 0.6;
  for (const n of notes) {
    n.start = Math.max(0.2, n.start - shift);
  }

  // Assign hands heuristically: if 2+ tracks with notes, compare average pitch; otherwise split at C4 (60)
  const noteTrackArray = Array.from(trackNoteTracks);
  if (noteTrackArray.length >= 2) {
    const trackAvg = new Map<number, number>();
    for (const tr of noteTrackArray) {
      const trNotes = notes.filter((n) => n.trackIndex === tr);
      if (trNotes.length > 0) {
        trackAvg.set(tr, trNotes.reduce((s, n) => s + n.midi, 0) / trNotes.length);
      }
    }
    const sortedTracks = Array.from(trackAvg.entries()).sort((a, b) => a[1] - b[1]);
    const leftTracks = new Set(sortedTracks.slice(0, Math.floor(sortedTracks.length / 2)).map((x) => x[0]));
    for (const n of notes) {
      n.hand = leftTracks.has(n.trackIndex) ? 'left' : 'right';
    }
  } else {
    for (const n of notes) {
      n.hand = n.midi < 60 ? 'left' : 'right';
    }
  }

  notes.sort((a, b) => a.start - b.start || a.midi - b.midi);
  const duration = Math.max(...notes.map((n) => n.start + n.duration)) + 1.2;
  const cleanTitle = fileName.replace(/\.(mid|midi)$/i, '').replace(/[_-]+/g, ' ').trim();

  return {
    id: `custom-${Date.now()}`,
    title: cleanTitle || 'Загруженная мелодия',
    composer: 'Ваш MIDI-файл',
    difficulty: notes.length > 260 ? 'Сложно' : notes.length > 90 ? 'Средне' : 'Легко',
    bpm: Math.max(40, Math.min(240, initialBpm)),
    duration,
    notes,
    isBuiltIn: false,
  };
}

/**
 * Groups simultaneous notes (chords / two-hand hits) within a 55ms window
 * so Learning Mode waits until EVERY note in the chord is pressed together.
 */
export function buildLearningGroups(
  notes: NoteEvent[],
  handFilter: HandFilter,
  toleranceSec = 0.055
): LearningGroup[] {
  const filtered = notes
    .filter((n) => handFilter === 'both' || n.hand === handFilter)
    .sort((a, b) => a.start - b.start || a.midi - b.midi);

  const groups: LearningGroup[] = [];
  for (const note of filtered) {
    const last = groups[groups.length - 1];
    if (last && Math.abs(note.start - last.start) <= toleranceSec) {
      last.notes.push(note);
      last.end = Math.max(last.end, note.start + note.duration);
      if (!last.midiNumbers.includes(note.midi)) {
        last.midiNumbers.push(note.midi);
        last.midiNumbers.sort((a, b) => a - b);
      }
    } else {
      groups.push({
        index: groups.length,
        start: note.start,
        end: note.start + note.duration,
        notes: [note],
        midiNumbers: [note.midi],
      });
    }
  }
  return groups;
}
