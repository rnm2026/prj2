import { MidiSong, NoteEvent } from '../types';

type RawTuple = [midi: number, beat: number, beats: number, hand?: 'right' | 'left', vel?: number];

function buildSong(
  id: string,
  title: string,
  composer: string,
  difficulty: 'Легко' | 'Средне' | 'Сложно',
  bpm: number,
  tuples: RawTuple[]
): MidiSong {
  const secPerBeat = 60 / bpm;
  const leadIn = 1.2;
  const notes: NoteEvent[] = tuples
    .map(([midi, beat, beats, hand, vel], idx) => ({
      id: `${id}-${idx}`,
      midi,
      start: leadIn + beat * secPerBeat,
      duration: Math.max(0.12, beats * secPerBeat * 0.92),
      velocity: vel ?? (hand === 'left' ? 0.58 : 0.88),
      hand: hand ?? (midi < 60 ? 'left' : 'right'),
      trackIndex: hand === 'left' ? 1 : 0,
    }))
    .sort((a, b) => a.start - b.start || a.midi - b.midi);

  const duration = Math.max(...notes.map((n) => n.start + n.duration)) + 1.2;
  return { id, title, composer, difficulty, bpm, duration, notes, isBuiltIn: true };
}

function chord(midis: number[], beat: number, beats: number, hand: 'left' | 'right' = 'left'): RawTuple[] {
  return midis.map((m) => [m, beat, beats, hand, hand === 'left' ? 0.55 : 0.85]);
}

/**
 * Все 3 встроенные мелодии перенесены напрямую из реальных нотных и MIDI-источников:
 * 1. «В лесу родилась ёлочка» — Wikimedia Commons MuseScore SVG «В_лесу_родилась_ёлочка_(in_F).svg» (Л. Бекман, F major, 2/4)
 * 2. «Чижик-пыжик» — Русская Википедия, LilyPond-партитура (Rappaport 2016, F major, 2/4)
 * 3. «Jingle Bells (Бубенцы)» — BitMidi piano MIDI (куплет) + Wikimedia Commons Jingle_Bells_refrain_vector.mid (припев), G major, 4/4
 */
export const BUILT_IN_SONGS: MidiSong[] = [
  // 1. В лесу родилась ёлочка (Л. Бекман, Фа мажор, 2/4)
  // Источник: https://commons.wikimedia.org/wiki/File:В_лесу_родилась_ёлочка_(in_F).svg
  buildSong('yolochka', 'В лесу родилась ёлочка', 'Л. Бекман · ноты Wikimedia (F major)', 'Легко', 68, [
    // Затакт: В (C4)
    [60, 0.0, 0.5, 'right'],

    // Такт 1: ле-су ро-ди- (A4 A4 G4 A4) — F
    [69, 0.5, 0.5, 'right'],
    ...chord([41, 48, 53], 0.5, 2.0, 'left'), // F
    [69, 1.0, 0.5, 'right'],
    [67, 1.5, 0.5, 'right'],
    [69, 2.0, 0.5, 'right'],

    // Такт 2: -лась ё-лоч-ка, (F4 C4 C4 C4) — F
    [65, 2.5, 0.5, 'right'],
    ...chord([41, 45, 48], 2.5, 2.0, 'left'), // F
    [60, 3.0, 0.5, 'right'],
    [60, 3.5, 0.5, 'right'],
    [60, 4.0, 0.5, 'right'],

    // Такт 3: В ле-су о-на (A4 A4 G4 D5) — F -> Gm
    [69, 4.5, 0.5, 'right'],
    ...chord([41, 45, 48], 4.5, 1.0, 'left'), // F
    [69, 5.0, 0.5, 'right'],
    [67, 5.5, 0.5, 'right'],
    ...chord([43, 46, 50], 5.5, 1.0, 'left'), // Gm (G-Bb-D идеально под G4-D5)
    [74, 6.0, 0.5, 'right'],

    // Такт 4: рос-ла. (C5.) Зи- (C5) — C
    [72, 6.5, 1.5, 'right'],
    ...chord([48, 52, 55], 6.5, 1.5, 'left'), // C
    [72, 8.0, 0.5, 'right'],
    ...chord([48, 55], 8.0, 0.5, 'left'), // C

    // Такт 5 (повтор |:): -мой и ле-том (D4 D4 Bb4 Bb4) — Bb
    [62, 8.5, 0.5, 'right'],
    ...chord([46, 50, 53], 8.5, 2.0, 'left'), // Bb (Bb-D-F)
    [62, 9.0, 0.5, 'right'],
    [70, 9.5, 0.5, 'right'],
    [70, 10.0, 0.5, 'right'],

    // Такт 6: строй-на-я, (A4 G4 F4 C4) — F -> C -> F
    [69, 10.5, 0.5, 'right'],
    ...chord([41, 45, 48], 10.5, 0.5, 'left'), // F
    [67, 11.0, 0.5, 'right'],
    ...chord([48, 52, 55], 11.0, 0.5, 'left'), // C
    [65, 11.5, 0.5, 'right'],
    ...chord([41, 45, 48], 11.5, 1.0, 'left'), // F
    [60, 12.0, 0.5, 'right'],

    // Такт 7: зе-лё-на-я (A4 A4 G4 A4) — F -> C -> F
    [69, 12.5, 0.5, 'right'],
    ...chord([41, 48, 53], 12.5, 1.0, 'left'), // F
    [69, 13.0, 0.5, 'right'],
    [67, 13.5, 0.5, 'right'],
    ...chord([48, 52, 55], 13.5, 0.5, 'left'), // C
    [69, 14.0, 0.5, 'right'],
    ...chord([41, 48, 53], 14.0, 0.5, 'left'), // F

    // Такт 8 (1-я вольта): бы-ла. (F4.) — Зи- (C5)
    [65, 14.5, 1.5, 'right'],
    ...chord([41, 48, 53], 14.5, 1.5, 'left'), // F
    [72, 16.0, 0.5, 'right'],

    // Повтор припева (Такты 5–7)
    [62, 16.5, 0.5, 'right'],
    ...chord([46, 50, 53], 16.5, 2.0, 'left'), // Bb
    [62, 17.0, 0.5, 'right'],
    [70, 17.5, 0.5, 'right'],
    [70, 18.0, 0.5, 'right'],

    [69, 18.5, 0.5, 'right'],
    ...chord([41, 45, 48], 18.5, 0.5, 'left'), // F
    [67, 19.0, 0.5, 'right'],
    ...chord([48, 52, 55], 19.0, 0.5, 'left'), // C
    [65, 19.5, 0.5, 'right'],
    ...chord([41, 45, 48], 19.5, 1.0, 'left'), // F
    [60, 20.0, 0.5, 'right'],

    [69, 20.5, 0.5, 'right'],
    ...chord([41, 48, 53], 20.5, 1.0, 'left'), // F
    [69, 21.0, 0.5, 'right'],
    [67, 21.5, 0.5, 'right'],
    ...chord([48, 52, 55], 21.5, 0.5, 'left'), // C
    [69, 22.0, 0.5, 'right'],
    ...chord([41, 48, 53], 22.0, 0.5, 'left'), // F

    // Такт 9 (2-я вольта, финал): бы-ла! (F4)
    [65, 22.5, 1.5, 'right'],
    ...chord([41, 45, 48, 53], 22.5, 1.5, 'left'), // F
  ]),

  // 2. Чижик-пыжик (Русская народная, Фа мажор, 2/4)
  // Источник: Русская Википедия (LilyPond-партитура Rappaport 2016: F | Gm | C | F)
  buildSong('chizhik', 'Чижик-пыжик', 'Народная · ноты Википедии (F major)', 'Легко', 84, [
    // Куплет 1: Чи-жик-пы-жик, где ты был?
    [69, 0.0, 0.5, 'right'], // A4
    ...chord([41, 45, 48], 0.0, 2.0, 'left'), // F
    [65, 0.5, 0.5, 'right'], // F4
    [69, 1.0, 0.5, 'right'], // A4
    [65, 1.5, 0.5, 'right'], // F4

    [70, 2.0, 0.5, 'right'], // Bb4
    ...chord([43, 46, 50], 2.0, 2.0, 'left'), // Gm
    [69, 2.5, 0.5, 'right'], // A4
    [67, 3.0, 1.0, 'right'], // G4

    // На Фон-тан-ке вод-ку пил!
    [60, 4.0, 0.5, 'right'], // C4
    ...chord([48, 52, 55], 4.0, 2.0, 'left'), // C
    [60, 4.5, 0.5, 'right'], // C4
    [60, 5.0, 0.5, 'right'], // C4
    [62, 5.5, 0.25, 'right'], // D4 (16th)
    [64, 5.75, 0.25, 'right'], // E4 (16th)

    [65, 6.0, 0.5, 'right'], // F4
    ...chord([41, 45, 48], 6.0, 2.0, 'left'), // F
    [65, 6.5, 0.5, 'right'], // F4
    [65, 7.0, 1.0, 'right'], // F4

    // Куплет 2 (повтор): Вы-пил рюм-ку, вы-пил две...
    [69, 8.0, 0.5, 'right'],
    ...chord([41, 48, 53], 8.0, 2.0, 'left'), // F
    [65, 8.5, 0.5, 'right'],
    [69, 9.0, 0.5, 'right'],
    [65, 9.5, 0.5, 'right'],

    [70, 10.0, 0.5, 'right'],
    ...chord([43, 46, 50], 10.0, 2.0, 'left'), // Gm
    [69, 10.5, 0.5, 'right'],
    [67, 11.0, 1.0, 'right'],

    // За-кру-жи-лось в го-ло-ве!
    [60, 12.0, 0.5, 'right'],
    ...chord([48, 52, 55], 12.0, 2.0, 'left'), // C
    [60, 12.5, 0.5, 'right'],
    [60, 13.0, 0.5, 'right'],
    [62, 13.5, 0.25, 'right'],
    [64, 13.75, 0.25, 'right'],

    [65, 14.0, 0.5, 'right'],
    ...chord([41, 45, 48, 53], 14.0, 2.0, 'left'), // F
    [65, 14.5, 0.5, 'right'],
    [65, 15.0, 1.0, 'right'],
  ]),

  // 3. Jingle Bells / Бубенцы (J. L. Pierpont, Фа мажор, 4/4 — транспонировано на 2 полутона вниз из G major)
  // Источник: BitMidi piano MIDI (куплет) + Wikimedia Commons Jingle_Bells_refrain_vector.mid (припев)
  buildSong('jingle-bells', 'Jingle Bells (Бубенцы)', 'J. L. Pierpont · MIDI Wikimedia & BitMidi (F major)', 'Средне', 105, [
    // === КУПЛЕТ (Dashing through the snow...) ===
    // Такт 1 (F)
    [60, 0.0, 0.5, 'right'],
    ...chord([41, 48, 53], 0.0, 2.0, 'left'), // F
    [69, 0.5, 0.5, 'right'],
    [67, 1.0, 0.5, 'right'],
    [65, 1.5, 0.5, 'right'],
    [60, 2.0, 1.5, 'right'],
    ...chord([41, 48, 53], 2.0, 2.0, 'left'), // F
    [60, 3.5, 0.25, 'right'],
    [60, 3.75, 0.25, 'right'],

    // Такт 2 (F -> Bb)
    [60, 4.0, 0.5, 'right'],
    ...chord([41, 48, 53], 4.0, 2.0, 'left'), // F
    [69, 4.5, 0.5, 'right'],
    [67, 5.0, 0.5, 'right'],
    [65, 5.5, 0.5, 'right'],
    [62, 6.0, 2.0, 'right'],
    ...chord([46, 50, 53], 6.0, 2.0, 'left'), // Bb

    // Такт 3 (Gm -> C)
    [62, 8.0, 0.5, 'right'],
    ...chord([43, 46, 50], 8.0, 2.0, 'left'), // Gm
    [70, 8.5, 0.5, 'right'],
    [69, 9.0, 0.5, 'right'],
    [67, 9.5, 0.5, 'right'],
    [64, 10.0, 2.0, 'right'], // E4
    ...chord([48, 52, 55], 10.0, 2.0, 'left'), // C

    // Такт 4 (C -> F)
    [72, 12.0, 0.5, 'right'],
    ...chord([48, 52, 55], 12.0, 2.0, 'left'), // C
    [72, 12.5, 0.5, 'right'],
    [70, 13.0, 0.5, 'right'],
    [67, 13.5, 0.5, 'right'],
    [69, 14.0, 2.0, 'right'],
    ...chord([41, 48, 53], 14.0, 2.0, 'left'), // F

    // Такт 5 (F)
    [60, 16.0, 0.5, 'right'],
    ...chord([41, 48, 53], 16.0, 2.0, 'left'), // F
    [69, 16.5, 0.5, 'right'],
    [67, 17.0, 0.5, 'right'],
    [65, 17.5, 0.5, 'right'],
    [60, 18.0, 1.5, 'right'],
    ...chord([41, 48, 53], 18.0, 2.0, 'left'), // F
    [60, 19.5, 0.25, 'right'],
    [60, 19.75, 0.25, 'right'],

    // Такт 6 (F -> Bb)
    [60, 20.0, 0.5, 'right'],
    ...chord([41, 48, 53], 20.0, 2.0, 'left'), // F
    [69, 20.5, 0.5, 'right'],
    [67, 21.0, 0.5, 'right'],
    [65, 21.5, 0.5, 'right'],
    [62, 22.0, 2.0, 'right'],
    ...chord([46, 50, 53], 22.0, 2.0, 'left'), // Bb

    // Такт 7 (Gm -> F/A)
    [62, 24.0, 0.5, 'right'],
    ...chord([43, 46, 50], 24.0, 2.0, 'left'), // Gm
    [70, 24.5, 0.5, 'right'],
    [69, 25.0, 0.5, 'right'],
    [67, 25.5, 0.5, 'right'],
    [72, 26.0, 0.5, 'right'],
    ...chord([45, 48, 53], 26.0, 2.0, 'left'), // F/A
    [72, 26.5, 0.5, 'right'],
    [72, 27.0, 0.5, 'right'],
    [72, 27.5, 0.5, 'right'],

    // Такт 8 (C -> F)
    [74, 28.0, 0.5, 'right'],
    ...chord([48, 52, 55], 28.0, 2.0, 'left'), // C
    [72, 28.5, 0.5, 'right'],
    [70, 29.0, 0.5, 'right'],
    [67, 29.5, 0.5, 'right'],
    [65, 30.0, 1.0, 'right'],
    ...chord([41, 48, 53], 30.0, 2.0, 'left'), // F
    [72, 31.0, 1.0, 'right'],

    // === ПРИПЕВ (из Wikimedia Jingle_Bells_refrain_vector.mid, -2 полутона) ===
    // Такт 9 (F): Jin-gle bells, jin-gle bells
    [69, 32.0, 0.5, 'right'],
    ...chord([41, 48, 53], 32.0, 2.0, 'left'), // F
    [69, 32.5, 0.5, 'right'],
    [69, 33.0, 1.0, 'right'],
    [69, 34.0, 0.5, 'right'],
    ...chord([41, 48, 53], 34.0, 2.0, 'left'), // F
    [69, 34.5, 0.5, 'right'],
    [69, 35.0, 1.0, 'right'],

    // Такт 10 (F): Jin-gle all the way
    [69, 36.0, 0.5, 'right'],
    ...chord([41, 48, 53], 36.0, 2.0, 'left'), // F
    [72, 36.5, 0.5, 'right'],
    [65, 37.0, 0.75, 'right'],
    [67, 37.75, 0.25, 'right'],
    [69, 38.0, 2.0, 'right'],
    ...chord([41, 48, 53], 38.0, 2.0, 'left'), // F

    // Такт 11 (Bb -> F): Oh what fun it is to ride
    [70, 40.0, 0.5, 'right'],
    ...chord([46, 50, 53], 40.0, 2.0, 'left'), // Bb
    [70, 40.5, 0.5, 'right'],
    [70, 41.0, 0.75, 'right'],
    [70, 41.75, 0.25, 'right'],
    [70, 42.0, 0.5, 'right'],
    ...chord([41, 48, 53], 42.0, 2.0, 'left'), // F
    [69, 42.5, 0.5, 'right'],
    [69, 43.0, 0.5, 'right'],
    [69, 43.5, 0.25, 'right'],
    [69, 43.75, 0.25, 'right'],

    // Такт 12 (G7 -> C): In a one-horse o-pen sleigh, hey!
    [69, 44.0, 0.5, 'right'],
    ...chord([43, 47, 53], 44.0, 2.0, 'left'), // G7 (из MIDI Wikimedia, -2)
    [67, 44.5, 0.5, 'right'],
    [67, 45.0, 0.5, 'right'],
    [69, 45.5, 0.5, 'right'],
    [67, 46.0, 1.0, 'right'],
    ...chord([48, 52, 55], 46.0, 2.0, 'left'), // C
    [72, 47.0, 1.0, 'right'],

    // Такт 13 (F): Jin-gle bells, jin-gle bells
    [69, 48.0, 0.5, 'right'],
    ...chord([41, 48, 53], 48.0, 2.0, 'left'), // F
    [69, 48.5, 0.5, 'right'],
    [69, 49.0, 1.0, 'right'],
    [69, 50.0, 0.5, 'right'],
    ...chord([41, 48, 53], 50.0, 2.0, 'left'), // F
    [69, 50.5, 0.5, 'right'],
    [69, 51.0, 1.0, 'right'],

    // Такт 14 (F): Jin-gle all the way
    [69, 52.0, 0.5, 'right'],
    ...chord([41, 48, 53], 52.0, 2.0, 'left'), // F
    [72, 52.5, 0.5, 'right'],
    [65, 53.0, 0.75, 'right'],
    [67, 53.75, 0.25, 'right'],
    [69, 54.0, 2.0, 'right'],
    ...chord([41, 48, 53], 54.0, 2.0, 'left'), // F

    // Такт 15 (Bb -> F): Oh what fun it is to ride
    [70, 56.0, 0.5, 'right'],
    ...chord([46, 50, 53], 56.0, 2.0, 'left'), // Bb
    [70, 56.5, 0.5, 'right'],
    [70, 57.0, 0.75, 'right'],
    [70, 57.75, 0.25, 'right'],
    [70, 58.0, 0.5, 'right'],
    ...chord([41, 48, 53], 58.0, 2.0, 'left'), // F
    [69, 58.5, 0.5, 'right'],
    [69, 59.0, 0.5, 'right'],
    [69, 59.5, 0.25, 'right'],
    [69, 59.75, 0.25, 'right'],

    // Такт 16 (C -> F): In a one-horse o-pen sleigh!
    [72, 60.0, 0.5, 'right'],
    ...chord([48, 52, 55], 60.0, 2.0, 'left'), // C
    [72, 60.5, 0.5, 'right'],
    [70, 61.0, 0.5, 'right'],
    [67, 61.5, 0.5, 'right'],
    [65, 62.0, 2.0, 'right'],
    ...chord([41, 48, 53, 57], 62.0, 2.0, 'left'), // F
  ]),
];
