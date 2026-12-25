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
    const count = reaction.kind === 'chord' || reaction.kind === 'streak' ? 14 : 10;
    const list: FloatingParticle[] = [];
    for (let i = 0; i < count; i++) {
      const spread = (i / Math.max(1, count - 1) - 0.5) * 145;
      const isSnow = Boolean(profile.hasSnowflakes && i % 3 === 1);
      list.push({
        id: i,
        leftPct: 14 + (i * 11) % 72,
        startX: spread * 0.25,
        endX: spread + (i % 2 === 0 ? 22 : -22),
        rot: (i % 2 === 0 ? -1 : 1) * (8 + (i % 4) * 5),
        rotEnd: (i % 2 === 0 ? 1 : -1) * (14 + (i % 3) * 8),
        duration: 1.5 + (i % 4) * 0.28,
        delay: (i % 5) * 0.1,
        size: 16 + (i % 3) * 6,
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
      className="pointer-events-none select-none absolute top-4 right-4 z-20 flex flex-col items-end max-w-[360px] sm:max-w-[440px]"
      aria-live="polite"
    >
      {/* Floating hearts / snowflakes rising from the character */}
      {isPositive && (
        <div className="absolute inset-x-0 top-0 h-24 overflow-visible pointer-events-none">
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

      {/* Large, kid-friendly Companion Card */}
      <div
        className={`relative flex items-center gap-4 rounded-3xl p-3 sm:p-3.5 pr-5 sm:pr-6 border-2 transition-transform ${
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
        {/* Larger Illustrated Character Portrait */}
        <div
          className="relative w-24 h-24 sm:w-[118px] sm:h-[118px] rounded-2xl overflow-hidden shrink-0 border"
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
              className="w-full h-full flex items-center justify-center font-display font-semibold text-3xl"
              style={{ color: profile.accentColor }}
            >
              {profile.shortName.slice(0, 1)}
            </div>
          )}

          {/* Larger thumbs-up emblem on positive / prank reactions */}
          {isPositive && (
            <div
              className="absolute bottom-1.5 right-1.5 w-8 h-8 rounded-full flex items-center justify-center shadow-md"
              style={{
                backgroundColor: reaction.isPrank ? '#ea580c' : profile.accentColor,
                color: '#ffffff',
              }}
              aria-hidden="true"
            >
              <ThumbsUp size={16} strokeWidth={2.5} />
            </div>
          )}
        </div>

        {/* Big, readable Speech Message for kids */}
        <div className="min-w-0 flex-1 py-0.5">
          <div className="flex items-center gap-1.5 text-xs sm:text-[13px] font-bold mb-1">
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
                  {reaction.kind === 'near_miss' ? 'Почти!' : 'Поддержка'}
                </span>
              </>
            )}
          </div>
          <p
            className="text-base sm:text-[17px] font-semibold leading-snug"
            style={{ color: 'var(--ink-primary)' }}
          >
            {reaction.message}
          </p>
        </div>
      </div>
    </div>
  );
};
