/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  FileArchive,
  GraduationCap,
  Monitor,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Upload,
  Usb,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BUILT_IN_SONGS } from './data/builtInSongs';
import { CHARACTER_LIST, CHARACTERS, formatPhrase, pickRandom } from './data/characters';
import { THEME_LIST, THEMES } from './data/themes';
import { buildLearningGroups, parseMidiFile } from './lib/midiParser';
import { formatTime, getMidiRange, PC_KEY_OFFSETS } from './lib/noteUtils';
import { pianoAudio } from './lib/pianoAudio';
import {
  connectWebMidi,
  isWebMidiSupported,
  MidiDeviceInfo,
  MidiOutputInfo,
  pickPreferredGmOutput,
} from './lib/webMidi';
import { LearningMenuModal } from './components/LearningMenuModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { BurstEvent, PianoStage } from './components/PianoStage';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SongCompleteModal } from './components/SongCompleteModal';
import { WindowsHelpModal } from './components/WindowsHelpModal';
import {
  AppSettings,
  CharacterId,
  CompanionReaction,
  MidiSong,
  PlayStats,
  ThemeId,
} from './types';

const STORAGE_KEY = 'neothesia_learning_settings_v1';

const DEFAULT_SETTINGS: AppSettings = {
  userName: '',
  userGender: 'girl',
  themeId: 'pink-zephyr',
  enabledCharacters: ['barbie', 'cheburashka', 'gena', 'masha_bear', 'funny_bear', 'ded_moroz'],
  focusedCharacter: 'barbie',
  mixCharacters: false,
  enableBearPranks: true,
  playMode: 'learn',
  handFilter: 'both',
  highlightGameKeys: true,
  noteLabelMode: 'solfege',
  showPcKeys: true,
  keyboardRange: 'standard',
  tempoScale: 1,
  volume: 0.72,
  soundEnabled: true,
  audioOutput: 'synth',
  gmInstrument: 'piano',
  midiOutputId: '',
};

function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const validGm =
      parsed.gmInstrument === 'piano' ||
      parsed.gmInstrument === 'celesta' ||
      parsed.gmInstrument === 'organ'
        ? parsed.gmInstrument
        : 'piano';
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      gmInstrument: validGm,
      userGender: parsed.userGender === 'boy' ? 'boy' : 'girl',
      themeId: parsed.themeId && THEMES[parsed.themeId] ? parsed.themeId : DEFAULT_SETTINGS.themeId,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function emptyStats(totalGroups: number): PlayStats {
  return {
    completedGroups: 0,
    totalGroups,
    correctNotes: 0,
    missCount: 0,
    missedNotes: 0,
    prankCount: 0,
    streak: 0,
    maxStreak: 0,
    chordsHit: 0,
  };
}

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(loadSettings);
  const [songs, setSongs] = useState<MidiSong[]>(BUILT_IN_SONGS);
  const [activeSongId, setActiveSongId] = useState<string>(BUILT_IN_SONGS[0].id);

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isWaiting, setIsWaiting] = useState<boolean>(false);
  const [waitingGroupIdx, setWaitingGroupIdx] = useState<number>(0);
  const [displayTime, setDisplayTime] = useState<number>(0);
  const [latchedMidis, setLatchedMidis] = useState<Set<number>>(() => new Set());
  const [activePressedMidis, setActivePressedMidis] = useState<Set<number>>(() => new Set());
  const [recentMissMidi, setRecentMissMidi] = useState<number | null>(null);
  const [burstEvents, setBurstEvents] = useState<BurstEvent[]>([]);
  const [reaction, setReaction] = useState<CompanionReaction | null>(null);
  const [pcBaseMidi, setPcBaseMidi] = useState<number>(60); // C4

  const [isMenuOpen, setIsMenuOpen] = useState<boolean>(false);
  const [isWinHelpOpen, setIsWinHelpOpen] = useState<boolean>(false);
  const [isCompleteOpen, setIsCompleteOpen] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [midiSupported] = useState<boolean>(() => isWebMidiSupported());
  const [midiDevices, setMidiDevices] = useState<MidiDeviceInfo[]>([]);
  const [midiOutputs, setMidiOutputs] = useState<MidiOutputInfo[]>([]);
  const midiCleanupRef = useRef<(() => void) | null>(null);

  const activeSong = useMemo(
    () => songs.find((s) => s.id === activeSongId) ?? songs[0],
    [songs, activeSongId]
  );

  const learningGroups = useMemo(
    () => buildLearningGroups(activeSong.notes, settings.handFilter, 0.055),
    [activeSong.notes, settings.handFilter]
  );

  const [stats, setStats] = useState<PlayStats>(() => emptyStats(learningGroups.length));

  const theme = THEMES[settings.themeId];
  const { min: minMidi, max: maxMidi } = useMemo(() => {
    const base = getMidiRange(settings.keyboardRange);
    if (settings.keyboardRange === 'full' || activeSong.notes.length === 0) return base;
    const filtered = activeSong.notes.filter(
      (n) => settings.handFilter === 'both' || n.hand === settings.handFilter
    );
    if (filtered.length === 0) return base;
    const songMin = Math.min(...filtered.map((n) => n.midi));
    const songMax = Math.max(...filtered.map((n) => n.midi));
    const min = songMin < base.min ? Math.max(21, Math.floor(songMin / 12) * 12) : base.min;
    const max = songMax > base.max ? Math.min(108, Math.ceil((songMax + 1) / 12) * 12) : base.max;
    return { ...base, min, max };
  }, [settings.keyboardRange, activeSong.notes, settings.handFilter]);

  // Refs for low-latency audio/canvas loop
  const currentTimeRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(false);
  const groupIndexRef = useRef<number>(0);
  const latchedMidisRef = useRef<Set<number>>(new Set());
  const watchNoteCursorRef = useRef<number>(0);
  const burstIdRef = useRef<number>(1);
  const reactionIdRef = useRef<number>(1);
  const lastReactionAtRef = useRef<number>(0);
  const gameHitIdsRef = useRef<Set<string>>(new Set());
  const gamePassedIdsRef = useRef<Set<string>>(new Set());
  const streakRef = useRef<number>(0);
  const reactionTimerRef = useRef<number | null>(null);
  const missFlashTimerRef = useRef<number | null>(null);
  const mixCursorRef = useRef<number>(0);
  const settingsRef = useRef<AppSettings>(settings);
  const learningGroupsRef = useRef(learningGroups);
  const activeSongRef = useRef(activeSong);
  const fileInputRef = useRef<HTMLInputElement>(null);

  settingsRef.current = settings;
  learningGroupsRef.current = learningGroups;
  activeSongRef.current = activeSong;
  isPlayingRef.current = isPlaying;

  // Apply CSS custom properties for active theme & persist settings
  useEffect(() => {
    const root = document.documentElement;
    for (const [key, val] of Object.entries(theme.cssVars)) {
      root.style.setProperty(key, val);
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', theme.cssVars['--bg-app']);
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage quota errors
    }
  }, [settings]);

  useEffect(() => {
    pianoAudio.setVolume(settings.volume);
    pianoAudio.setEnabled(settings.soundEnabled);
  }, [settings.volume, settings.soundEnabled]);

  // Pre-warm character portraits into Cache Storage so all characters show immediately offline
  useEffect(() => {
    if (typeof window === 'undefined' || !('caches' in window)) return;
    CHARACTER_LIST.forEach((char) => {
      fetch(char.image).catch(() => undefined);
    });
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const pushBurst = useCallback((midi: number, intensity: BurstEvent['intensity']) => {
    const id = burstIdRef.current++;
    setBurstEvents((prev) => [...prev.slice(-16), { id, midi, intensity }]);
  }, []);

  const pickCharacterForReaction = useCallback(
    (preferBearPrank = false): CharacterId | null => {
      const s = settingsRef.current;
      if (s.focusedCharacter === 'none') return null;

      if (preferBearPrank) {
        if (s.focusedCharacter === 'funny_bear' || s.focusedCharacter === 'masha_bear') {
          return s.focusedCharacter;
        }
        if (s.mixCharacters) {
          if (s.enabledCharacters.includes('funny_bear')) return 'funny_bear';
          if (s.enabledCharacters.includes('masha_bear')) return 'masha_bear';
        }
        return null;
      }

      if (s.mixCharacters && s.enabledCharacters.length > 0) {
        const id = s.enabledCharacters[mixCursorRef.current % s.enabledCharacters.length];
        mixCursorRef.current += 1;
        return id;
      }

      return s.focusedCharacter;
    },
    []
  );

  const triggerReaction = useCallback(
    (kind: CompanionReaction['kind'], streak?: number, force = false) => {
      const s = settingsRef.current;
      if (s.playMode === 'watch' || s.focusedCharacter === 'none') return;

      const nowMs = Date.now();
      // Keep plain praise visible long enough for children to finish reading instead of flickering
      if (!force && kind === 'praise' && nowMs - lastReactionAtRef.current < 1600) {
        return;
      }

      const isPrank = kind === 'prank';
      const charId = pickCharacterForReaction(isPrank);
      if (!charId) return;

      const profile = CHARACTERS[charId];
      let pool: string[] = profile.praise;
      if (kind === 'chord') pool = profile.chordPraise.length ? profile.chordPraise : profile.praise;
      else if (kind === 'streak') pool = profile.streakPraise.length ? profile.streakPraise : profile.praise;
      else if (kind === 'near_miss') pool = profile.nearMiss;
      else if (kind === 'miss') pool = profile.miss;
      else if (kind === 'prank') pool = profile.prank.length ? profile.prank : profile.miss;

      const msg = formatPhrase(pickRandom(pool), s.userName, s.userGender, streak);
      const showHearts = kind === 'praise' || kind === 'chord' || kind === 'streak' || kind === 'prank';

      lastReactionAtRef.current = nowMs;
      setReaction({
        id: reactionIdRef.current++,
        characterId: charId,
        kind,
        message: msg,
        showHearts,
        isPrank,
        timestamp: nowMs,
      });

      if (reactionTimerRef.current) window.clearTimeout(reactionTimerRef.current);
      // Generous reading time for kids (5.2s normal, 6.5s jokes)
      reactionTimerRef.current = window.setTimeout(() => {
        setReaction(null);
      }, isPrank ? 6500 : 5200);
    },
    [pickCharacterForReaction]
  );

  const resetPlayback = useCallback(
    (autoPlay = false) => {
      pianoAudio.stopAll();
      currentTimeRef.current = 0;
      groupIndexRef.current = 0;
      watchNoteCursorRef.current = 0;
      streakRef.current = 0;
      lastReactionAtRef.current = 0;
      gameHitIdsRef.current = new Set();
      gamePassedIdsRef.current = new Set();
      latchedMidisRef.current = new Set();
      setLatchedMidis(new Set());
      setWaitingGroupIdx(0);
      setIsWaiting(false);
      setDisplayTime(0);
      setReaction(null);
      setIsCompleteOpen(false);
      setStats(emptyStats(learningGroupsRef.current.length));
      setIsPlaying(autoPlay);
    },
    []
  );

  // Reset cursor when switching song or hand filter
  useEffect(() => {
    resetPlayback(false);
  }, [activeSongId, settings.handFilter, resetPlayback]);

  // Hide any active companion bubble when switching into Игра ('watch') mode
  useEffect(() => {
    if (settings.playMode === 'watch') {
      if (reactionTimerRef.current) window.clearTimeout(reactionTimerRef.current);
      setReaction(null);
    }
  }, [settings.playMode]);

  // Unified user note press handler (mouse, touch, PC keyboard, Web MIDI)
  const handleUserNoteOn = useCallback(
    (midi: number, velocity = 0.85, _source?: 'mouse' | 'touch' | 'pc' | 'midi') => {
      pianoAudio.unlock();
      pianoAudio.noteOn(midi, velocity);
      setActivePressedMidis((prev) => {
        const next = new Set(prev);
        next.add(midi);
        return next;
      });

      const s = settingsRef.current;
      const groups = learningGroupsRef.current;

      // Game ('watch') mode: real-time hit / miss analysis against falling notes!
      if (s.playMode === 'watch') {
        if (!isPlayingRef.current) {
          pushBurst(midi, 'normal');
          return;
        }
        const nowTime = currentTimeRef.current;
        const hitWindow = 0.42;
        const candidates = activeSongRef.current.notes.filter(
          (n) =>
            (s.handFilter === 'both' || n.hand === s.handFilter) &&
            !gameHitIdsRef.current.has(n.id) &&
            Math.abs(n.start - nowTime) <= hitWindow
        );
        const matched = candidates.find((n) => n.midi === midi);
        if (matched) {
          gameHitIdsRef.current.add(matched.id);
          pushBurst(midi, 'chord');
          const nextStreak = streakRef.current + 1;
          streakRef.current = nextStreak;
          setStats((prev) => ({
            ...prev,
            correctNotes: prev.correctNotes + 1,
            streak: nextStreak,
            maxStreak: Math.max(prev.maxStreak, nextStreak),
          }));
        } else {
          pushBurst(midi, 'miss');
          setRecentMissMidi(midi);
          if (missFlashTimerRef.current) window.clearTimeout(missFlashTimerRef.current);
          missFlashTimerRef.current = window.setTimeout(() => setRecentMissMidi(null), 380);
          streakRef.current = 0;
          setStats((prev) => ({
            ...prev,
            missCount: prev.missCount + 1,
            streak: 0,
          }));
        }
        return;
      }

      if (groups.length === 0 || groupIndexRef.current >= groups.length) {
        pushBurst(midi, 'normal');
        return;
      }

      const group = groups[groupIndexRef.current];
      const timeUntilGroup = group.start - currentTimeRef.current;

      // Ignore accidental presses way before the song starts playing
      if (!isPlayingRef.current && currentTimeRef.current < 0.05 && timeUntilGroup > 0.6) {
        pushBurst(midi, 'normal');
        return;
      }

      // Check if pressed key belongs to current required note/chord
      if (group.midiNumbers.includes(midi)) {
        // Only register if close to hit line or waiting
        if (timeUntilGroup > 0.85) {
          pushBurst(midi, 'normal');
          return;
        }

        const nextLatched = new Set(latchedMidisRef.current);
        nextLatched.add(midi);
        latchedMidisRef.current = nextLatched;
        setLatchedMidis(nextLatched);

        const allHit = group.midiNumbers.every((m) => nextLatched.has(m));
        if (allHit) {
          const isChord = group.midiNumbers.length >= 2;
          // Burst visual effects on ALL notes of the chord!
          for (const cm of group.midiNumbers) {
            pushBurst(cm, isChord ? 'chord' : 'normal');
          }

          const nextStreak = streakRef.current + 1;
          streakRef.current = nextStreak;
          const kind: CompanionReaction['kind'] =
            nextStreak > 0 && nextStreak % 5 === 0
              ? 'streak'
              : isChord
                ? 'chord'
                : 'praise';
          triggerReaction(kind, nextStreak);

          setStats((prev) => ({
            ...prev,
            completedGroups: prev.completedGroups + 1,
            correctNotes: prev.correctNotes + group.midiNumbers.length,
            streak: nextStreak,
            maxStreak: Math.max(prev.maxStreak, nextStreak),
            chordsHit: prev.chordsHit + (isChord ? 1 : 0),
          }));

          // Clear latched & advance playback right past this chord!
          latchedMidisRef.current = new Set();
          setLatchedMidis(new Set());
          const nextIdx = groupIndexRef.current + 1;
          groupIndexRef.current = nextIdx;
          setWaitingGroupIdx(nextIdx);
          setIsWaiting(false);

          // Advance slightly if waiting so falling notes flow immediately
          if (currentTimeRef.current < group.start) {
            currentTimeRef.current = group.start;
          }

          if (nextIdx >= groups.length) {
            window.setTimeout(() => {
              setIsPlaying(false);
              pianoAudio.playVictoryChime();
              setIsCompleteOpen(true);
            }, 650);
          } else if (!isPlayingRef.current) {
            setIsPlaying(true);
          }
        } else {
          // One note of a chord hit — waiting for the remaining chord notes!
          pushBurst(midi, 'normal');
        }
      } else {
        // Wrong key pressed while waiting or very close to target note
        if (timeUntilGroup <= 0.45) {
          pushBurst(midi, 'miss');
          setRecentMissMidi(midi);
          if (missFlashTimerRef.current) window.clearTimeout(missFlashTimerRef.current);
          missFlashTimerRef.current = window.setTimeout(() => setRecentMissMidi(null), 380);

          const minDist = Math.min(...group.midiNumbers.map((m) => Math.abs(m - midi)));
          const isNearMiss = minDist <= 2;

          // Check jokester bear prank chance!
          let shouldPrank = false;
          if (s.enableBearPranks && s.focusedCharacter !== 'none') {
            const candidateBear =
              s.focusedCharacter === 'funny_bear' || s.focusedCharacter === 'masha_bear'
                ? CHARACTERS[s.focusedCharacter]
                : s.mixCharacters && s.enabledCharacters.includes('funny_bear')
                  ? CHARACTERS.funny_bear
                  : s.mixCharacters && s.enabledCharacters.includes('masha_bear')
                    ? CHARACTERS.masha_bear
                    : null;
            if (candidateBear && Math.random() < candidateBear.prankChance) {
              shouldPrank = true;
            }
          }

          streakRef.current = 0;
          if (shouldPrank) {
            setStats((prev) => ({
              ...prev,
              missCount: prev.missCount + 1,
              prankCount: prev.prankCount + 1,
              streak: 0,
            }));
            triggerReaction('prank', undefined, true);
          } else {
            setStats((prev) => ({
              ...prev,
              missCount: prev.missCount + 1,
              streak: 0,
            }));
            triggerReaction(isNearMiss ? 'near_miss' : 'miss', undefined, true);
          }
        } else {
          pushBurst(midi, 'normal');
        }
      }
    },
    [pushBurst, triggerReaction]
  );

  const handleUserNoteOff = useCallback((midi: number) => {
    pianoAudio.noteOff(midi);
    setActivePressedMidis((prev) => {
      if (!prev.has(midi)) return prev;
      const next = new Set(prev);
      next.delete(midi);
      return next;
    });
  }, []);

  // Main song clock loop (separate from Canvas drawing for ultra-stable timing)
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();
    let lastUiSync = 0;

    const tick = (ts: number) => {
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;

      const s = settingsRef.current;
      const song = activeSongRef.current;
      const groups = learningGroupsRef.current;

      if (s.playMode === 'learn') {
        const idx = groupIndexRef.current;
        const currentGroup = idx < groups.length ? groups[idx] : null;
        if (currentGroup) {
          const nextTime = currentTimeRef.current + dt * s.tempoScale;
          if (nextTime >= currentGroup.start) {
            currentTimeRef.current = currentGroup.start;
            setIsWaiting(true);
            setWaitingGroupIdx(idx);
          } else {
            currentTimeRef.current = nextTime;
            setIsWaiting(false);
          }
        } else {
          currentTimeRef.current = Math.min(song.duration, currentTimeRef.current + dt * s.tempoScale);
        }
      } else {
        // Game ('watch') mode: play melody notes and track passed unhit notes (no companion phrases)
        const prevTime = currentTimeRef.current;
        const nextTime = prevTime + dt * s.tempoScale;
        currentTimeRef.current = nextTime;

        const filteredNotes = song.notes.filter((n) => s.handFilter === 'both' || n.hand === s.handFilter);
        while (
          watchNoteCursorRef.current < filteredNotes.length &&
          filteredNotes[watchNoteCursorRef.current].start <= nextTime
        ) {
          const note = filteredNotes[watchNoteCursorRef.current++];
          if (note.start >= prevTime - 0.12) {
            pianoAudio.noteOn(note.midi, note.velocity, note.duration / s.tempoScale);
            pushBurst(note.midi, 'normal');
          }
        }

        // Count notes that scrolled past the hit window without being pressed
        let newlyMissed = 0;
        for (const n of filteredNotes) {
          if (
            n.start < nextTime - 0.45 &&
            !gameHitIdsRef.current.has(n.id) &&
            !gamePassedIdsRef.current.has(n.id)
          ) {
            gamePassedIdsRef.current.add(n.id);
            newlyMissed++;
          }
        }
        if (newlyMissed > 0) {
          streakRef.current = 0;
          setStats((prev) => ({
            ...prev,
            missedNotes: prev.missedNotes + newlyMissed,
            streak: 0,
          }));
        }

        if (nextTime >= song.duration) {
          setIsPlaying(false);
          setDisplayTime(song.duration);
          pianoAudio.playVictoryChime();
          setIsCompleteOpen(true);
          return;
        }
      }

      if (ts - lastUiSync > 90) {
        lastUiSync = ts;
        setDisplayTime(currentTimeRef.current);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, pushBurst]);

  // Computer keyboard support (A–L + sharps, Z/X octave shift, Space play/pause)
  const noteOnRef = useRef(handleUserNoteOn);
  const noteOffRef = useRef(handleUserNoteOff);
  noteOnRef.current = handleUserNoteOn;
  noteOffRef.current = handleUserNoteOff;

  useEffect(() => {
    const downKeys = new Set<string>();

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        pianoAudio.unlock();
        setIsPlaying((p) => !p);
        return;
      }
      if (e.code === 'KeyZ') {
        setPcBaseMidi((b) => Math.max(24, b - 12));
        return;
      }
      if (e.code === 'KeyX') {
        setPcBaseMidi((b) => Math.min(84, b + 12));
        return;
      }
      if (e.repeat || downKeys.has(e.code)) return;
      const offset = PC_KEY_OFFSETS[e.code];
      if (typeof offset === 'number') {
        e.preventDefault();
        downKeys.add(e.code);
        noteOnRef.current(pcBaseMidi + offset, 0.85, 'pc');
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (!downKeys.has(e.code)) return;
      downKeys.delete(e.code);
      const offset = PC_KEY_OFFSETS[e.code];
      if (typeof offset === 'number') {
        noteOffRef.current(pcBaseMidi + offset);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [pcBaseMidi]);

  // Web MIDI API connection (inputs + outputs for GM Windows synth)
  const handleConnectMidi = useCallback(async () => {
    try {
      if (midiCleanupRef.current) {
        midiCleanupRef.current();
        midiCleanupRef.current = null;
      }
      const cleanup = await connectWebMidi(
        (midi, vel) => noteOnRef.current(midi, vel, 'midi'),
        (midi) => noteOffRef.current(midi),
        (devs) => setMidiDevices(devs),
        (outs) => setMidiOutputs(outs)
      );
      midiCleanupRef.current = cleanup;
    } catch {
      setMidiDevices([]);
      setMidiOutputs([]);
    }
  }, []);

  // Keep pianoAudio output engine synced with selected mode, GM instrument, and MIDI output port
  useEffect(() => {
    const preferred = pickPreferredGmOutput(midiOutputs, settings.midiOutputId);
    pianoAudio.setOutputConfig(
      settings.audioOutput,
      settings.gmInstrument,
      preferred
    );
  }, [settings.audioOutput, settings.gmInstrument, settings.midiOutputId, midiOutputs]);

  // If user saved GM mode, try connecting Web MIDI once on mount to find Microsoft GS Wavetable Synth
  useEffect(() => {
    if (settings.audioOutput === 'gm' && midiSupported && midiOutputs.length === 0) {
      handleConnectMidi();
    }
  }, [settings.audioOutput, midiSupported, midiOutputs.length, handleConnectMidi]);

  useEffect(() => {
    return () => {
      if (midiCleanupRef.current) midiCleanupRef.current();
      if (reactionTimerRef.current) window.clearTimeout(reactionTimerRef.current);
      if (missFlashTimerRef.current) window.clearTimeout(missFlashTimerRef.current);
      pianoAudio.stopAll();
    };
  }, []);

  // Seek / scrub timeline
  const handleSeek = (newTime: number) => {
    pianoAudio.stopAll();
    currentTimeRef.current = newTime;
    setDisplayTime(newTime);
    latchedMidisRef.current = new Set();
    setLatchedMidis(new Set());
    setIsWaiting(false);

    const groups = learningGroupsRef.current;
    const nextIdx = groups.findIndex((g) => g.start >= newTime - 0.05);
    const resolvedIdx = nextIdx === -1 ? groups.length : nextIdx;
    groupIndexRef.current = resolvedIdx;
    setWaitingGroupIdx(resolvedIdx);

    const filtered = activeSongRef.current.notes.filter(
      (n) => settingsRef.current.handFilter === 'both' || n.hand === settingsRef.current.handFilter
    );
    const nextWatch = filtered.findIndex((n) => n.start >= newTime - 0.05);
    watchNoteCursorRef.current = nextWatch === -1 ? filtered.length : nextWatch;
    gameHitIdsRef.current = new Set();
    gamePassedIdsRef.current = new Set();
  };

  // Upload custom .mid file
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);
    try {
      const buf = await file.arrayBuffer();
      const parsed = parseMidiFile(buf, file.name);
      setSongs((prev) => [parsed, ...prev]);
      setActiveSongId(parsed.id);
      setIsPlaying(false);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Не удалось прочитать MIDI-файл.');
    }
  };

  const handleTogglePlay = () => {
    pianoAudio.unlock();
    if (currentTimeRef.current >= activeSong.duration - 0.1 || waitingGroupIdx >= learningGroups.length) {
      resetPlayback(true);
      return;
    }
    setIsPlaying((p) => !p);
  };

  const handleStartFromMenu = () => {
    setIsMenuOpen(false);
    pianoAudio.unlock();
    resetPlayback(true);
  };

  const waitingGroup =
    settings.playMode === 'learn' && waitingGroupIdx < learningGroups.length
      ? learningGroups[waitingGroupIdx]
      : null;

  const progressPct = Math.min(100, (displayTime / Math.max(1, activeSong.duration)) * 100);
  const currentCharLabel =
    settings.focusedCharacter === 'none'
      ? 'Без персонажа'
      : settings.mixCharacters
        ? `Микс (${settings.enabledCharacters.length})`
        : CHARACTERS[settings.focusedCharacter].shortName;

  return (
    <div
      className="h-screen min-h-[600px] w-full flex flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--bg-app)', color: 'var(--ink-primary)' }}
    >
      {/* Hidden MIDI File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".mid,.midi"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Zone-disciplined Top Bar (single line, clean 3 zones) */}
      <header
        className="shrink-0 flex items-center justify-between gap-6 px-4 sm:px-6 h-14 border-b"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {/* Zone 1: Wordmark */}
        <div className="font-display text-lg font-semibold tracking-tight whitespace-nowrap shrink-0">
          Неотезия
        </div>

        {/* Zone 2: Clean concise actions & theme swatches */}
        <nav className="flex items-center gap-4 sm:gap-6 min-w-0">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-75"
            style={{ color: 'var(--ink-secondary)' }}
          >
            <Upload size={15} />
            <span className="hidden sm:inline">Загрузить MIDI</span>
            <span className="sm:hidden">MIDI</span>
          </button>

          <button
            type="button"
            onClick={() => setIsWinHelpOpen(true)}
            className="inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-75"
            style={{ color: 'var(--ink-secondary)' }}
          >
            {midiDevices.length > 0 ? <Usb size={15} style={{ color: 'var(--accent)' }} /> : <Monitor size={15} />}
            <span className="hidden md:inline">
              {midiDevices.length > 0 ? 'MIDI подключён' : 'Для Windows'}
            </span>
          </button>

          <PWAInstallButton />

          {/* Compact Theme Switcher Dots */}
          <div className="hidden xl:flex items-center gap-1.5 pl-2 border-l" style={{ borderColor: 'var(--border-subtle)' }}>
            {THEME_LIST.map((t) => {
              const active = settings.themeId === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  title={t.name}
                  aria-label={`Тема: ${t.name}`}
                  onClick={() => updateSettings({ themeId: t.id as ThemeId })}
                  className="w-5 h-5 rounded-full cursor-pointer transition-transform hover:scale-110"
                  style={{
                    background: `linear-gradient(135deg, ${t.previewSwatches[0]} 20%, ${t.previewSwatches[1]} 100%)`,
                    border: active ? `2px solid ${t.cssVars['--accent']}` : '1px solid rgba(0,0,0,0.18)',
                    transform: active ? 'scale(1.12)' : 'scale(1)',
                  }}
                />
              );
            })}
          </div>
        </nav>

        {/* Zone 3: Download ZIP, Offline HTML, and Primary Обучение CTA */}
        <div className="flex items-center gap-2 shrink-0">
          {typeof window !== 'undefined' && window.location.protocol !== 'file:' && (
            <>
              <a
                href="/downloads/neothesia-project.zip"
                download="neothesia-project.zip"
                title="Скачать весь проект в ZIP (для GitHub и сборки .exe)"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:opacity-85"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--ink-primary)',
                }}
              >
                <FileArchive size={15} style={{ color: 'var(--accent)' }} />
                <span className="hidden sm:inline">Скачать ZIP</span>
                <span className="sm:hidden">ZIP</span>
              </a>

              <a
                href="/downloads/neothesia-offline.html"
                download="neothesia-offline.html"
                title="Скачать один HTML-файл для игры оффлайн без интернета"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:opacity-85"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--ink-primary)',
                }}
              >
                <Download size={15} style={{ color: 'var(--accent)' }} />
                <span className="hidden sm:inline">Оффлайн HTML</span>
                <span className="sm:hidden">HTML</span>
              </a>
            </>
          )}

          <button
            type="button"
            onClick={() => setIsMenuOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-transform hover:scale-[1.02]"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-ink)',
            }}
          >
            <GraduationCap size={16} />
            Обучение
          </button>
        </div>
      </header>

      {/* Compact Workspace Toolbar */}
      <div
        className="shrink-0 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 sm:px-6 py-2.5 border-b"
        style={{
          backgroundColor: 'var(--bg-surface-soft)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {/* Left: Playback controls + Song selector */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={handleTogglePlay}
            aria-label={isPlaying ? 'Пауза' : 'Старт'}
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 cursor-pointer transition-transform hover:scale-105"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-ink)',
            }}
          >
            {isPlaying ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" className="ml-0.5" />}
          </button>

          <button
            type="button"
            onClick={() => resetPlayback(false)}
            aria-label="С начала"
            className="w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--ink-primary)',
            }}
          >
            <RotateCcw size={15} />
          </button>

          <select
            aria-label="Выбор мелодии"
            value={activeSongId}
            onChange={(e) => setActiveSongId(e.target.value)}
            className="h-9 px-3 rounded-xl border text-xs sm:text-sm font-medium max-w-[210px] sm:max-w-[250px] truncate cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--ink-primary)',
            }}
          >
            {songs.map((song) => (
              <option key={song.id} value={song.id}>
                {song.title} ({song.difficulty})
              </option>
            ))}
          </select>

          {/* Compact timeline progress */}
          <div className="hidden xl:flex items-center gap-2 w-40 ml-1">
            <span className="text-[11px] font-mono-num shrink-0" style={{ color: 'var(--ink-secondary)' }}>
              {formatTime(displayTime)}
            </span>
            <input
              type="range"
              aria-label="Перемотка мелодии"
              min={0}
              max={activeSong.duration}
              step={0.1}
              value={displayTime}
              onChange={(e) => handleSeek(Number(e.target.value))}
              className="piano-slider flex-1"
            />
            <span className="text-[11px] font-mono-num shrink-0" style={{ color: 'var(--ink-muted)' }}>
              {formatTime(activeSong.duration)}
            </span>
          </div>
        </div>

        {/* Center/Right: Mode quick switch, Tempo, Sound, quiet unboxed metadata */}
        <div className="flex items-center gap-3 sm:gap-4 text-xs">
          {/* Interactive Mode Switch */}
          <div
            className="flex items-center p-0.5 rounded-xl border"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <button
              type="button"
              onClick={() => updateSettings({ playMode: 'learn' })}
              className="px-2.5 py-1 rounded-lg font-medium whitespace-nowrap cursor-pointer transition-colors"
              style={{
                backgroundColor: settings.playMode === 'learn' ? 'var(--accent-soft)' : 'transparent',
                color: settings.playMode === 'learn' ? 'var(--accent)' : 'var(--ink-secondary)',
              }}
            >
              Ждёт нажатия
            </button>
            <button
              type="button"
              onClick={() => updateSettings({ playMode: 'watch' })}
              className="px-2.5 py-1 rounded-lg font-medium whitespace-nowrap cursor-pointer transition-colors"
              style={{
                backgroundColor: settings.playMode === 'watch' ? 'var(--accent-soft)' : 'transparent',
                color: settings.playMode === 'watch' ? 'var(--accent)' : 'var(--ink-secondary)',
              }}
            >
              Игра
            </button>
          </div>

          {/* Accompaniment On/Off Toggle (off = learn & check melody only) */}
          <button
            type="button"
            onClick={() =>
              updateSettings({
                handFilter: settings.handFilter === 'right' ? 'both' : 'right',
              })
            }
            title={
              settings.handFilter === 'right'
                ? 'Аккомпанемент выключен: играется и проверяется только мелодия'
                : 'Нажмите, чтобы выключить аккомпанемент и учить только мелодию'
            }
            className="px-2.5 py-1 rounded-xl font-medium whitespace-nowrap cursor-pointer transition-colors border shrink-0"
            style={{
              backgroundColor:
                settings.handFilter === 'right' ? 'var(--bg-surface)' : 'var(--accent-soft)',
              color:
                settings.handFilter === 'right' ? 'var(--ink-secondary)' : 'var(--accent)',
              borderColor:
                settings.handFilter === 'right' ? 'var(--border-subtle)' : 'var(--accent)',
            }}
          >
            {settings.handFilter === 'right' ? 'Без аккомп.' : 'Аккомп.'}
          </button>

          {/* Tempo Slider */}
          <label className="hidden sm:flex items-center gap-2 whitespace-nowrap" style={{ color: 'var(--ink-secondary)' }}>
            <span>Темп</span>
            <input
              type="range"
              min={0.4}
              max={1.4}
              step={0.05}
              value={settings.tempoScale}
              onChange={(e) => updateSettings({ tempoScale: Number(e.target.value) })}
              className="piano-slider w-20"
            />
            <span className="font-mono-num w-9 text-right" style={{ color: 'var(--ink-primary)' }}>
              {Math.round(settings.tempoScale * 100)}%
            </span>
          </label>

          {/* Quiet Unboxed Stats with LIVE Accuracy */}
          <div className="hidden md:flex items-center gap-2 whitespace-nowrap tabular-nums" style={{ color: 'var(--ink-secondary)' }}>
            <span>
              {settings.userName.trim() || (settings.userGender === 'girl' ? 'Подруга' : 'Друг')}
            </span>
            <span aria-hidden="true" style={{ color: 'var(--ink-muted)' }}>·</span>
            <span>{currentCharLabel}</span>
            {(() => {
              const misses =
                settings.playMode === 'watch'
                  ? stats.missCount + stats.missedNotes
                  : stats.missCount;
              const denom = stats.correctNotes + misses;
              const liveAcc = denom > 0 ? `${Math.round((stats.correctNotes / denom) * 100)}%` : '—';
              return (
                <>
                  {settings.playMode === 'learn' && (
                    <>
                      <span aria-hidden="true" style={{ color: 'var(--ink-muted)' }}>·</span>
                      <span>
                        {stats.completedGroups}/{stats.totalGroups}
                      </span>
                    </>
                  )}
                  <span aria-hidden="true" style={{ color: 'var(--ink-muted)' }}>·</span>
                  <span>Точн. {liveAcc}</span>
                  <span aria-hidden="true" style={{ color: 'var(--ink-muted)' }}>·</span>
                  <span>Серия {stats.streak}</span>
                </>
              );
            })()}
          </div>

          {/* Settings button (always accessible during play or pause) */}
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setIsMenuOpen(true);
            }}
            title="Открыть настройки (тема, персонаж, имя, руки, подписи нот)"
            aria-label="Настройки"
            className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg border font-medium whitespace-nowrap cursor-pointer transition-colors shrink-0 hover:opacity-85"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--ink-primary)',
            }}
          >
            <Settings size={14} style={{ color: 'var(--accent)' }} />
            <span>Настройки</span>
          </button>

          {/* Sound Toggle */}
          <button
            type="button"
            aria-label={settings.soundEnabled ? 'Выключить звук' : 'Включить звук'}
            onClick={() => updateSettings({ soundEnabled: !settings.soundEnabled })}
            className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer transition-colors shrink-0"
            style={{
              backgroundColor: 'var(--bg-surface)',
              color: settings.soundEnabled ? 'var(--ink-primary)' : 'var(--ink-muted)',
            }}
          >
            {settings.soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
          </button>
        </div>
      </div>

      {/* Subtle thin progress hairline */}
      <div className="h-[3px] w-full shrink-0" style={{ backgroundColor: 'var(--border-subtle)' }}>
        <div
          className="h-full transition-[width] duration-150"
          style={{ width: `${progressPct}%`, backgroundColor: 'var(--accent)' }}
        />
      </div>

      {/* Inline MIDI Upload Error Banner */}
      {uploadError && (
        <div
          className="px-6 py-2 text-xs font-medium flex items-center justify-between border-b"
          style={{
            backgroundColor: '#fff1f2',
            color: '#be123c',
            borderColor: '#fecdd3',
          }}
        >
          <span>{uploadError}</span>
          <button type="button" onClick={() => setUploadError(null)} className="underline cursor-pointer">
            Скрыть
          </button>
        </div>
      )}

      {/* Main Neothesia-Style Falling Notes & Piano Stage */}
      <main className="flex-1 min-h-0 flex flex-col">
        <PianoStage
          song={activeSong}
          theme={theme}
          playMode={settings.playMode}
          handFilter={settings.handFilter}
          highlightGameKeys={settings.highlightGameKeys}
          noteLabelMode={settings.noteLabelMode}
          showPcKeys={settings.showPcKeys}
          minMidi={minMidi}
          maxMidi={maxMidi}
          pcBaseMidi={pcBaseMidi}
          currentTimeRef={currentTimeRef}
          isPlaying={isPlaying}
          isWaiting={isWaiting}
          waitingGroup={waitingGroup}
          latchedMidis={latchedMidis}
          activePressedMidis={activePressedMidis}
          recentMissMidi={recentMissMidi}
          burstEvents={burstEvents}
          reaction={settings.playMode === 'watch' ? null : reaction}
          onUserNoteOn={handleUserNoteOn}
          onUserNoteOff={handleUserNoteOff}
        />
      </main>

      {/* Modals */}
      <LearningMenuModal
        isOpen={isMenuOpen}
        settings={settings}
        midiOutputs={midiOutputs}
        onRequestGmOutputs={handleConnectMidi}
        onPreviewSound={() => {
          pianoAudio.unlock();
          pianoAudio.previewInstrument();
        }}
        onChange={updateSettings}
        onStart={handleStartFromMenu}
        onClose={() => setIsMenuOpen(false)}
      />

      <WindowsHelpModal
        isOpen={isWinHelpOpen}
        midiSupported={midiSupported}
        midiDevices={midiDevices}
        onConnectMidi={handleConnectMidi}
        onClose={() => setIsWinHelpOpen(false)}
      />

      <SongCompleteModal
        isOpen={isCompleteOpen}
        songTitle={activeSong.title}
        playMode={settings.playMode}
        userName={settings.userName}
        userGender={settings.userGender}
        focusedCharacter={settings.focusedCharacter}
        stats={stats}
        onReplay={() => resetPlayback(true)}
        onOpenMenu={() => {
          setIsCompleteOpen(false);
          setIsMenuOpen(true);
        }}
        onClose={() => setIsCompleteOpen(false)}
      />

      <OfflineIndicator />
    </div>
  );
}
