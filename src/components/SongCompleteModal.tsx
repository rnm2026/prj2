import React from 'react';
import { Heart, Music, RotateCcw, ThumbsUp } from 'lucide-react';
import { CHARACTERS, formatPhrase } from '../data/characters';
import { CharacterSelection, PlayMode, PlayStats, UserGender } from '../types';

interface SongCompleteModalProps {
  isOpen: boolean;
  songTitle: string;
  playMode: PlayMode;
  userName: string;
  userGender: UserGender;
  focusedCharacter: CharacterSelection;
  stats: PlayStats;
  onReplay: () => void;
  onOpenMenu: () => void;
  onClose: () => void;
}

export const SongCompleteModal: React.FC<SongCompleteModalProps> = ({
  isOpen,
  songTitle,
  playMode,
  userName,
  userGender,
  focusedCharacter,
  stats,
  onReplay,
  onOpenMenu,
  onClose,
}) => {
  if (!isOpen) return null;

  const char = focusedCharacter !== 'none' ? CHARACTERS[focusedCharacter] : null;

  // Accurate percentage calculation without fake 100% when zero notes were hit!
  const missedTotal = playMode === 'watch' ? stats.missCount + stats.missedNotes : stats.missCount;
  const denom = stats.correctNotes + missedTotal;
  const hasRealData = denom > 0;
  const accuracyPct = hasRealData ? Math.round((stats.correctNotes / denom) * 100) : 0;

  const isGirl = userGender === 'girl';
  const message =
    playMode === 'watch' && stats.correctNotes === 0
      ? `Отлично послушали! Попробуй нажимать клавиши вместе с мелодией, ${userName.trim() || (isGirl ? 'подруга' : 'друг')}!`
      : char
        ? formatPhrase(char.finish[0], userName, userGender)
        : `Прекрасная работа, ${userName.trim() || (isGirl ? 'подруга' : 'друг')}! Мелодия пройдена до конца.`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(20, 12, 18, 0.44)', backdropFilter: 'blur(6px)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="animate-modal-enter w-full max-w-[480px] rounded-3xl border p-6 text-center space-y-5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-float)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Character portrait or music emblem */}
        <div className="flex justify-center">
          <div
            className="relative w-32 h-32 rounded-2xl overflow-hidden border-2 flex items-center justify-center"
            style={{
              backgroundColor: char ? char.cardTint : 'var(--accent-soft)',
              borderColor: char ? char.accentColor : 'var(--accent)',
            }}
          >
            {char ? (
              <img
                src={char.image}
                alt={char.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-top"
              />
            ) : (
              <Music size={46} style={{ color: 'var(--accent)' }} />
            )}
            <div
              className="absolute bottom-1.5 right-1.5 w-8 h-8 rounded-full flex items-center justify-center shadow"
              style={{ backgroundColor: char ? char.accentColor : 'var(--accent)', color: '#fff' }}
            >
              <ThumbsUp size={15} />
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium" style={{ color: 'var(--accent)' }}>
            <Heart size={13} fill="currentColor" />
            <span>{playMode === 'learn' ? 'Обучение завершено' : 'Игра завершена'}</span>
          </div>
          <h2 className="font-display text-2xl font-semibold" style={{ color: 'var(--ink-primary)' }}>
            {songTitle}
          </h2>
          <p className="text-base leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
            «{message}»
          </p>
        </div>

        {/* Accurate stats row */}
        <div
          className="grid grid-cols-3 gap-3 py-3 border-y tabular-nums"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div>
            <div className="font-display text-2xl font-semibold" style={{ color: 'var(--ink-primary)' }}>
              {hasRealData ? `${accuracyPct}%` : '—'}
            </div>
            <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              Точность
            </div>
          </div>
          <div>
            <div className="font-display text-2xl font-semibold" style={{ color: 'var(--ink-primary)' }}>
              {stats.correctNotes}
            </div>
            <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              Попаданий
            </div>
          </div>
          <div>
            <div className="font-display text-2xl font-semibold" style={{ color: 'var(--ink-primary)' }}>
              {missedTotal}
            </div>
            <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              {playMode === 'watch' ? 'Ошибок / мимо' : 'Промахов'}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-center gap-4 text-xs tabular-nums" style={{ color: 'var(--ink-secondary)' }}>
          <span>Лучшая серия: {stats.maxStreak}</span>
          <span aria-hidden="true" style={{ color: 'var(--ink-muted)' }}>·</span>
          <span>Аккордов: {stats.chordsHit}</span>
        </div>

        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={onReplay}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-ink)',
            }}
          >
            <RotateCcw size={15} />
            Сыграть снова
          </button>
          <button
            type="button"
            onClick={onOpenMenu}
            className="px-4 py-2.5 rounded-xl text-sm font-medium cursor-pointer border"
            style={{
              backgroundColor: 'var(--bg-app)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink-primary)',
            }}
          >
            Настройки
          </button>
        </div>
      </div>
    </div>
  );
};
