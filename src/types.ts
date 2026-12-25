export type ThemeId =
  | 'pink-zephyr'
  | 'pink-sakura'
  | 'pink-berry'
  | 'gray-mist'
  | 'green-mint';

export type CharacterId =
  | 'barbie'
  | 'cheburashka'
  | 'gena'
  | 'masha_bear'
  | 'funny_bear'
  | 'ded_moroz';

export type CharacterSelection = CharacterId | 'none';

export type PlayMode = 'learn' | 'watch';
export type HandFilter = 'both' | 'right' | 'left';
export type NoteLabelMode = 'solfege' | 'letter' | 'off';
export type KeyboardRangeId = 'compact' | 'standard' | 'wide' | 'full';
export type AudioOutputMode = 'synth' | 'gm';
export type GmInstrumentId = 'piano' | 'accordion' | 'celesta';

export interface ThemePalette {
  id: ThemeId;
  name: string;
  subtitle: string;
  previewSwatches: [string, string, string];
  cssVars: Record<string, string>;
  canvas: {
    bgTop: string;
    bgBottom: string;
    laneWhite: string;
    laneBlack: string;
    laneDivider: string;
    octaveLine: string;
    beatLine: string;
    hitLine: string;
    hitGlow: string;
    rightNoteTop: string;
    rightNoteBottom: string;
    rightNoteBorder: string;
    rightNoteLabel: string;
    leftNoteTop: string;
    leftNoteBottom: string;
    leftNoteBorder: string;
    leftNoteLabel: string;
    waitGlow: string;
    waitBorder: string;
    hitParticles: string[];
    keyWhiteTarget: string;
    keyWhiteTargetBorder: string;
    keyBlackTarget: string;
    keyWhitePressed: string;
    keyBlackPressed: string;
    keyWhiteRight: string;
    keyWhiteLeft: string;
    keyBlackBase: string;
    keyBlackTop: string;
    keyShadow: string;
  };
}

export interface CharacterProfile {
  id: CharacterId;
  name: string;
  shortName: string;
  role: string;
  image: string;
  cardTint: string;
  accentColor: string;
  heartColors: string[];
  hasSnowflakes?: boolean;
  prankChance: number;
  praise: string[];
  chordPraise: string[];
  streakPraise: string[];
  nearMiss: string[];
  miss: string[];
  prank: string[];
  finish: string[];
}

export interface NoteEvent {
  id: string;
  midi: number;
  start: number; // seconds
  duration: number; // seconds
  velocity: number; // 0..1
  hand: 'right' | 'left';
  trackIndex: number;
}

export interface LearningGroup {
  index: number;
  start: number;
  end: number;
  notes: NoteEvent[];
  midiNumbers: number[]; // unique MIDI notes required simultaneously
}

export interface MidiSong {
  id: string;
  title: string;
  composer: string;
  difficulty: 'Легко' | 'Средне' | 'Сложно';
  bpm: number;
  duration: number;
  notes: NoteEvent[];
  isBuiltIn?: boolean;
}

export type ReactionKind = 'praise' | 'chord' | 'streak' | 'near_miss' | 'miss' | 'prank';

export interface CompanionReaction {
  id: number;
  characterId: CharacterId;
  kind: ReactionKind;
  message: string;
  showHearts: boolean;
  isPrank?: boolean;
  timestamp: number;
}

export type UserGender = 'girl' | 'boy';

export interface AppSettings {
  userName: string;
  userGender: UserGender;
  themeId: ThemeId;
  enabledCharacters: CharacterId[]; // checkbox selection pool
  focusedCharacter: CharacterSelection; // carousel selection ('none' disables companions)
  mixCharacters: boolean; // cycle through checked characters on hits
  enableBearPranks: boolean;
  playMode: PlayMode;
  handFilter: HandFilter;
  highlightGameKeys: boolean;
  noteLabelMode: NoteLabelMode;
  showPcKeys: boolean;
  keyboardRange: KeyboardRangeId;
  tempoScale: number; // 0.3..1.5
  volume: number; // 0..1
  soundEnabled: boolean;
  audioOutput: AudioOutputMode;
  gmInstrument: GmInstrumentId;
  midiOutputId: string;
}

export interface PlayStats {
  completedGroups: number;
  totalGroups: number;
  correctNotes: number;
  missCount: number;
  missedNotes: number;
  prankCount: number;
  streak: number;
  maxStreak: number;
  chordsHit: number;
}
