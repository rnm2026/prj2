import React from 'react';
import { Heart, Music, RotateCcw, ThumbsUp } from 'lucide-react';
import { CHARACTERS, formatPhrase } from '../data/characters';
import { CharacterSelection, PlayStats, UserGender } from '../types';

interface SongCompleteModalProps {
  isOpen: boolean;
  songTitle: string;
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
  const totalAttempts = stats.correctNotes + stats.missCount;
  const accuracy = totalAttempts > 0 ? Math.round((stats.correctNotes / totalAttempts) * 100) : 100;
  const message = char
    ? formatPhrase(char.finish[0], userName, userGender)
    : `Прекрасная работа, ${userName.trim() || (userGender === 'girl' ? 'подруга' : 'друг')}! Мелодия пройдена до конца.`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(20, 12, 18, 0.44)', backdropFilter: 'blur(6px)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="animate-modal-enter w-full max-w-[460px] rounded-3xl border p-6 text-center space-y-5"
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
            className="relative w-28 h-28 rounded-2xl overflow-hidden border flex items-center justify-center"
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
              <Music size={42} style={{ color: 'var(--accent)' }} />
            )}
            <div
              className="absolute bottom-1.5 right-1.5 w-7 h-7 rounded-full flex items-center justify-center shadow"
              style={{ backgroundColor: char ? char.accentColor : 'var(--accent)', color: '#fff' }}
            >
              <ThumbsUp size={14} />
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium" style={{ color: 'var(--accent)' }}>
            <Heart size={13} fill="currentColor" />
            <span>Мелодия завершена</span>
          </div>
          <h2 className="font-display text-2xl font-semibold" style={{ color: 'var(--ink-primary)' }}>
            {songTitle}
          </h2>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
            «{message}»
          </p>
        </div>

        {/* Clean unboxed stats row */}
        <div
          className="grid grid-cols-3 gap-3 py-3 border-y tabular-nums"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div>
            <div className="font-display text-xl font-semibold" style={{ color: 'var(--ink-primary)' }}>
              {accuracy}%
            </div>
            <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              Точность
            </div>
          </div>
          <div>
            <div className="font-display text-xl font-semibold" style={{ color: 'var(--ink-primary)' }}>
              {stats.maxStreak}
            </div>
            <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              Серия
            </div>
          </div>
          <div>
            <div className="font-display text-xl font-semibold" style={{ color: 'var(--ink-primary)' }}>
              {stats.chordsHit}
            </div>
            <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              Аккордов
            </div>
          </div>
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
