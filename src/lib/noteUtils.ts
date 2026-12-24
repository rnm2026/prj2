import { KeyboardRangeId, NoteLabelMode } from '../types';

const LETTER_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const SOLFEGE_NAMES = ['До', 'До#', 'Ре', 'Ре#', 'Ми', 'Фа', 'Фа#', 'Соль', 'Соль#', 'Ля', 'Ля#', 'Си'];
const BLACK_PITCH_CLASSES = new Set([1, 3, 6, 8, 10]);

export function isBlackKey(midi: number): boolean {
  return BLACK_PITCH_CLASSES.has(((midi % 12) + 12) % 12);
}

export function getNoteLabel(midi: number, mode: NoteLabelMode, withOctave = false): string {
  if (mode === 'off') return '';
  const pitchClass = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  const base = mode === 'solfege' ? SOLFEGE_NAMES[pitchClass] : LETTER_NAMES[pitchClass];
  return withOctave ? `${base}${octave}` : base;
}

export function getMidiRange(rangeId: KeyboardRangeId): { min: number; max: number; label: string } {
  switch (rangeId) {
    case 'compact':
      return { min: 48, max: 72, label: '2 октавы (C3–C5)' };
    case 'standard':
      return { min: 48, max: 84, label: '3 октавы (C3–C6)' };
    case 'wide':
      return { min: 36, max: 84, label: '4 октавы (C2–C6)' };
    case 'full':
      return { min: 21, max: 108, label: '88 клавиш (A0–C8)' };
  }
}

export function formatTime(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const m = Math.floor(clamped / 60);
  const s = Math.floor(clamped % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * Keyboard mapping relative to base octave C4 (MIDI 60).
 * Bottom row plays white keys; top row plays sharps/black keys.
 */
export const PC_KEY_OFFSETS: Record<string, number> = {
  KeyA: 0, // C
  KeyW: 1, // C#
  KeyS: 2, // D
  KeyE: 3, // D#
  KeyD: 4, // E
  KeyF: 5, // F
  KeyT: 6, // F#
  KeyG: 7, // G
  KeyY: 8, // G#
  KeyH: 9, // A
  KeyU: 10, // A#
  KeyJ: 11, // B
  KeyK: 12, // C+1
  KeyO: 13, // C#+1
  KeyL: 14, // D+1
  KeyP: 15, // D#+1
  Semicolon: 16, // E+1
  Quote: 17, // F+1
};

export const MIDI_TO_PC_LABEL: Record<number, string> = {
  0: 'A',
  1: 'W',
  2: 'S',
  3: 'E',
  4: 'D',
  5: 'F',
  6: 'T',
  7: 'G',
  8: 'Y',
  9: 'H',
  10: 'U',
  11: 'J',
  12: 'K',
  13: 'O',
  14: 'L',
  15: 'P',
  16: ';',
  17: "'",
};

export interface KeyRect {
  midi: number;
  x: number;
  width: number;
  isBlack: boolean;
}

/**
 * Computes normalized X positions & widths (0..totalWidth) for piano keys in [minMidi, maxMidi].
 */
export function computeKeyLayout(minMidi: number, maxMidi: number, totalWidth: number): KeyRect[] {
  const whiteMidis: number[] = [];
  for (let m = minMidi; m <= maxMidi; m++) {
    if (!isBlackKey(m)) whiteMidis.push(m);
  }
  const whiteWidth = totalWidth / Math.max(1, whiteMidis.length);
  const blackWidth = whiteWidth * 0.62;
  const rects: KeyRect[] = [];

  let whiteIdx = 0;
  for (let m = minMidi; m <= maxMidi; m++) {
    if (!isBlackKey(m)) {
      rects.push({
        midi: m,
        x: whiteIdx * whiteWidth,
        width: whiteWidth,
        isBlack: false,
      });
      whiteIdx++;
    } else {
      // Positioned centered around the boundary between previous white key and next white key
      const x = whiteIdx * whiteWidth - blackWidth * 0.5;
      rects.push({
        midi: m,
        x,
        width: blackWidth,
        isBlack: true,
      });
    }
  }
  return rects;
}
