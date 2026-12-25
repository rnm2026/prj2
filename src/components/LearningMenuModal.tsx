import React, { useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Music,
  Play,
  SlidersHorizontal,
  UserRound,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { CHARACTER_LIST, CHARACTERS, formatPhrase } from '../data/characters';
import { THEME_LIST } from '../data/themes';
import { GM_INSTRUMENTS } from '../lib/pianoAudio';
import { MidiOutputInfo } from '../lib/webMidi';
import {
  AppSettings,
  AudioOutputMode,
  CharacterId,
  CharacterSelection,
  GmInstrumentId,
  HandFilter,
  KeyboardRangeId,
  NoteLabelMode,
  PlayMode,
  ThemeId,
  UserGender,
} from '../types';

interface LearningMenuModalProps {
  isOpen: boolean;
  settings: AppSettings;
  midiOutputs: MidiOutputInfo[];
  onRequestGmOutputs: () => void;
  onPreviewSound: () => void;
  onChange: (patch: Partial<AppSettings>) => void;
  onStart: () => void;
  onClose: () => void;
}

export const LearningMenuModal: React.FC<LearningMenuModalProps> = ({
  isOpen,
  settings,
  midiOutputs,
  onRequestGmOutputs,
  onPreviewSound,
  onChange,
  onStart,
  onClose,
}) => {
  const carouselRef = useRef<HTMLDivElement>(null);
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});

  if (!isOpen) return null;

  const scrollCarousel = (dir: -1 | 1) => {
    const el = carouselRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * 240, behavior: 'smooth' });
  };

  const handleSelectCharacter = (sel: CharacterSelection) => {
    if (sel === 'none') {
      onChange({ focusedCharacter: 'none' });
    } else {
      const nextEnabled = settings.enabledCharacters.includes(sel)
        ? settings.enabledCharacters
        : [...settings.enabledCharacters, sel];
      onChange({ focusedCharacter: sel, enabledCharacters: nextEnabled });
    }
  };

  const handleToggleCharacterCheckbox = (id: CharacterId) => {
    const exists = settings.enabledCharacters.includes(id);
    let next: CharacterId[];
    if (exists) {
      next = settings.enabledCharacters.filter((c) => c !== id);
    } else {
      next = [...settings.enabledCharacters, id];
    }

    if (next.length === 0) {
      onChange({ enabledCharacters: [], focusedCharacter: 'none' });
    } else {
      const nextFocused =
        settings.focusedCharacter === 'none' || !next.includes(settings.focusedCharacter)
          ? next[0]
          : settings.focusedCharacter;
      onChange({ enabledCharacters: next, focusedCharacter: nextFocused });
    }
  };

  const activePreviewChar =
    settings.focusedCharacter !== 'none' ? CHARACTERS[settings.focusedCharacter] : null;
  const previewGreeting = activePreviewChar
    ? formatPhrase(activePreviewChar.praise[0], settings.userName, settings.userGender)
    : `Привет, ${settings.userName.trim() || (settings.userGender === 'girl' ? 'подруга' : 'друг')}! Персонажи скрыты, только пианино и ноты.`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      style={{ backgroundColor: 'rgba(20, 12, 18, 0.42)', backdropFilter: 'blur(6px)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="learning-menu-title"
    >
      <div
        className="animate-modal-enter relative w-full max-w-[960px] max-h-[92vh] overflow-y-auto rounded-3xl border flex flex-col"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-float)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="sticky top-0 z-20 flex items-center justify-between gap-4 px-6 py-4 border-b"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div>
            <h2
              id="learning-menu-title"
              className="font-display text-xl sm:text-2xl font-semibold tracking-tight"
              style={{ color: 'var(--ink-primary)' }}
            >
              Обучение и настройка
            </h2>
            <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
              Введи имя, выбери персонажей и тему — и можно играть
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть меню"
            className="w-10 h-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer shrink-0"
            style={{
              backgroundColor: 'var(--bg-surface-soft)',
              color: 'var(--ink-primary)',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-6">
          {/* Row 1: Name Input + Gender Toggle + Greeting Preview */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-4">
              <label
                htmlFor="player-name-input"
                className="flex items-center gap-2 text-sm font-semibold mb-2"
                style={{ color: 'var(--ink-primary)' }}
              >
                <UserRound size={15} style={{ color: 'var(--accent)' }} />
                Как тебя зовут?
              </label>
              <input
                id="player-name-input"
                type="text"
                maxLength={24}
                value={settings.userName}
                onChange={(e) => onChange({ userName: e.target.value })}
                placeholder={settings.userGender === 'girl' ? 'Например: Аня, Соня...' : 'Например: Миша, Дима...'}
                className="w-full h-11 px-4 rounded-xl border text-sm font-medium outline-none transition-colors"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--ink-primary)',
                }}
              />
            </div>

            <div className="md:col-span-3">
              <div className="text-sm font-semibold mb-2" style={{ color: 'var(--ink-primary)' }}>
                Кто играет?
              </div>
              <div
                className="grid grid-cols-2 p-1 rounded-xl gap-1 h-11"
                style={{ backgroundColor: 'var(--bg-app)', border: '1px solid var(--border-subtle)' }}
              >
                {(
                  [
                    ['girl', 'Девочка'],
                    ['boy', 'Мальчик'],
                  ] as [UserGender, string][]
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onChange({ userGender: val })}
                    className="h-full px-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: settings.userGender === val ? 'var(--bg-surface)' : 'transparent',
                      color: settings.userGender === val ? 'var(--accent)' : 'var(--ink-secondary)',
                      boxShadow: settings.userGender === val ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div
              className="md:col-span-5 rounded-2xl px-4 py-2.5 border flex items-center gap-3 min-h-[44px]"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div
                className="w-11 h-11 rounded-xl overflow-hidden shrink-0 flex items-center justify-center border"
                style={{
                  backgroundColor: activePreviewChar ? activePreviewChar.cardTint : 'var(--bg-surface-soft)',
                  borderColor: 'rgba(0,0,0,0.06)',
                }}
              >
                {activePreviewChar && !imgErrors[activePreviewChar.id] ? (
                  <img
                    src={activePreviewChar.image}
                    alt={activePreviewChar.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <Music size={18} style={{ color: 'var(--ink-muted)' }} />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-medium" style={{ color: 'var(--ink-muted)' }}>
                  {activePreviewChar ? activePreviewChar.name : 'Тихий режим'}
                  <span aria-hidden="true"> · </span>
                  <span>пример фразы</span>
                </div>
                <p
                  className="text-sm font-medium leading-snug truncate"
                  style={{ color: 'var(--ink-primary)' }}
                >
                  «{previewGreeting}»
                </p>
              </div>
            </div>
          </div>

          {/* Row 2: Smooth Character Carousel */}
          <div>
            <div className="flex items-center justify-between gap-3 mb-3">
              <div>
                <h3 className="text-sm sm:text-base font-semibold" style={{ color: 'var(--ink-primary)' }}>
                  Выбор персонажа
                </h3>
                <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
                  Листай карточки и отмечай тех, кто будет появляться с лайком и сердечками
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => scrollCarousel(-1)}
                  aria-label="Предыдущий персонаж"
                  className="w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer transition-colors"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--ink-primary)',
                  }}
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  type="button"
                  onClick={() => scrollCarousel(1)}
                  aria-label="Следующий персонаж"
                  className="w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer transition-colors"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--ink-primary)',
                  }}
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            </div>

            <div
              ref={carouselRef}
              className="flex gap-3.5 overflow-x-auto pb-2 snap-x snap-mandatory no-scrollbar"
            >
              {CHARACTER_LIST.map((char) => {
                const isFocused = settings.focusedCharacter === char.id;
                const isChecked = settings.enabledCharacters.includes(char.id);
                return (
                  <button
                    key={char.id}
                    type="button"
                    onClick={() => handleSelectCharacter(char.id)}
                    className="snap-start shrink-0 w-[166px] sm:w-[176px] text-left rounded-2xl p-2.5 border transition-transform cursor-pointer hover:-translate-y-0.5 flex flex-col"
                    style={{
                      backgroundColor: isFocused ? char.cardTint : 'var(--bg-app)',
                      borderColor: isFocused ? char.accentColor : 'var(--border-subtle)',
                      boxShadow: isFocused ? `0 0 0 2px ${char.accentColor}33` : 'none',
                    }}
                  >
                    <div
                      className="relative w-full aspect-square rounded-xl overflow-hidden mb-2.5 border"
                      style={{
                        backgroundColor: char.cardTint,
                        borderColor: 'rgba(0,0,0,0.06)',
                      }}
                    >
                      {!imgErrors[char.id] ? (
                        <img
                          src={char.image}
                          alt={char.name}
                          referrerPolicy="no-referrer"
                          onError={() => setImgErrors((p) => ({ ...p, [char.id]: true }))}
                          className="w-full h-full object-cover object-top"
                        />
                      ) : (
                        <div
                          className="w-full h-full flex items-center justify-center font-display text-3xl font-semibold"
                          style={{ color: char.accentColor }}
                        >
                          {char.shortName.slice(0, 1)}
                        </div>
                      )}

                      {isFocused && (
                        <span
                          className="absolute top-2 right-2 w-6 h-6 rounded-full flex items-center justify-center shadow-sm"
                          style={{ backgroundColor: char.accentColor, color: '#ffffff' }}
                        >
                          <Check size={14} strokeWidth={3} />
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-1">
                      <span
                        className="text-sm font-semibold truncate"
                        style={{ color: 'var(--ink-primary)' }}
                      >
                        {char.shortName}
                      </span>
                      {isChecked && settings.mixCharacters && (
                        <span className="text-[11px] font-medium" style={{ color: char.accentColor }}>
                          В миксе
                        </span>
                      )}
                    </div>
                    <span
                      className="text-[11px] leading-snug mt-0.5 line-clamp-2"
                      style={{ color: 'var(--ink-secondary)' }}
                    >
                      {char.role}
                    </span>
                  </button>
                );
              })}

              {/* "Without character" card */}
              <button
                type="button"
                onClick={() => handleSelectCharacter('none')}
                className="snap-start shrink-0 w-[166px] sm:w-[176px] text-left rounded-2xl p-2.5 border transition-transform cursor-pointer hover:-translate-y-0.5 flex flex-col"
                style={{
                  backgroundColor:
                    settings.focusedCharacter === 'none' ? 'var(--bg-surface-soft)' : 'var(--bg-app)',
                  borderColor:
                    settings.focusedCharacter === 'none' ? 'var(--accent)' : 'var(--border-subtle)',
                  boxShadow:
                    settings.focusedCharacter === 'none' ? '0 0 0 2px var(--accent-soft)' : 'none',
                }}
              >
                <div
                  className="relative w-full aspect-square rounded-xl mb-2.5 border flex flex-col items-center justify-center gap-2"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <VolumeX size={34} strokeWidth={1.6} style={{ color: 'var(--ink-muted)' }} />
                  <span className="text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
                    Только ноты
                  </span>
                  {settings.focusedCharacter === 'none' && (
                    <span
                      className="absolute top-2 right-2 w-6 h-6 rounded-full flex items-center justify-center"
                      style={{ backgroundColor: 'var(--accent)', color: '#ffffff' }}
                    >
                      <Check size={14} strokeWidth={3} />
                    </span>
                  )}
                </div>
                <span className="text-sm font-semibold" style={{ color: 'var(--ink-primary)' }}>
                  Без персонажа
                </span>
                <span className="text-[11px] leading-snug mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
                  Спокойный режим без всплывающих героев
                </span>
              </button>
            </div>

            {/* Checkbox pool for selecting multiple characters & bear pranks */}
            <div
              className="mt-3 pt-3 border-t flex flex-col gap-3"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <span className="text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                  Отметь персонажей (чекбоксы):
                </span>
                {CHARACTER_LIST.map((char) => {
                  const checked = settings.enabledCharacters.includes(char.id);
                  return (
                    <label
                      key={char.id}
                      className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer select-none whitespace-nowrap"
                      style={{ color: 'var(--ink-primary)' }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleToggleCharacterCheckbox(char.id)}
                        className="w-4 h-4 rounded cursor-pointer accent-pink-600"
                        style={{ accentColor: char.accentColor }}
                      />
                      <span>{char.shortName}</span>
                    </label>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                <label
                  className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer select-none"
                  style={{ color: 'var(--ink-primary)' }}
                >
                  <input
                    type="checkbox"
                    checked={settings.mixCharacters}
                    onChange={(e) => onChange({ mixCharacters: e.target.checked })}
                    className="w-4 h-4 cursor-pointer"
                    style={{ accentColor: 'var(--accent)' }}
                  />
                  <span>Чередовать всех отмеченных персонажей по очереди</span>
                </label>

                <label
                  className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer select-none"
                  style={{ color: 'var(--ink-primary)' }}
                >
                  <input
                    type="checkbox"
                    checked={settings.enableBearPranks}
                    onChange={(e) => onChange({ enableBearPranks: e.target.checked })}
                    className="w-4 h-4 cursor-pointer"
                    style={{ accentColor: '#c2410c' }}
                  />
                  <span>Приколы медведя (иногда лишний лайк на промахе)</span>
                </label>
              </div>
            </div>
          </div>

          {/* Row 3: Themes */}
          <div>
            <h3 className="text-sm sm:text-base font-semibold mb-2.5" style={{ color: 'var(--ink-primary)' }}>
              Тема оформления
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
              {THEME_LIST.map((t) => {
                const active = settings.themeId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onChange({ themeId: t.id as ThemeId })}
                    className="text-left rounded-2xl p-3 border transition-transform cursor-pointer hover:-translate-y-0.5"
                    style={{
                      backgroundColor: active ? 'var(--bg-surface-soft)' : 'var(--bg-app)',
                      borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                      boxShadow: active ? '0 0 0 2px var(--accent-soft)' : 'none',
                    }}
                  >
                    <div className="flex items-center gap-1.5 mb-2">
                      {t.previewSwatches.map((hex, i) => (
                        <span
                          key={i}
                          className="w-5 h-5 rounded-full border"
                          style={{ backgroundColor: hex, borderColor: 'rgba(0,0,0,0.1)' }}
                        />
                      ))}
                    </div>
                    <div className="text-xs font-semibold truncate" style={{ color: 'var(--ink-primary)' }}>
                      {t.name}
                    </div>
                    <div className="text-[11px] truncate" style={{ color: 'var(--ink-muted)' }}>
                      {t.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Row 4: Practice Settings */}
          <div
            className="pt-4 border-t grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold mb-2" style={{ color: 'var(--ink-secondary)' }}>
                <SlidersHorizontal size={13} />
                Режим игры
              </div>
              <div
                className="grid grid-cols-2 p-1 rounded-xl gap-1"
                style={{ backgroundColor: 'var(--bg-app)' }}
              >
                {(
                  [
                    ['learn', 'Обучение'],
                    ['watch', 'Игра'],
                  ] as [PlayMode, string][]
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onChange({ playMode: val })}
                    className="py-1.5 px-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: settings.playMode === val ? 'var(--bg-surface)' : 'transparent',
                      color: settings.playMode === val ? 'var(--accent)' : 'var(--ink-secondary)',
                      boxShadow: settings.playMode === val ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold mb-2" style={{ color: 'var(--ink-secondary)' }}>
                Выбор рук
              </div>
              <div
                className="grid grid-cols-3 p-1 rounded-xl gap-1"
                style={{ backgroundColor: 'var(--bg-app)' }}
              >
                {(
                  [
                    ['both', 'Обе'],
                    ['right', 'Правая'],
                    ['left', 'Левая'],
                  ] as [HandFilter, string][]
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onChange({ handFilter: val })}
                    className="py-1.5 px-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: settings.handFilter === val ? 'var(--bg-surface)' : 'transparent',
                      color: settings.handFilter === val ? 'var(--accent)' : 'var(--ink-secondary)',
                      boxShadow: settings.handFilter === val ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="text-[11px] mt-1.5" style={{ color: 'var(--ink-muted)' }}>
                Правая — мелодия, левая — аккомпанемент
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold mb-2" style={{ color: 'var(--ink-secondary)' }}>
                Подписи нот
              </div>
              <div
                className="grid grid-cols-3 p-1 rounded-xl gap-1"
                style={{ backgroundColor: 'var(--bg-app)' }}
              >
                {(
                  [
                    ['solfege', 'До Ре'],
                    ['letter', 'C D'],
                    ['off', 'Выкл'],
                  ] as [NoteLabelMode, string][]
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onChange({ noteLabelMode: val })}
                    className="py-1.5 px-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: settings.noteLabelMode === val ? 'var(--bg-surface)' : 'transparent',
                      color: settings.noteLabelMode === val ? 'var(--accent)' : 'var(--ink-secondary)',
                      boxShadow: settings.noteLabelMode === val ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold mb-2" style={{ color: 'var(--ink-secondary)' }}>
                Ширина клавиатуры
              </div>
              <select
                value={settings.keyboardRange}
                onChange={(e) => onChange({ keyboardRange: e.target.value as KeyboardRangeId })}
                className="w-full h-9 px-3 rounded-xl border text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--ink-primary)',
                }}
              >
                <option value="compact">2 октавы (крупно)</option>
                <option value="standard">3 октавы (удобно)</option>
                <option value="wide">4 октавы (широко)</option>
                <option value="full">88 клавиш (вся)</option>
              </select>
            </div>
          </div>

          {/* Row 5: Sound Output (Built-in Synth or Windows GM MIDI) */}
          <div
            className="pt-4 border-t grid grid-cols-1 lg:grid-cols-12 gap-4 items-start"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="lg:col-span-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold mb-2" style={{ color: 'var(--ink-secondary)' }}>
                <Volume2 size={13} />
                Вывод звука
              </div>
              <div
                className="grid grid-cols-2 p-1 rounded-xl gap-1"
                style={{ backgroundColor: 'var(--bg-app)' }}
              >
                {(
                  [
                    ['synth', 'Синт (встр.)'],
                    ['gm', 'GM Windows'],
                  ] as [AudioOutputMode, string][]
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => {
                      onChange({ audioOutput: val });
                      if (val === 'gm') {
                        onRequestGmOutputs();
                      }
                    }}
                    className="py-1.5 px-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: settings.audioOutput === val ? 'var(--bg-surface)' : 'transparent',
                      color: settings.audioOutput === val ? 'var(--accent)' : 'var(--ink-secondary)',
                      boxShadow: settings.audioOutput === val ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {settings.audioOutput === 'gm' && (
              <>
                <div className="lg:col-span-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold mb-2" style={{ color: 'var(--ink-secondary)' }}>
                    <Music size={13} />
                    Инструмент GM
                  </div>
                  <div
                    className="grid grid-cols-3 p-1 rounded-xl gap-1"
                    style={{ backgroundColor: 'var(--bg-app)' }}
                  >
                    {GM_INSTRUMENTS.map((inst) => (
                      <button
                        key={inst.id}
                        type="button"
                        onClick={() => {
                          onChange({ gmInstrument: inst.id as GmInstrumentId });
                          window.setTimeout(onPreviewSound, 60);
                        }}
                        className="py-1.5 px-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                        style={{
                          backgroundColor: settings.gmInstrument === inst.id ? 'var(--bg-surface)' : 'transparent',
                          color: settings.gmInstrument === inst.id ? 'var(--accent)' : 'var(--ink-secondary)',
                          boxShadow: settings.gmInstrument === inst.id ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
                        }}
                      >
                        {inst.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-4">
                  <div className="text-xs font-semibold mb-2" style={{ color: 'var(--ink-secondary)' }}>
                    MIDI-выход Windows
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Выбор MIDI-выхода"
                      value={settings.midiOutputId}
                      onChange={(e) => onChange({ midiOutputId: e.target.value })}
                      className="flex-1 min-w-0 h-9 px-2.5 rounded-xl border text-xs font-medium cursor-pointer"
                      style={{
                        backgroundColor: 'var(--bg-app)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--ink-primary)',
                      }}
                    >
                      <option value="">
                        {midiOutputs.length > 0
                          ? `Авто (${midiOutputs.find((o) => /microsoft gs|wavetable|gm|synth/i.test(o.name))?.name || midiOutputs[0].name})`
                          : 'Не найден (звучит синт)'}
                      </option>
                      {midiOutputs.map((out) => (
                        <option key={out.id} value={out.id}>
                          {out.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={onPreviewSound}
                      className="h-9 px-3 rounded-xl border text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:opacity-80"
                      style={{
                        backgroundColor: 'var(--bg-app)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--ink-primary)',
                      }}
                    >
                      Тест
                    </button>
                  </div>
                  {midiOutputs.length === 0 && (
                    <div className="text-[11px] mt-1.5" style={{ color: 'var(--ink-muted)' }}>
                      GM Windows доступен в Chrome/Edge и в portable .exe (пока работает встроенный синт).
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Footer CTA */}
        <div
          className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <label
              className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer select-none"
              style={{ color: 'var(--ink-secondary)' }}
            >
              <input
                type="checkbox"
                checked={settings.highlightGameKeys}
                onChange={(e) => onChange({ highlightGameKeys: e.target.checked })}
                className="w-4 h-4 cursor-pointer"
                style={{ accentColor: 'var(--accent)' }}
              />
              <span>Подсвечивать клавиши в игре</span>
            </label>

            <label
              className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer select-none"
              style={{ color: 'var(--ink-secondary)' }}
            >
              <input
                type="checkbox"
                checked={settings.showPcKeys}
                onChange={(e) => onChange({ showPcKeys: e.target.checked })}
                className="w-4 h-4 cursor-pointer"
                style={{ accentColor: 'var(--accent)' }}
              />
              <span>Подсказки клавиш компьютера (A–L, Z/X — октава)</span>
            </label>
          </div>

          <button
            type="button"
            onClick={onStart}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold transition-transform hover:scale-[1.02] cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-ink)',
              boxShadow: '0 8px 20px -8px var(--accent)',
            }}
          >
            <Play size={16} fill="currentColor" />
            Начать обучение
          </button>
        </div>
      </div>
    </div>
  );
};
