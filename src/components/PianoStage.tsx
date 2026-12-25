import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Music2 } from 'lucide-react';
import {
  computeKeyLayout,
  getNoteLabel,
  isBlackKey,
  MIDI_TO_PC_LABEL,
} from '../lib/noteUtils';
import {
  CompanionReaction,
  HandFilter,
  LearningGroup,
  MidiSong,
  NoteLabelMode,
  PlayMode,
  ThemePalette,
} from '../types';
import { CompanionBubble } from './CompanionBubble';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  shape: 'circle' | 'heart' | 'star' | 'petal';
  rot: number;
  vRot: number;
}

interface Ripple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

interface Beam {
  x: number;
  width: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface BurstEvent {
  id: number;
  midi: number;
  intensity: 'normal' | 'chord' | 'miss';
}

interface PianoStageProps {
  song: MidiSong;
  theme: ThemePalette;
  playMode: PlayMode;
  handFilter: HandFilter;
  highlightGameKeys: boolean;
  noteLabelMode: NoteLabelMode;
  showPcKeys: boolean;
  minMidi: number;
  maxMidi: number;
  pcBaseMidi: number;
  currentTimeRef: React.MutableRefObject<number>;
  isPlaying: boolean;
  isWaiting: boolean;
  waitingGroup: LearningGroup | null;
  latchedMidis: Set<number>;
  activePressedMidis: Set<number>;
  recentMissMidi: number | null;
  burstEvents: BurstEvent[];
  reaction: CompanionReaction | null;
  onUserNoteOn: (midi: number, velocity: number, source: 'mouse' | 'touch') => void;
  onUserNoteOff: (midi: number) => void;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawHeartShape(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const s = size * 0.5;
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.6);
  ctx.bezierCurveTo(x - s * 1.4, y - s * 0.2, x - s * 1.2, y - s * 1.3, x, y - s * 0.4);
  ctx.bezierCurveTo(x + s * 1.2, y - s * 1.3, x + s * 1.4, y - s * 0.2, x, y + s * 0.6);
  ctx.closePath();
  ctx.fill();
}

function drawStarShape(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : r * 0.42;
    const angle = (i * Math.PI) / 4;
    const px = x + Math.cos(angle) * rad;
    const py = y + Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

export const PianoStage: React.FC<PianoStageProps> = ({
  song,
  theme,
  playMode,
  handFilter,
  highlightGameKeys,
  noteLabelMode,
  showPcKeys,
  minMidi,
  maxMidi,
  pcBaseMidi,
  currentTimeRef,
  isPlaying,
  isWaiting,
  waitingGroup,
  latchedMidis,
  activePressedMidis,
  recentMissMidi,
  burstEvents,
  reaction,
  onUserNoteOn,
  onUserNoteOff,
}) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stageWidth, setStageWidth] = useState(1200);
  const [canvasHeight, setCanvasHeight] = useState(380);
  const pointerMidiRef = useRef<Map<number, number>>(new Map());

  const particlesRef = useRef<Particle[]>([]);
  const ripplesRef = useRef<Ripple[]>([]);
  const beamsRef = useRef<Beam[]>([]);
  const lastBurstIdRef = useRef<number>(0);

  // Refs synced for the 60fps canvas loop without re-subscribing
  const propsRef = useRef({
    song,
    theme,
    playMode,
    handFilter,
    highlightGameKeys,
    noteLabelMode,
    minMidi,
    maxMidi,
    isPlaying,
    isWaiting,
    waitingGroup,
    latchedMidis,
    activePressedMidis,
  });

  propsRef.current = {
    song,
    theme,
    playMode,
    handFilter,
    highlightGameKeys,
    noteLabelMode,
    minMidi,
    maxMidi,
    isPlaying,
    isWaiting,
    waitingGroup,
    latchedMidis,
    activePressedMidis,
  };

  // Measure container size cleanly with ResizeObserver
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) setStageWidth(rect.width);
      const canvasEl = canvasRef.current;
      if (canvasEl && canvasEl.parentElement) {
        const cr = canvasEl.parentElement.getBoundingClientRect();
        if (cr.height > 0) setCanvasHeight(cr.height);
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const keyLayout = useMemo(
    () => computeKeyLayout(minMidi, maxMidi, stageWidth),
    [minMidi, maxMidi, stageWidth]
  );

  const keyByMidi = useMemo(() => {
    const map = new Map<number, { x: number; width: number; isBlack: boolean }>();
    for (const k of keyLayout) map.set(k.midi, k);
    return map;
  }, [keyLayout]);

  const whiteKeys = useMemo(() => keyLayout.filter((k) => !k.isBlack), [keyLayout]);
  const blackKeys = useMemo(() => keyLayout.filter((k) => k.isBlack), [keyLayout]);

  const [gameTargetMidis, setGameTargetMidis] = useState<Set<number>>(() => new Set());

  // In Игра ('watch') mode, compute upcoming/active keys to highlight when enabled
  useEffect(() => {
    if (playMode !== 'watch' || !highlightGameKeys || !isPlaying) {
      setGameTargetMidis((prev) => (prev.size === 0 ? prev : new Set()));
      return;
    }

    const compute = () => {
      const now = currentTimeRef.current;
      const cueBefore = 0.45;
      const next = new Set<number>();
      for (const note of song.notes) {
        if (handFilter !== 'both' && note.hand !== handFilter) continue;
        if (note.start <= now + cueBefore && note.start + note.duration >= now - 0.05) {
          next.add(note.midi);
        }
      }
      setGameTargetMidis((prev) => {
        if (prev.size === next.size) {
          let same = true;
          for (const m of next) {
            if (!prev.has(m)) {
              same = false;
              break;
            }
          }
          if (same) return prev;
        }
        return next;
      });
    };

    compute();
    const id = window.setInterval(compute, 60);
    return () => window.clearInterval(id);
  }, [playMode, highlightGameKeys, isPlaying, song.notes, handFilter, currentTimeRef]);

  const targetMidiSet = useMemo(() => {
    if (playMode === 'learn') {
      return waitingGroup ? new Set(waitingGroup.midiNumbers) : new Set<number>();
    }
    return highlightGameKeys ? gameTargetMidis : new Set<number>();
  }, [playMode, waitingGroup, highlightGameKeys, gameTargetMidis]);

  // Spawn rich visual effects when new burstEvents arrive
  useEffect(() => {
    for (const ev of burstEvents) {
      if (ev.id <= lastBurstIdRef.current) continue;
      lastBurstIdRef.current = ev.id;
      const rect = keyByMidi.get(ev.midi);
      if (!rect) continue;

      const cx = rect.x + rect.width / 2;
      const liveH = canvasRef.current?.clientHeight || canvasHeight;
      const cy = liveH - 2;

      if (ev.intensity === 'miss') {
        ripplesRef.current.push({
          x: cx,
          y: cy,
          radius: 6,
          maxRadius: Math.max(36, rect.width * 1.4),
          life: 0,
          maxLife: 0.34,
          color: '#fb7185',
        });
        continue;
      }

      const palette = theme.canvas.hitParticles;
      const primaryColor = palette[0];

      // Upward light beam
      beamsRef.current.push({
        x: rect.x,
        width: rect.width,
        life: 0,
        maxLife: ev.intensity === 'chord' ? 0.58 : 0.44,
        color: primaryColor,
      });

      // Shockwave ripple
      ripplesRef.current.push({
        x: cx,
        y: cy,
        radius: 8,
        maxRadius: ev.intensity === 'chord' ? 92 : 66,
        life: 0,
        maxLife: 0.48,
        color: primaryColor,
      });

      // Sparkles, hearts, stars, petals
      const count = ev.intensity === 'chord' ? 28 : 18;
      const shapes: Particle['shape'][] = ['circle', 'heart', 'star', 'petal'];
      for (let i = 0; i < count; i++) {
        const angle = -Math.PI * 0.14 - Math.random() * Math.PI * 0.72;
        const speed = 110 + Math.random() * (ev.intensity === 'chord' ? 240 : 190);
        particlesRef.current.push({
          x: cx + (Math.random() - 0.5) * rect.width * 0.7,
          y: cy - Math.random() * 6,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 4 + Math.random() * (ev.intensity === 'chord' ? 8 : 6.5),
          life: 0,
          maxLife: 0.65 + Math.random() * 0.55,
          color: palette[i % palette.length],
          shape: shapes[i % shapes.length],
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 6,
        });
      }
    }
  }, [burstEvents, keyByMidi, canvasHeight, theme]);

  // 60fps Canvas render loop for falling notes & visual effects
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();

    const LOOKAHEAD_SEC = 2.6; // seconds visible above the hit line

    const render = (ts: number) => {
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;

      const p = propsRef.current;
      const dpr = window.devicePixelRatio || 1;
      const cssW = canvas.clientWidth || 1200;
      const cssH = canvas.clientHeight || 380;

      if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      const layout = computeKeyLayout(p.minMidi, p.maxMidi, cssW);
      const map = new Map<number, { x: number; width: number; isBlack: boolean }>();
      for (const k of layout) map.set(k.midi, k);

      // 1. Soft harmonious background gradient
      const bgGrad = ctx.createLinearGradient(0, 0, 0, cssH);
      bgGrad.addColorStop(0, p.theme.canvas.bgTop);
      bgGrad.addColorStop(1, p.theme.canvas.bgBottom);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, cssW, cssH);

      // 2. Vertical piano lane columns
      const nowTime = currentTimeRef.current;
      const gameLaneTargets = new Set<number>();
      if (p.playMode === 'watch' && p.highlightGameKeys && p.isPlaying) {
        for (const note of p.song.notes) {
          if (p.handFilter !== 'both' && note.hand !== p.handFilter) continue;
          if (note.start <= nowTime + 0.45 && note.start + note.duration >= nowTime - 0.05) {
            gameLaneTargets.add(note.midi);
          }
        }
      }

      for (const k of layout) {
        if (!k.isBlack) {
          ctx.fillStyle = p.theme.canvas.laneWhite;
          ctx.fillRect(k.x, 0, k.width, cssH);

          // Highlight active waiting or cued game lane with soft glowing column
          const isTarget =
            (p.playMode === 'learn' && p.waitingGroup?.midiNumbers.includes(k.midi)) ||
            gameLaneTargets.has(k.midi);
          const isPressed = p.activePressedMidis.has(k.midi) || p.latchedMidis.has(k.midi);
          if (isTarget || isPressed) {
            const colGrad = ctx.createLinearGradient(0, cssH, 0, 0);
            colGrad.addColorStop(0, isPressed ? p.theme.canvas.hitGlow : p.theme.canvas.hitGlow.replace(/[\d.]+\)$/, '0.26)'));
            colGrad.addColorStop(0.55, 'rgba(255,255,255,0)');
            ctx.fillStyle = colGrad;
            ctx.fillRect(k.x, 0, k.width, cssH);
          }

          ctx.strokeStyle = k.midi % 12 === 0 ? p.theme.canvas.octaveLine : p.theme.canvas.laneDivider;
          ctx.lineWidth = k.midi % 12 === 0 ? 1.25 : 0.75;
          ctx.beginPath();
          ctx.moveTo(k.x, 0);
          ctx.lineTo(k.x, cssH);
          ctx.stroke();
        }
      }
      for (const k of layout) {
        if (k.isBlack) {
          ctx.fillStyle = p.theme.canvas.laneBlack;
          ctx.fillRect(k.x, 0, k.width, cssH);
          const isTarget =
            (p.playMode === 'learn' && p.waitingGroup?.midiNumbers.includes(k.midi)) ||
            gameLaneTargets.has(k.midi);
          if (isTarget) {
            const colGrad = ctx.createLinearGradient(0, cssH, 0, cssH * 0.25);
            colGrad.addColorStop(0, p.theme.canvas.hitGlow.replace(/[\d.]+\)$/, '0.32)'));
            colGrad.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = colGrad;
            ctx.fillRect(k.x, 0, k.width, cssH);
          }
        }
      }

      // 3. Subtle horizontal beat lines
      const pxPerSec = (cssH - 10) / LOOKAHEAD_SEC;
      const beatDur = 60 / Math.max(40, p.song.bpm);
      const firstBeat = Math.floor(nowTime / beatDur) * beatDur;
      ctx.strokeStyle = p.theme.canvas.beatLine;
      ctx.lineWidth = 1;
      for (let bt = firstBeat; bt < nowTime + LOOKAHEAD_SEC + beatDur; bt += beatDur) {
        const y = cssH - 6 - (bt - nowTime) * pxPerSec;
        if (y < 0 || y > cssH) continue;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(cssW, y);
        ctx.stroke();
      }

      // 4. Rising light beams behind notes
      for (let i = beamsRef.current.length - 1; i >= 0; i--) {
        const b = beamsRef.current[i];
        b.life += dt;
        if (b.life >= b.maxLife) {
          beamsRef.current.splice(i, 1);
          continue;
        }
        const progress = b.life / b.maxLife;
        const alpha = (1 - progress) * 0.55;
        const beamH = cssH * (0.45 + progress * 0.45);
        const grad = ctx.createLinearGradient(0, cssH, 0, cssH - beamH);
        grad.addColorStop(0, b.color);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = grad;
        ctx.fillRect(b.x, cssH - beamH, b.width, beamH);
        ctx.restore();
      }

      // 5. Falling note bars
      const waitingIds = new Set(p.waitingGroup ? p.waitingGroup.notes.map((n) => n.id) : []);
      const pulse = 0.5 + 0.5 * Math.sin(ts / 180);

      for (const note of p.song.notes) {
        if (p.handFilter !== 'both' && note.hand !== p.handFilter) continue;
        const noteEnd = note.start + note.duration;
        if (noteEnd < nowTime - 0.15 || note.start > nowTime + LOOKAHEAD_SEC + 0.3) continue;

        const rect = map.get(note.midi);
        if (!rect) continue;

        const bottomY = cssH - 6 - (note.start - nowTime) * pxPerSec;
        const topY = cssH - 6 - (noteEnd - nowTime) * pxPerSec;
        const barH = Math.max(18, bottomY - topY);
        const drawY = Math.min(cssH - 6 - barH, topY);
        const padX = Math.max(1.5, rect.width * 0.08);
        const barX = rect.x + padX;
        const barW = Math.max(6, rect.width - padX * 2);

        const isWaitingNote = p.playMode === 'learn' && waitingIds.has(note.id);
        const isLatched = isWaitingNote && p.latchedMidis.has(note.midi);

        const isRight = note.hand === 'right';
        const grad = ctx.createLinearGradient(barX, drawY, barX, drawY + barH);
        grad.addColorStop(0, isRight ? p.theme.canvas.rightNoteTop : p.theme.canvas.leftNoteTop);
        grad.addColorStop(1, isRight ? p.theme.canvas.rightNoteBottom : p.theme.canvas.leftNoteBottom);

        ctx.save();
        if (isWaitingNote) {
          ctx.shadowColor = isLatched ? '#10b981' : p.theme.canvas.waitGlow;
          ctx.shadowBlur = isLatched ? 16 : 12 + pulse * 10;
        } else if (note.start <= nowTime && noteEnd >= nowTime) {
          ctx.shadowColor = p.theme.canvas.hitGlow;
          ctx.shadowBlur = 10;
        }

        drawRoundedRect(ctx, barX, drawY, barW, barH, Math.min(8, barW * 0.32));
        ctx.fillStyle = isLatched ? '#10b981' : grad;
        ctx.fill();

        // Delicate glossy highlight strip on top-left
        ctx.shadowBlur = 0;
        drawRoundedRect(ctx, barX + 2, drawY + 2, Math.max(2, barW * 0.28), Math.max(6, barH - 4), 4);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
        ctx.fill();

        // Crisp border
        drawRoundedRect(ctx, barX, drawY, barW, barH, Math.min(8, barW * 0.32));
        ctx.lineWidth = isWaitingNote ? 2.5 : 1.1;
        ctx.strokeStyle = isWaitingNote
          ? p.theme.canvas.waitBorder
          : isRight
            ? p.theme.canvas.rightNoteBorder
            : p.theme.canvas.leftNoteBorder;
        ctx.stroke();

        // Note label inside wide-enough falling note
        if (p.noteLabelMode !== 'off' && barW >= 20 && barH >= 20) {
          const label = getNoteLabel(note.midi, p.noteLabelMode, false);
          ctx.fillStyle = isRight ? p.theme.canvas.rightNoteLabel : p.theme.canvas.leftNoteLabel;
          ctx.font = `600 ${Math.min(12, Math.max(9, barW * 0.34))}px Manrope, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, barX + barW / 2, drawY + barH - Math.min(13, barH / 2));
        }

        ctx.restore();
      }

      // 6. Glowing Hit Line
      ctx.save();
      ctx.shadowColor = p.theme.canvas.hitGlow;
      ctx.shadowBlur = p.isWaiting ? 14 + pulse * 8 : 8;
      ctx.fillStyle = p.theme.canvas.hitLine;
      ctx.fillRect(0, cssH - 5, cssW, 5);
      ctx.restore();

      // 7. Expanding Ripple Rings
      for (let i = ripplesRef.current.length - 1; i >= 0; i--) {
        const r = ripplesRef.current[i];
        r.life += dt;
        if (r.life >= r.maxLife) {
          ripplesRef.current.splice(i, 1);
          continue;
        }
        const t = r.life / r.maxLife;
        const rad = r.radius + (r.maxRadius - r.radius) * (1 - Math.pow(1 - t, 3));
        ctx.save();
        ctx.globalAlpha = (1 - t) * 0.85;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = Math.max(1, 3.5 * (1 - t));
        ctx.beginPath();
        ctx.arc(r.x, r.y, rad, Math.PI, 0, false);
        ctx.stroke();
        ctx.restore();
      }

      // 8. Rising Sparkle / Heart / Star / Petal Particles
      for (let i = particlesRef.current.length - 1; i >= 0; i--) {
        const pt = particlesRef.current[i];
        pt.life += dt;
        if (pt.life >= pt.maxLife) {
          particlesRef.current.splice(i, 1);
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 170 * dt; // soft gravity float
        pt.rot += pt.vRot * dt;

        const t = pt.life / pt.maxLife;
        const alpha = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot);
        ctx.fillStyle = pt.color;

        if (pt.shape === 'heart') {
          drawHeartShape(ctx, 0, 0, pt.size * 1.4);
        } else if (pt.shape === 'star') {
          drawStarShape(ctx, 0, 0, pt.size * 0.9);
        } else if (pt.shape === 'petal') {
          ctx.beginPath();
          ctx.ellipse(0, 0, pt.size * 0.85, pt.size * 0.42, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, pt.size * 0.55, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [currentTimeRef]);

  // Pointer handlers for mouse / touch piano keys
  const handleKeyPointerDown = (e: React.PointerEvent, midi: number) => {
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    pointerMidiRef.current.set(e.pointerId, midi);
    onUserNoteOn(midi, 0.85, e.pointerType === 'touch' ? 'touch' : 'mouse');
  };

  const handleKeyPointerUp = (e: React.PointerEvent) => {
    const midi = pointerMidiRef.current.get(e.pointerId);
    if (typeof midi === 'number') {
      pointerMidiRef.current.delete(e.pointerId);
      onUserNoteOff(midi);
    }
  };

  const chordCount = waitingGroup?.midiNumbers.length ?? 0;
  const latchedInChord = waitingGroup
    ? waitingGroup.midiNumbers.filter((m) => latchedMidis.has(m)).length
    : 0;

  return (
    <div ref={stageRef} className="relative flex flex-col flex-1 min-h-0 w-full select-none overflow-hidden">
      {/* Upper Falling Notes Canvas Zone */}
      <div className="relative flex-1 min-h-[210px] w-full overflow-hidden">
        <canvas ref={canvasRef} className="block w-full h-full" />

        {/* Quiet unobtrusive waiting-note prompt in top-left corner when Learning Mode waits */}
        {playMode === 'learn' && isWaiting && waitingGroup && (
          <div
            className="pointer-events-none absolute top-4 left-4 z-10 flex items-center gap-2.5 px-3.5 py-2 rounded-xl border"
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.9)',
              borderColor: 'var(--border-strong)',
              boxShadow: 'var(--shadow-card)',
              backdropFilter: 'blur(8px)',
            }}
          >
            <Music2 size={16} style={{ color: 'var(--accent)' }} />
            <div className="flex flex-col">
              <span className="text-[12px] font-semibold leading-tight" style={{ color: 'var(--ink-primary)' }}>
                {chordCount > 1
                  ? `Нажми аккорд (${latchedInChord} из ${chordCount})`
                  : 'Нажми подсвеченную клавишу'}
              </span>
              <span className="text-[11px] tabular-nums" style={{ color: 'var(--ink-secondary)' }}>
                {waitingGroup.midiNumbers
                  .map((m) => getNoteLabel(m, noteLabelMode === 'off' ? 'solfege' : noteLabelMode, true))
                  .join(' · ')}
              </span>
            </div>
          </div>
        )}

        {/* Companion Character Popup with floating hearts */}
        <CompanionBubble reaction={reaction} />
      </div>

      {/* Interactive Piano Keyboard */}
      <div
        className="relative w-full shrink-0 border-t"
        style={{
          height: 'clamp(142px, 24vh, 206px)',
          backgroundColor: theme.canvas.keyBlackBase,
          borderColor: theme.canvas.hitLine,
          boxShadow: `inset 0 6px 14px -8px ${theme.canvas.keyShadow}`,
        }}
      >
        {/* White Keys */}
        {whiteKeys.map((k) => {
          const isTarget = targetMidiSet.has(k.midi);
          const isLatched = isTarget && latchedMidis.has(k.midi);
          const isPressed = activePressedMidis.has(k.midi);
          const isMiss = recentMissMidi === k.midi;
          const noteLabel = getNoteLabel(k.midi, noteLabelMode, k.midi % 12 === 0);
          const pcOffset = k.midi - pcBaseMidi;
          const pcLabel = showPcKeys ? MIDI_TO_PC_LABEL[pcOffset] : undefined;

          const bgStyle = isMiss
            ? '#fecdd3'
            : isLatched
              ? '#a7f3d0'
              : isPressed
                ? theme.canvas.keyWhitePressed
                : isTarget
                  ? theme.canvas.keyWhiteTarget
                  : 'linear-gradient(180deg, #ffffff 0%, #f8fafc 84%, #e5e7eb 100%)';

          return (
            <button
              key={k.midi}
              type="button"
              aria-label={`Клавиша ${getNoteLabel(k.midi, 'solfege', true)}`}
              onPointerDown={(e) => handleKeyPointerDown(e, k.midi)}
              onPointerUp={handleKeyPointerUp}
              onPointerCancel={handleKeyPointerUp}
              onPointerLeave={(e) => {
                if (e.buttons === 1) handleKeyPointerUp(e);
              }}
              className="absolute top-0 bottom-0 flex flex-col justify-end items-center pb-2.5 cursor-pointer transition-transform duration-75 focus-visible:z-30"
              style={{
                left: `${k.x}px`,
                width: `${k.width}px`,
                background: bgStyle,
                borderRight: '1px solid rgba(15, 23, 42, 0.14)',
                borderBottom: isPressed ? '2px solid rgba(15,23,42,0.18)' : '4px solid rgba(15,23,42,0.18)',
                borderBottomLeftRadius: '6px',
                borderBottomRightRadius: '6px',
                boxShadow: isTarget && !isLatched
                  ? `inset 0 -8px 20px ${theme.canvas.keyWhiteTargetBorder}55, inset 0 0 0 2px ${theme.canvas.keyWhiteTargetBorder}`
                  : isLatched
                    ? 'inset 0 0 0 2px #059669'
                    : undefined,
                transform: isPressed ? 'translateY(2px)' : 'translateY(0)',
                zIndex: isTarget ? 4 : 1,
              }}
            >
              {/* Target / Latched marker */}
              {isTarget && (
                <div
                  className={`mb-auto mt-3 flex items-center justify-center rounded-full ${
                    isLatched ? '' : 'animate-key-wait'
                  }`}
                  style={{
                    width: Math.min(24, Math.max(12, k.width * 0.56)),
                    height: Math.min(24, Math.max(12, k.width * 0.56)),
                    backgroundColor: isLatched ? '#059669' : theme.canvas.keyWhiteTargetBorder,
                    color: '#ffffff',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
                  }}
                >
                  {isLatched ? (
                    <Check size={12} strokeWidth={3} />
                  ) : (
                    <span className="w-1.5 h-1.5 rounded-full bg-white" />
                  )}
                </div>
              )}

              {/* PC keyboard shortcut hint */}
              {pcLabel && k.width >= 24 && (
                <span
                  className="text-[10px] font-mono-num mb-0.5 leading-none opacity-60"
                  style={{ color: isPressed ? '#ffffff' : 'var(--ink-muted)' }}
                >
                  {pcLabel}
                </span>
              )}

              {/* Note label */}
              {noteLabel && k.width >= 18 && (
                <span
                  className="font-medium leading-none truncate max-w-full px-0.5"
                  style={{
                    fontSize: k.width < 28 ? '9px' : k.width < 38 ? '10px' : '11px',
                    color: isPressed
                      ? '#ffffff'
                      : isTarget
                        ? theme.canvas.keyWhiteTargetBorder
                        : k.midi === 60
                          ? theme.canvas.hitLine
                          : 'var(--ink-secondary)',
                    fontWeight: isTarget || k.midi === 60 ? 700 : 500,
                  }}
                >
                  {noteLabel}
                </span>
              )}
            </button>
          );
        })}

        {/* Black Keys */}
        {blackKeys.map((k) => {
          const isTarget = targetMidiSet.has(k.midi);
          const isLatched = isTarget && latchedMidis.has(k.midi);
          const isPressed = activePressedMidis.has(k.midi);
          const isMiss = recentMissMidi === k.midi;
          const pcOffset = k.midi - pcBaseMidi;
          const pcLabel = showPcKeys ? MIDI_TO_PC_LABEL[pcOffset] : undefined;

          const bgStyle = isMiss
            ? '#e11d48'
            : isLatched
              ? '#059669'
              : isPressed
                ? theme.canvas.keyBlackPressed
                : isTarget
                  ? theme.canvas.keyBlackTarget
                  : `linear-gradient(180deg, ${theme.canvas.keyBlackTop} 0%, ${theme.canvas.keyBlackBase} 100%)`;

          return (
            <button
              key={k.midi}
              type="button"
              aria-label={`Чёрная клавиша ${getNoteLabel(k.midi, 'solfege', true)}`}
              onPointerDown={(e) => handleKeyPointerDown(e, k.midi)}
              onPointerUp={handleKeyPointerUp}
              onPointerCancel={handleKeyPointerUp}
              onPointerLeave={(e) => {
                if (e.buttons === 1) handleKeyPointerUp(e);
              }}
              className="absolute top-0 flex flex-col justify-end items-center pb-2 cursor-pointer transition-transform duration-75"
              style={{
                left: `${k.x}px`,
                width: `${k.width}px`,
                height: '61%',
                background: bgStyle,
                borderBottomLeftRadius: '5px',
                borderBottomRightRadius: '5px',
                border: isTarget
                  ? `2px solid ${isLatched ? '#ecfdf5' : '#ffffff'}`
                  : '1px solid rgba(0, 0, 0, 0.35)',
                boxShadow: isTarget
                  ? `0 0 14px ${theme.canvas.waitGlow}`
                  : '0 4px 8px rgba(0, 0, 0, 0.32)',
                transform: isPressed ? 'translateY(2px)' : 'translateY(0)',
                zIndex: 10,
              }}
            >
              {isTarget && (
                <div
                  className={`mb-auto mt-2.5 flex items-center justify-center rounded-full ${
                    isLatched ? '' : 'animate-key-wait'
                  }`}
                  style={{
                    width: Math.min(18, Math.max(10, k.width * 0.62)),
                    height: Math.min(18, Math.max(10, k.width * 0.62)),
                    backgroundColor: '#ffffff',
                    color: isLatched ? '#059669' : theme.canvas.keyBlackTarget,
                  }}
                >
                  {isLatched ? <Check size={10} strokeWidth={3} /> : <span className="w-1.5 h-1.5 rounded-full bg-current" />}
                </div>
              )}
              {pcLabel && k.width >= 16 && (
                <span className="text-[9px] font-mono-num text-white/75 leading-none">{pcLabel}</span>
              )}
            </button>
          );
        })}

        {/* Quiet octave safety check: make sure black keys never obscure note label on bottom of white keys */}
        {isBlackKey(minMidi) && (
          <div className="sr-only">Клавиатура настроена на диапазон {minMidi}–{maxMidi}</div>
        )}
      </div>
    </div>
  );
};
