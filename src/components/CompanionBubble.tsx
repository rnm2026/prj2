import React, { useMemo, useState } from 'react';
import { Heart, Snowflake, ThumbsUp } from 'lucide-react';
import { CHARACTERS } from '../data/characters';
import { CompanionReaction } from '../types';

interface CompanionBubbleProps {
  reaction: CompanionReaction | null;
}

interface FloatingParticle {
  id: number;
  leftPct: number;
  startX: number;
  endX: number;
  rot: number;
  rotEnd: number;
  duration: number;
  delay: number;
  size: number;
  color: string;
  isSnow: boolean;
}

export const CompanionBubble: React.FC<CompanionBubbleProps> = ({ reaction }) => {
  const [imgError, setImgError] = useState<Record<string, boolean>>({});

  const particles = useMemo<FloatingParticle[]>(() => {
    if (!reaction || !reaction.showHearts) return [];
    const profile = CHARACTERS[reaction.characterId];
    const count = reaction.kind === 'chord' || reaction.kind === 'streak' ? 12 : 8;
    const list: FloatingParticle[] = [];
    for (let i = 0; i < count; i++) {
      const spread = (i / Math.max(1, count - 1) - 0.5) * 110;
      const isSnow = Boolean(profile.hasSnowflakes && i % 3 === 1);
      list.push({
        id: i,
        leftPct: 16 + (i * 11) % 68,
        startX: spread * 0.25,
        endX: spread + (i % 2 === 0 ? 18 : -18),
        rot: (i % 2 === 0 ? -1 : 1) * (8 + (i % 4) * 5),
        rotEnd: (i % 2 === 0 ? 1 : -1) * (14 + (i % 3) * 8),
        duration: 1.3 + (i % 4) * 0.22,
        delay: (i % 5) * 0.09,
        size: 14 + (i % 3) * 5,
        color: profile.heartColors[i % profile.heartColors.length],
        isSnow,
      });
    }
    return list;
  }, [reaction]);

  if (!reaction) return null;

  const profile = CHARACTERS[reaction.characterId];
  const isPositive = reaction.showHearts;
  const isMiss = reaction.kind === 'miss' || reaction.kind === 'near_miss';
  const showFallback = Boolean(imgError[profile.id]);

  return (
    <div
      key={reaction.id}
      className="pointer-events-none select-none absolute top-4 right-4 z-20 flex flex-col items-end max-w-[300px] sm:max-w-[320px]"
      aria-live="polite"
    >
      {/* Floating hearts / snowflakes rising from the character */}
      {isPositive && (
        <div className="absolute inset-x-0 top-0 h-20 overflow-visible pointer-events-none">
          {particles.map((p) => (
            <span
              key={p.id}
              className="animate-heart-float absolute bottom-0 opacity-0"
              style={
                {
                  left: `${p.leftPct}%`,
                  '--hx-start': `${p.startX}px`,
                  '--hx-end': `${p.endX}px`,
                  '--h-rot': `${p.rot}deg`,
                  '--h-rot-end': `${p.rotEnd}deg`,
                  '--h-dur': `${p.duration}s`,
                  '--h-delay': `${p.delay}s`,
                  color: p.color,
                } as React.CSSProperties
              }
            >
              {p.isSnow ? (
                <Snowflake size={p.size} strokeWidth={2.2} />
              ) : (
                <Heart size={p.size} fill="currentColor" strokeWidth={1.6} />
              )}
            </span>
          ))}
        </div>
      )}

      {/* Companion Card */}
      <div
        className={`relative flex items-center gap-3 rounded-2xl p-2.5 pr-4 border transition-transform ${
          isPositive ? 'animate-companion-pop' : 'animate-companion-wobble'
        }`}
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: reaction.isPrank
            ? '#f59e0b'
            : isPositive
              ? profile.accentColor
              : 'var(--border-strong)',
          boxShadow: 'var(--shadow-float)',
        }}
      >
        {/* Illustrated Character Portrait */}
        <div
          className="relative w-16 h-16 sm:w-[74px] sm:h-[74px] rounded-xl overflow-hidden shrink-0 border"
          style={{
            backgroundColor: profile.cardTint,
            borderColor: 'rgba(0,0,0,0.06)',
          }}
        >
          {!showFallback ? (
            <img
              src={profile.image}
              alt={profile.name}
              referrerPolicy="no-referrer"
              onError={() => setImgError((prev) => ({ ...prev, [profile.id]: true }))}
              className="w-full h-full object-cover object-top"
            />
          ) : (
            <div
              className="w-full h-full flex items-center justify-center font-display font-semibold text-xl"
              style={{ color: profile.accentColor }}
            >
              {profile.shortName.slice(0, 1)}
            </div>
          )}

          {/* Small thumbs-up emblem on positive / prank reactions */}
          {isPositive && (
            <div
              className="absolute bottom-1 right-1 w-6 h-6 rounded-full flex items-center justify-center shadow-sm"
              style={{
                backgroundColor: reaction.isPrank ? '#ea580c' : profile.accentColor,
                color: '#ffffff',
              }}
              aria-hidden="true"
            >
              <ThumbsUp size={12} strokeWidth={2.5} />
            </div>
          )}
        </div>

        {/* Speech Message */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[11px] font-medium mb-0.5">
            <span style={{ color: reaction.isPrank ? '#c2410c' : profile.accentColor }}>
              {profile.shortName}
            </span>
            {reaction.isPrank && (
              <>
                <span aria-hidden="true" style={{ color: 'var(--ink-muted)' }}>·</span>
                <span style={{ color: '#c2410c' }}>Прикол!</span>
              </>
            )}
            {!reaction.isPrank && isMiss && (
              <>
                <span aria-hidden="true" style={{ color: 'var(--ink-muted)' }}>·</span>
                <span style={{ color: 'var(--ink-muted)' }}>
                  {reaction.kind === 'near_miss' ? 'Почти' : 'Поддержка'}
                </span>
              </>
            )}
          </div>
          <p
            className="text-[13px] sm:text-sm font-medium leading-snug"
            style={{ color: 'var(--ink-primary)' }}
          >
            {reaction.message}
          </p>
        </div>
      </div>
    </div>
  );
};
