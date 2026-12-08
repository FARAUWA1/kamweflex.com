import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlignJustify, Layers, Maximize2, Minimize2, Music2, SlidersHorizontal, X } from 'lucide-react';
import { KaraokeLyricLine } from '../types';
import { ResilientImage } from './ResilientImage';

export type ScrollEasingMode = 'linear' | 'spring';

export interface KaraokeLyricsViewerProps {
  songTitle: string;
  artistName: string;
  coverUrl?: string;
  lines: KaraokeLyricLine[];
  currentTimeSec: number;
  isPlaying?: boolean;
  wordSyncEnabled?: boolean;
  mode?: 'normal' | 'fullscreen';
  lightMode?: boolean;
  onSeekSec?: (targetSec: number) => void;
  onToggleFullscreen?: () => void;
  onClose?: () => void;
  compactHeightClass?: string;
  hideHeader?: boolean;
  showTimestamps?: boolean;
  scrollEasingMode?: ScrollEasingMode;
  onToggleScrollEasing?: (mode: ScrollEasingMode) => void;
  initialDisplayStyle?: 'slide' | 'scroll';
}

export function formatLyricTimestamp(ms: number | null | undefined): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return '--:--.--';
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const hundredths = Math.floor((ms % 1000) / 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(
    hundredths
  ).padStart(2, '0')}`;
}

const scrollSpringVelocityMap = new WeakMap<HTMLElement, number>();

/**
 * Animates vertical scroll position using either steady Linear travel or a real
 * second-order Spring physics simulation (no fixed duration, silky natural deceleration).
 * Respects 'prefers-reduced-motion' and cancels cleanly on user wheel/touch interaction.
 */
export function animateScrollTop(
  container: HTMLElement,
  targetTop: number,
  durationMs: number = 420,
  easingMode: ScrollEasingMode = 'spring',
  onComplete?: () => void
): () => void {
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (prefersReducedMotion) {
    scrollSpringVelocityMap.set(container, 0);
    container.scrollTop = targetTop;
    onComplete?.();
    return () => {};
  }

  const startTop = container.scrollTop;
  const distance = targetTop - startTop;

  if (Math.abs(distance) < 1.5 && Math.abs(scrollSpringVelocityMap.get(container) || 0) < 2) {
    scrollSpringVelocityMap.set(container, 0);
    container.scrollTop = targetTop;
    onComplete?.();
    return () => {};
  }

  const prevScrollBehavior = container.style.scrollBehavior;
  container.style.scrollBehavior = 'auto';

  let cancelled = false;
  let rafId: number | null = null;

  const cleanupListeners = () => {
    container.removeEventListener('wheel', onUserInteraction);
    container.removeEventListener('touchstart', onUserInteraction);
  };

  const onUserInteraction = () => {
    cancelled = true;
    scrollSpringVelocityMap.set(container, 0);
    if (rafId !== null) cancelAnimationFrame(rafId);
    container.style.scrollBehavior = prevScrollBehavior;
  };

  container.addEventListener('wheel', onUserInteraction, { passive: true, once: true });
  container.addEventListener('touchstart', onUserInteraction, { passive: true, once: true });

  if (easingMode === 'linear') {
    scrollSpringVelocityMap.set(container, 0);
    const startTime = performance.now();
    const duration = Math.min(360, Math.max(120, durationMs));

    const stepLinear = (now: number) => {
      if (cancelled) return;
      const progress = Math.min(1, Math.max(0, (now - startTime) / duration));
      container.scrollTop = startTop + distance * progress;

      if (progress < 1) {
        rafId = requestAnimationFrame(stepLinear);
      } else {
        container.scrollTop = targetTop;
        container.style.scrollBehavior = prevScrollBehavior;
        cleanupListeners();
        onComplete?.();
      }
    };

    rafId = requestAnimationFrame(stepLinear);
  } else {
    // Critically damped spring physics: responsive launch & silky deceleration aligned with glow timing
    const stiffness = 210;
    const damping = 29;
    const fixedStepSec = 1 / 240;

    let position = startTop;
    let velocity = scrollSpringVelocityMap.get(container) || 0;
    let lastTime = performance.now();

    const stepSpring = (now: number) => {
      if (cancelled) return;
      const frameDt = Math.min(0.048, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      let remaining = frameDt;
      while (remaining > 0) {
        const dt = Math.min(fixedStepSec, remaining);
        const acceleration = -stiffness * (position - targetTop) - damping * velocity;
        velocity += acceleration * dt;
        position += velocity * dt;
        remaining -= dt;
      }

      scrollSpringVelocityMap.set(container, velocity);
      container.scrollTop = position;

      if (Math.abs(targetTop - position) < 0.35 && Math.abs(velocity) < 0.8) {
        scrollSpringVelocityMap.set(container, 0);
        container.scrollTop = targetTop;
        container.style.scrollBehavior = prevScrollBehavior;
        cleanupListeners();
        onComplete?.();
      } else {
        rafId = requestAnimationFrame(stepSpring);
      }
    };

    rafId = requestAnimationFrame(stepSpring);
  }

  return () => {
    cancelled = true;
    if (rafId !== null) cancelAnimationFrame(rafId);
    container.style.scrollBehavior = prevScrollBehavior;
    cleanupListeners();
  };
}

interface KaraokeLineRowProps {
  line: KaraokeLyricLine;
  isActive: boolean;
  isPast: boolean;
  activeCurrentMs: number;
  wordSyncEnabled: boolean;
  isFullscreen: boolean;
  lightMode: boolean;
  canSeek: boolean;
  showTimestamps?: boolean;
  onSeekLine: (startMs: number) => void;
  registerRef: (id: string, el: HTMLButtonElement | null) => void;
}

const KaraokeLineRow = memo<KaraokeLineRowProps>(
  function KaraokeLineRow({
    line,
    isActive,
    isPast,
    activeCurrentMs,
    wordSyncEnabled,
    isFullscreen,
    lightMode,
    canSeek,
    showTimestamps = true,
    onSeekLine,
    registerRef,
  }) {
    const renderWords = () => {
      if (
        wordSyncEnabled &&
        Array.isArray(line.words) &&
        line.words.length > 0 &&
        isActive
      ) {
        return (
          <span className="inline-flex flex-wrap items-baseline gap-x-1.5 gap-y-1">
            {line.words.map((w, wIdx) => {
              const endMsVal = typeof w.endMs === 'number' ? w.endMs : w.startMs + 350;
              const dur = Math.max(60, endMsVal - w.startMs);
              const progress =
                activeCurrentMs <= w.startMs
                  ? 0
                  : activeCurrentMs >= endMsVal
                  ? 100
                  : Math.min(
                      100,
                      Math.max(0, Math.round(((activeCurrentMs - w.startMs) / dur) * 100))
                    );

              return (
                <span
                  key={`${line.id}_w_${wIdx}`}
                  className={`transition-all duration-150 ${
                    progress >= 100
                      ? isFullscreen || !lightMode
                        ? 'text-amber-300 drop-shadow-[0_0_20px_rgba(251,191,36,0.95)] font-black scale-[1.03] inline-block'
                        : 'text-amber-700 font-black'
                      : progress > 0
                      ? isFullscreen || !lightMode
                        ? 'text-amber-200 drop-shadow-[0_0_14px_rgba(251,191,36,0.8)] font-black underline decoration-amber-400 decoration-2 underline-offset-4'
                        : 'text-amber-700 underline decoration-amber-500 decoration-2 underline-offset-4'
                      : isFullscreen || !lightMode
                      ? 'text-white/60 font-medium'
                      : 'text-zinc-600'
                  }`}
                >
                  {w.word}
                </span>
              );
            })}
          </span>
        );
      }

      return (
        <span
          style={{
            textShadow:
              isActive && (isFullscreen || !lightMode)
                ? '0 0 16px rgba(251, 191, 36, 1), 0 0 32px rgba(245, 158, 11, 0.75), 0 0 48px rgba(245, 158, 11, 0.45)'
                : undefined,
          }}
          className={
            isActive
              ? isFullscreen || !lightMode
                ? 'text-amber-300 drop-shadow-[0_0_22px_rgba(251,191,36,0.95)] font-black tracking-wide inline-block'
                : 'text-amber-950 font-black'
              : ''
          }
        >
          {line.text}
        </span>
      );
    };

    return (
      <button
        ref={(el) => registerRef(line.id, el)}
        type="button"
        disabled={!canSeek}
        onClick={() => {
          if (canSeek && typeof line.startMs === 'number') {
            onSeekLine(line.startMs);
          }
        }}
        className={`w-full text-left flex items-baseline justify-between gap-3 transition-[color,opacity,transform,background-color] duration-[380ms] ease-out origin-left ${
          canSeek ? 'cursor-pointer' : 'cursor-default'
        } ${
          isFullscreen ? 'pl-5 pr-4 py-2.5 text-lg sm:text-2xl' : 'pl-4 pr-3 py-2 text-sm sm:text-base'
        } ${
          isActive
            ? isFullscreen
              ? 'text-amber-300 font-extrabold scale-[1.02] opacity-100 drop-shadow-[0_0_24px_rgba(251,191,36,0.85)]'
              : lightMode
              ? 'bg-amber-100/90 text-amber-950 font-extrabold rounded-xl shadow-sm opacity-100'
              : 'text-amber-300 font-extrabold scale-[1.02] opacity-100 drop-shadow-[0_0_20px_rgba(251,191,36,0.75)]'
            : isPast
            ? isFullscreen
              ? 'text-zinc-500 font-extrabold opacity-40 hover:opacity-75 hover:text-zinc-300 scale-[0.98]'
              : lightMode
              ? 'text-zinc-400 font-extrabold opacity-45 hover:text-zinc-700'
              : 'text-zinc-500 font-extrabold opacity-40 hover:opacity-75 hover:text-zinc-300 scale-[0.98]'
            : isFullscreen
            ? 'text-zinc-300 font-extrabold opacity-65 hover:opacity-90 hover:text-white scale-[0.98]'
            : lightMode
            ? 'text-zinc-700 font-extrabold opacity-75 hover:bg-zinc-100'
            : 'text-zinc-300 font-extrabold opacity-65 hover:opacity-90 hover:bg-white/5 scale-[0.98]'
        }`}
      >
        <div className="flex-1 leading-snug">{renderWords()}</div>
        {showTimestamps && typeof line.startMs === 'number' && (
          <span
            className={`text-[10px] font-mono tabular-nums shrink-0 transition-opacity duration-300 ${
              isActive
                ? isFullscreen || !lightMode
                  ? 'text-amber-300 font-extrabold drop-shadow-[0_0_8px_rgba(251,191,36,0.6)] opacity-100'
                  : 'text-amber-700 font-extrabold opacity-100'
                : 'opacity-40'
            }`}
          >
            {formatLyricTimestamp(line.startMs)}
          </span>
        )}
      </button>
    );
  },
  (prev, next) =>
    prev.line === next.line &&
    prev.isActive === next.isActive &&
    prev.isPast === next.isPast &&
    prev.activeCurrentMs === next.activeCurrentMs &&
    prev.wordSyncEnabled === next.wordSyncEnabled &&
    prev.isFullscreen === next.isFullscreen &&
    prev.lightMode === next.lightMode &&
    prev.canSeek === next.canSeek &&
    prev.showTimestamps === next.showTimestamps
);

interface SlideKaraokeLineProps {
  line: KaraokeLyricLine;
  distance: number;
  isCurrent: boolean;
  isPast: boolean;
  activeCurrentMs: number;
  wordSyncEnabled: boolean;
  scrollEasingMode: ScrollEasingMode;
  isFullscreen: boolean;
  lightMode: boolean;
  canSeek: boolean;
  onSeekLine: (startMs: number) => void;
  registerSlideRef: (id: string, el: HTMLButtonElement | null) => void;
}

const SlideKaraokeLine = memo<SlideKaraokeLineProps>(
  function SlideKaraokeLine({
    line,
    distance,
    isCurrent,
    isPast,
    activeCurrentMs,
    wordSyncEnabled,
    scrollEasingMode,
    isFullscreen,
    lightMode,
    canSeek,
    onSeekLine,
    registerSlideRef,
  }) {
    const absDist = Math.abs(distance);
    const computedOpacity = isCurrent
      ? 1
      : isPast
      ? absDist === 1
        ? 0.48
        : absDist === 2
        ? 0.28
        : 0.14
      : absDist === 1
      ? 0.72
      : absDist === 2
      ? 0.44
      : 0.22;

    const computedScale = isCurrent
      ? 1.05
      : absDist === 1
      ? 0.96
      : absDist === 2
      ? 0.91
      : 0.87;

    // Match glow/color/scale timing directly to the upward scroll curve so color & motion arrive together
    const syncedTiming =
      scrollEasingMode === 'linear' ? '400ms linear' : '380ms cubic-bezier(0.16, 1, 0.3, 1)';

    return (
      <button
        ref={(el) => registerSlideRef(line.id, el)}
        type="button"
        disabled={!canSeek}
        onClick={() => {
          if (canSeek && typeof line.startMs === 'number') {
            onSeekLine(line.startMs);
          }
        }}
        style={{
          opacity: computedOpacity,
          transform: `scale(${computedScale})`,
          transition: `transform ${syncedTiming}, opacity ${syncedTiming}`,
        }}
        className={`w-full max-w-2xl mx-auto px-3 sm:px-6 text-center bg-transparent border-0 shadow-none outline-none select-none will-change-transform origin-center ${
          isFullscreen ? 'py-2.5 sm:py-3.5' : 'py-2 sm:py-2.5'
        } ${canSeek ? 'cursor-pointer hover:opacity-95' : 'cursor-default'}`}
      >
        <div
          style={{
            textShadow:
              isCurrent && (isFullscreen || !lightMode)
                ? '0 0 18px rgba(255, 255, 255, 0.9), 0 0 32px rgba(251, 191, 36, 0.72), 0 0 50px rgba(245, 158, 11, 0.4)'
                : 'none',
            transition: `color ${syncedTiming}, text-shadow ${syncedTiming}`,
          }}
          className={`leading-snug tracking-tight font-extrabold ${
            isFullscreen ? 'text-xl sm:text-3xl md:text-4xl' : 'text-base sm:text-xl'
          } ${
            isCurrent
              ? isFullscreen
                ? 'text-white'
                : lightMode
                ? 'text-amber-700'
                : 'text-amber-300'
              : isPast
              ? lightMode
                ? 'text-zinc-400'
                : 'text-zinc-400/90'
              : lightMode
              ? 'text-zinc-700'
              : 'text-zinc-200'
          }`}
        >
          {isCurrent && wordSyncEnabled && Array.isArray(line.words) && line.words.length > 0 ? (
            <span className="inline-flex flex-wrap items-baseline justify-center gap-x-1.5 sm:gap-x-2 gap-y-1">
              {line.words.map((w, wIdx) => {
                const endMsVal = typeof w.endMs === 'number' ? w.endMs : w.startMs + 350;
                const dur = Math.max(60, endMsVal - w.startMs);
                const progress =
                  activeCurrentMs <= w.startMs
                    ? 0
                    : activeCurrentMs >= endMsVal
                    ? 100
                    : Math.min(
                        100,
                        Math.max(0, Math.round(((activeCurrentMs - w.startMs) / dur) * 100))
                      );

                return (
                  <span
                    key={`${line.id}_slide_w_${wIdx}`}
                    className={`transition-colors duration-150 ${
                      progress >= 100
                        ? lightMode && !isFullscreen
                          ? 'text-amber-700'
                          : 'text-amber-300 drop-shadow-[0_0_20px_rgba(251,191,36,0.95)]'
                        : progress > 0
                        ? lightMode && !isFullscreen
                          ? 'text-amber-600 underline decoration-amber-500 decoration-2'
                          : 'text-amber-200 underline decoration-amber-400 decoration-2'
                        : lightMode && !isFullscreen
                        ? 'text-zinc-500'
                        : 'text-white/60'
                    }`}
                  >
                    {w.word}
                  </span>
                );
              })}
            </span>
          ) : (
            <span>{line.text}</span>
          )}
        </div>
      </button>
    );
  },
  (prev, next) =>
    prev.line === next.line &&
    prev.distance === next.distance &&
    prev.isCurrent === next.isCurrent &&
    prev.isPast === next.isPast &&
    prev.activeCurrentMs === next.activeCurrentMs &&
    prev.wordSyncEnabled === next.wordSyncEnabled &&
    prev.scrollEasingMode === next.scrollEasingMode &&
    prev.isFullscreen === next.isFullscreen &&
    prev.lightMode === next.lightMode &&
    prev.canSeek === next.canSeek
);

export const KaraokeLyricsViewer: React.FC<KaraokeLyricsViewerProps> = ({
  songTitle,
  artistName,
  coverUrl,
  lines,
  currentTimeSec,
  wordSyncEnabled = false,
  mode = 'normal',
  lightMode = false,
  onSeekSec,
  onToggleFullscreen,
  onClose,
  compactHeightClass = 'max-h-[360px]',
  hideHeader = false,
  showTimestamps = true,
  scrollEasingMode = 'spring',
  onToggleScrollEasing,
  initialDisplayStyle = 'slide',
}) => {
  const [viewStyle, setViewStyle] = useState<'slide' | 'scroll'>(initialDisplayStyle);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const lineRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const prevMsRef = useRef<number>(0);
  const prevScrollTargetRef = useRef<number>(-2);
  const activeScrollAnimRef = useRef<(() => void) | null>(null);
  const userManualScrollUntilRef = useRef<number>(0);
  const programmaticScrollRef = useRef<boolean>(false);
  const slideViewportRef = useRef<HTMLDivElement | null>(null);
  const slideTrackRef = useRef<HTMLDivElement | null>(null);
  const slideLineRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const hasPlacedSlideOnceRef = useRef<boolean>(false);
  const prevFocalSlideIndexRef = useRef<number>(-1);
  const slideManualOffsetRef = useRef<number>(0);
  const slideManualResumeTimerRef = useRef<number | null>(null);
  const slideTouchStartYRef = useRef<number | null>(null);
  const slideTouchBaseOffsetRef = useRef<number>(0);
  const prevSlideMsRef = useRef<number>(0);
  const prevSlideLinesKeyRef = useRef<string>('');
  const slideSpringRafRef = useRef<number | null>(null);
  const slideSpringPosRef = useRef<number>(0);
  const slideSpringVelRef = useRef<number>(0);
  const slideSpringTargetRef = useRef<number>(0);

  const stopSlideSpring = useCallback(() => {
    if (slideSpringRafRef.current !== null) {
      window.cancelAnimationFrame(slideSpringRafRef.current);
      slideSpringRafRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      if (activeScrollAnimRef.current) {
        activeScrollAnimRef.current();
        activeScrollAnimRef.current = null;
      }
      if (slideManualResumeTimerRef.current !== null) {
        window.clearTimeout(slideManualResumeTimerRef.current);
        slideManualResumeTimerRef.current = null;
      }
      stopSlideSpring();
    };
  }, [stopSlideSpring]);

  const registerRef = useCallback((id: string, el: HTMLButtonElement | null) => {
    lineRefs.current[id] = el;
  }, []);

  const registerSlideRef = useCallback((id: string, el: HTMLButtonElement | null) => {
    slideLineRefs.current[id] = el;
  }, []);

  const handleSeekLine = useCallback(
    (startMs: number) => {
      if (!onSeekSec) return;
      userManualScrollUntilRef.current = 0;
      slideManualOffsetRef.current = 0;
      if (slideManualResumeTimerRef.current !== null) {
        window.clearTimeout(slideManualResumeTimerRef.current);
        slideManualResumeTimerRef.current = null;
      }
      onSeekSec(Math.max(0, startMs / 1000));
    },
    [onSeekSec]
  );

  const validLines = useMemo(
    () => lines.filter((ln) => String(ln.text || '').trim().length > 0),
    [lines]
  );

  // Precompute effective chronological bounds once per lyric edit so 8+ minute songs stay O(log N) / zero-alloc
  const indexedBounds = useMemo(() => {
    return validLines.map((line, i) => {
      const start = typeof line.startMs === 'number' && Number.isFinite(line.startMs) ? line.startMs : null;
      if (start === null) {
        return { start: null as number | null, holdGraceEnd: 0 };
      }
      let nextStart: number | undefined;
      for (let j = i + 1; j < validLines.length; j += 1) {
        if (typeof validLines[j].startMs === 'number') {
          nextStart = validLines[j].startMs as number;
          break;
        }
      }
      const explicitEnd =
        typeof line.endMs === 'number' && line.endMs > start ? line.endMs : null;
      const effectiveEnd =
        explicitEnd !== null
          ? explicitEnd
          : typeof nextStart === 'number' && nextStart > start
          ? nextStart
          : start + 6500;
      // Hold highlight smoothly right up to the next vocal line during singing sections
      // (releasing only during genuine extended >4.5s instrumental interludes after phrase end)
      const holdGraceEnd =
        typeof nextStart === 'number' && nextStart > start
          ? nextStart - effectiveEnd <= 4500
            ? nextStart
            : Math.min(nextStart, effectiveEnd + 4200)
          : effectiveEnd + 3500;
      return { start, holdGraceEnd };
    });
  }, [validLines]);

  const currentMs = Math.max(0, Math.round((Number(currentTimeSec) || 0) * 1000));

  const { activeLineIndex, lastReachedIndex } = useMemo(() => {
    let activeIdx = -1;
    let reachedIdx = -1;

    for (let i = 0; i < indexedBounds.length; i += 1) {
      const { start, holdGraceEnd } = indexedBounds[i];
      if (start === null) continue;
      if (currentMs >= start) {
        reachedIdx = i;
        if (currentMs < holdGraceEnd) {
          activeIdx = i;
        } else if (activeIdx === i) {
          activeIdx = -1;
        }
      } else {
        break;
      }
    }

    return { activeLineIndex: activeIdx, lastReachedIndex: reachedIdx };
  }, [indexedBounds, currentMs]);

  const scrollTargetIndex = activeLineIndex >= 0 ? activeLineIndex : lastReachedIndex;
  const focalSlideIndex = activeLineIndex >= 0 ? activeLineIndex : Math.max(0, lastReachedIndex);

  const applySlideTrackTransform = useCallback(
    (instant: boolean): boolean => {
      const viewport = slideViewportRef.current;
      const track = slideTrackRef.current;
      if (!viewport || !track || validLines.length === 0) return false;

      const clampedIdx = Math.max(0, Math.min(validLines.length - 1, focalSlideIndex));
      const targetLine = validLines[clampedIdx];
      const lineEl = targetLine ? slideLineRefs.current[targetLine.id] : null;
      if (!lineEl) return false;

      const viewportHeight = viewport.clientHeight;
      if (viewportHeight <= 0) return false;

      const lineCenter = lineEl.offsetTop + lineEl.offsetHeight / 2;
      const baseTranslateY = viewportHeight / 2 - lineCenter;
      const rawOffset = baseTranslateY + slideManualOffsetRef.current;

      const maxTranslateY = viewportHeight * 0.48;
      const minTranslateY = viewportHeight * 0.52 - track.scrollHeight;
      const clampedTranslateY = Math.max(
        Math.min(minTranslateY, maxTranslateY),
        Math.min(maxTranslateY, rawOffset)
      );

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      slideSpringTargetRef.current = clampedTranslateY;

      if (instant || prefersReducedMotion) {
        stopSlideSpring();
        slideSpringPosRef.current = clampedTranslateY;
        slideSpringVelRef.current = 0;
        track.style.transition = 'none';
        track.style.transform = `translate3d(0, ${clampedTranslateY.toFixed(1)}px, 0)`;
        void track.offsetHeight;
        return true;
      }

      if (scrollEasingMode === 'linear') {
        stopSlideSpring();
        slideSpringPosRef.current = clampedTranslateY;
        slideSpringVelRef.current = 0;
        track.style.transition = 'transform 400ms linear';
        track.style.transform = `translate3d(0, ${clampedTranslateY.toFixed(1)}px, 0)`;
        return true;
      }

      // Critically damped spring (~380ms settle) synchronized with SlideKaraokeLine glow/scale timing
      track.style.transition = 'none';
      if (slideSpringRafRef.current !== null) {
        return true;
      }

      const stiffness = 210;
      const damping = 29;
      const fixedStepSec = 1 / 240;
      let lastTime = performance.now();

      const stepSlideSpring = (now: number) => {
        const activeTrack = slideTrackRef.current;
        if (!activeTrack) {
          slideSpringRafRef.current = null;
          return;
        }

        const frameDt = Math.min(0.048, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        const target = slideSpringTargetRef.current;
        let pos = slideSpringPosRef.current;
        let vel = slideSpringVelRef.current;

        let remaining = frameDt;
        while (remaining > 0) {
          const dt = Math.min(fixedStepSec, remaining);
          const accel = -stiffness * (pos - target) - damping * vel;
          vel += accel * dt;
          pos += vel * dt;
          remaining -= dt;
        }

        slideSpringPosRef.current = pos;
        slideSpringVelRef.current = vel;
        activeTrack.style.transform = `translate3d(0, ${pos.toFixed(2)}px, 0)`;

        if (Math.abs(target - pos) < 0.25 && Math.abs(vel) < 0.5) {
          slideSpringPosRef.current = target;
          slideSpringVelRef.current = 0;
          activeTrack.style.transform = `translate3d(0, ${target.toFixed(1)}px, 0)`;
          slideSpringRafRef.current = null;
        } else {
          slideSpringRafRef.current = window.requestAnimationFrame(stepSlideSpring);
        }
      };

      slideSpringRafRef.current = window.requestAnimationFrame(stepSlideSpring);
      return true;
    },
    [validLines, focalSlideIndex, scrollEasingMode, stopSlideSpring]
  );

  const applySlideRef = useRef(applySlideTrackTransform);
  applySlideRef.current = applySlideTrackTransform;

  // Reset initial placement flag when switching viewStyle or song lyrics
  const linesSignature = `${validLines[0]?.id || ''}:${validLines.length}:${mode}:${viewStyle}`;
  useEffect(() => {
    if (prevSlideLinesKeyRef.current !== linesSignature) {
      prevSlideLinesKeyRef.current = linesSignature;
      hasPlacedSlideOnceRef.current = false;
      prevFocalSlideIndexRef.current = -1;
      slideManualOffsetRef.current = 0;
    }
  }, [linesSignature]);

  // Continuous GPU-accelerated slide synchronization (snaps instantly on mount/seek, glides smoothly per line)
  useEffect(() => {
    if (viewStyle !== 'slide' || validLines.length === 0) return;

    const jumpedMs = Math.abs(currentMs - prevSlideMsRef.current);
    prevSlideMsRef.current = currentMs;
    const isSeekOrReplay = jumpedMs > 1400;
    const focalChanged = focalSlideIndex !== prevFocalSlideIndexRef.current;
    const shouldSnapInstant = !hasPlacedSlideOnceRef.current || isSeekOrReplay;

    if (!shouldSnapInstant && !focalChanged) {
      return;
    }

    if (isSeekOrReplay) {
      slideManualOffsetRef.current = 0;
    }

    if (slideManualOffsetRef.current !== 0 && !isSeekOrReplay) {
      return;
    }

    if (applySlideTrackTransform(shouldSnapInstant)) {
      hasPlacedSlideOnceRef.current = true;
      prevFocalSlideIndexRef.current = focalSlideIndex;
    }
  }, [viewStyle, focalSlideIndex, currentMs, validLines.length, applySlideTrackTransform]);

  // Re-center ONLY when viewport dimensions genuinely change (never re-subscribe on line transitions!)
  useEffect(() => {
    if (viewStyle !== 'slide' || validLines.length === 0) return;
    const viewport = slideViewportRef.current;
    if (!viewport || typeof ResizeObserver === 'undefined') return;
    let prevW = viewport.clientWidth;
    let prevH = viewport.clientHeight;
    const observer = new ResizeObserver(() => {
      const nextW = viewport.clientWidth;
      const nextH = viewport.clientHeight;
      if (nextW <= 0 || nextH <= 0) return;
      if (!hasPlacedSlideOnceRef.current || nextW !== prevW || nextH !== prevH) {
        prevW = nextW;
        prevH = nextH;
        if (applySlideRef.current(true)) {
          hasPlacedSlideOnceRef.current = true;
        }
      }
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [viewStyle, validLines.length]);

  const scheduleSlideManualRecenter = useCallback(() => {
    if (slideManualResumeTimerRef.current !== null) {
      window.clearTimeout(slideManualResumeTimerRef.current);
    }
    slideManualResumeTimerRef.current = window.setTimeout(() => {
      slideManualResumeTimerRef.current = null;
      slideManualOffsetRef.current = 0;
      applySlideTrackTransform(false);
    }, 2600);
  }, [applySlideTrackTransform]);

  // Drift-free scroll centering for List ('scroll') view
  useEffect(() => {
    if (viewStyle !== 'scroll') return;

    const jumpedMs = Math.abs(currentMs - prevMsRef.current);
    prevMsRef.current = currentMs;
    const isSeekOrReplayJump = jumpedMs > 1400;
    const targetChanged = scrollTargetIndex !== prevScrollTargetRef.current;

    if (!targetChanged && !isSeekOrReplayJump) {
      return;
    }
    prevScrollTargetRef.current = scrollTargetIndex;

    if (!isSeekOrReplayJump && performance.now() < userManualScrollUntilRef.current) {
      return;
    }

    const container = scrollContainerRef.current;
    if (!container) return;

    if (scrollTargetIndex < 0) {
      if (currentMs < 600) {
        programmaticScrollRef.current = true;
        container.scrollTo({ top: 0, behavior: 'auto' });
        window.setTimeout(() => {
          programmaticScrollRef.current = false;
        }, 60);
      }
      return;
    }

    const targetLine = validLines[scrollTargetIndex];
    if (!targetLine) return;
    const el = lineRefs.current[targetLine.id];
    if (el) {
      const targetTop = Math.max(0, el.offsetTop - container.clientHeight / 2 + el.clientHeight / 2);
      programmaticScrollRef.current = true;
      if (activeScrollAnimRef.current) {
        activeScrollAnimRef.current();
        activeScrollAnimRef.current = null;
      }
      activeScrollAnimRef.current = animateScrollTop(
        container,
        targetTop,
        scrollEasingMode === 'linear' ? 360 : 520,
        scrollEasingMode,
        () => {
          programmaticScrollRef.current = false;
          activeScrollAnimRef.current = null;
        }
      );
    }
  }, [viewStyle, scrollTargetIndex, currentMs, validLines, scrollEasingMode]);

  const isFullscreen = mode === 'fullscreen';
  const canSeek = Boolean(onSeekSec);

  return (
    <div
      className={`flex flex-col relative ${
        isFullscreen
          ? 'fixed inset-0 z-[170] bg-[#121212] text-white overflow-hidden'
          : lightMode
          ? 'rounded-3xl bg-white/60 text-zinc-900 overflow-hidden'
          : 'rounded-3xl bg-transparent text-white overflow-hidden'
      }`}
    >
      {isFullscreen && coverUrl && (
        <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[#121212]" aria-hidden="true">
          <ResilientImage
            key={coverUrl}
            src={coverUrl}
            kind="cover"
            alt=""
            loading="eager"
            className="w-full h-full object-cover object-center opacity-95 transition-opacity duration-500"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/45 to-black/80" />
        </div>
      )}

      {/* Top Bar (Hidden when embedded in player with hideHeader=true to eliminate congestion) */}
      {!hideHeader && (
        <div
          className={`relative z-10 px-4 sm:px-6 py-3 border-b flex items-center justify-between gap-3 ${
            isFullscreen
              ? 'bg-black/45 backdrop-blur-md border-white/10'
              : lightMode
              ? 'bg-white border-zinc-200'
              : 'bg-black/40 backdrop-blur-md border-white/10'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            {coverUrl ? (
              <ResilientImage
                src={coverUrl}
                kind="cover"
                alt={songTitle}
                className="w-9 h-9 rounded-xl object-cover border border-amber-500/30 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                <Music2 className="w-4 h-4" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h4 className="text-xs sm:text-sm font-black truncate">{songTitle}</h4>
                <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30 text-[10px] font-extrabold inline-flex items-center gap-1 shrink-0">
                  Lyrics
                </span>
              </div>
              <p
                className={`text-[11px] truncate ${
                  isFullscreen || !lightMode ? 'text-zinc-400' : 'text-zinc-500'
                }`}
              >
                {artistName} • Tap any lyric line to jump to that moment
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* View Style Toggle (Slide vs List) */}
            <button
              type="button"
              onClick={() => setViewStyle((prev) => (prev === 'slide' ? 'scroll' : 'slide'))}
              title={viewStyle === 'slide' ? 'Switch to Full List View' : 'Switch to Slide View'}
              aria-label={viewStyle === 'slide' ? 'Switch to Full List View' : 'Switch to Slide View'}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-extrabold border flex items-center gap-1.5 transition cursor-pointer select-none ${
                viewStyle === 'slide'
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 shadow-sm'
                  : isFullscreen || !lightMode
                  ? 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border-zinc-700'
                  : 'bg-zinc-100 hover:bg-zinc-200 text-zinc-700 border-zinc-300'
              }`}
            >
              {viewStyle === 'slide' ? (
                <>
                  <Layers className="w-3.5 h-3.5 text-amber-400" />
                  <span className="hidden sm:inline">Slide Style</span>
                  <span className="sm:hidden">Slide</span>
                </>
              ) : (
                <>
                  <AlignJustify className="w-3.5 h-3.5 text-zinc-400" />
                  <span className="hidden sm:inline">List Style</span>
                  <span className="sm:hidden">List</span>
                </>
              )}
            </button>

            {onToggleScrollEasing && (
              <button
                type="button"
                onClick={() =>
                  onToggleScrollEasing(scrollEasingMode === 'spring' ? 'linear' : 'spring')
                }
                title={`Smooth-scrolling easing: ${scrollEasingMode}. Tap to switch to ${
                  scrollEasingMode === 'spring' ? 'linear' : 'spring'
                }`}
                aria-label={`Switch smooth-scrolling easing to ${
                  scrollEasingMode === 'spring' ? 'linear' : 'spring'
                }`}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-extrabold border flex items-center gap-1.5 transition cursor-pointer select-none ${
                  scrollEasingMode === 'spring'
                    ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border-amber-500/40 shadow-sm'
                    : isFullscreen || !lightMode
                    ? 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border-zinc-700'
                    : 'bg-zinc-100 hover:bg-zinc-200 text-zinc-700 border-zinc-300'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400" />
                <span className="capitalize hidden min-[420px]:inline">{scrollEasingMode}</span>
              </button>
            )}

            {/* When expanded: Hide exit button and place Minimize at top-right corner */}
            {isFullscreen ? (
              <button
                type="button"
                onClick={onToggleFullscreen || onClose}
                title="Minimize Lyrics"
                aria-label="Minimize Lyrics"
                className="px-3 py-1.5 sm:py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-extrabold transition cursor-pointer flex items-center gap-1.5 text-[#1DB954]"
              >
                <Minimize2 className="w-4 h-4" />
                <span>Minimize</span>
              </button>
            ) : onToggleFullscreen ? (
              <button
                type="button"
                onClick={onToggleFullscreen}
                title="Expand Lyrics"
                aria-label="Expand Lyrics"
                className={`p-2 rounded-xl text-xs font-extrabold border flex items-center justify-center transition cursor-pointer ${
                  lightMode
                    ? 'bg-zinc-100 hover:bg-zinc-200 text-zinc-800 border-zinc-300'
                    : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border-zinc-700'
                }`}
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            ) : null}

            {!isFullscreen && onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close lyrics"
                className={`p-2 rounded-xl border transition cursor-pointer ${
                  lightMode
                    ? 'bg-zinc-100 hover:bg-zinc-200 text-zinc-700 border-zinc-300'
                    : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border-zinc-700'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Lyrics Stage: Continuous GPU-Translated Vertical Slide OR Smooth Synchronized List */}
      {viewStyle === 'slide' ? (
        <div
          ref={slideViewportRef}
          onWheel={(e) => {
            if (validLines.length <= 1) return;
            slideManualOffsetRef.current -= e.deltaY * 0.75;
            applySlideTrackTransform(true);
            scheduleSlideManualRecenter();
          }}
          onTouchStart={(e) => {
            if (e.touches.length === 1) {
              slideTouchStartYRef.current = e.touches[0].clientY;
              slideTouchBaseOffsetRef.current = slideManualOffsetRef.current;
            }
          }}
          onTouchMove={(e) => {
            if (slideTouchStartYRef.current === null || e.touches.length !== 1) return;
            const deltaY = e.touches[0].clientY - slideTouchStartYRef.current;
            slideManualOffsetRef.current = slideTouchBaseOffsetRef.current + deltaY;
            applySlideTrackTransform(true);
            scheduleSlideManualRecenter();
          }}
          onTouchEnd={() => {
            slideTouchStartYRef.current = null;
            if (slideManualOffsetRef.current !== 0) {
              scheduleSlideManualRecenter();
            }
          }}
          style={{
            maskImage:
              'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.72) 14%, black 28%, black 72%, rgba(0,0,0,0.72) 86%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.72) 14%, black 28%, black 72%, rgba(0,0,0,0.72) 86%, transparent 100%)',
          }}
          className={`relative z-10 flex-1 min-h-0 overflow-hidden select-none touch-pan-y ${
            isFullscreen ? 'h-full max-w-4xl mx-auto w-full' : `h-[196px] sm:h-[236px] w-full ${compactHeightClass}`
          }`}
        >
          {validLines.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-zinc-500 font-semibold">
              No synchronized lyric lines available yet.
            </div>
          ) : (
            <div ref={slideTrackRef} className="w-full flex flex-col items-center will-change-transform">
              {validLines.map((line, idx) => {
                const distance = idx - focalSlideIndex;
                const isCurrent = distance === 0;
                const isPast = distance < 0;

                return (
                  <SlideKaraokeLine
                    key={line.id}
                    line={line}
                    distance={distance}
                    isCurrent={isCurrent}
                    isPast={isPast}
                    activeCurrentMs={isCurrent && wordSyncEnabled ? currentMs : 0}
                    wordSyncEnabled={wordSyncEnabled}
                    scrollEasingMode={scrollEasingMode}
                    isFullscreen={isFullscreen}
                    lightMode={lightMode}
                    canSeek={canSeek && typeof line.startMs === 'number'}
                    onSeekLine={handleSeekLine}
                    registerSlideRef={registerSlideRef}
                  />
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Synchronized Scrolling Stage with Soft Ambient Masks */
        <div className="relative z-10 flex-1 min-h-0 overflow-hidden">
          <div
            ref={scrollContainerRef}
            onWheel={() => {
              userManualScrollUntilRef.current = performance.now() + 2600;
            }}
            onTouchMove={() => {
              userManualScrollUntilRef.current = performance.now() + 2600;
            }}
            style={{
              maskImage:
                'linear-gradient(to bottom, transparent 0%, black 12%, black 88%, transparent 100%)',
              WebkitMaskImage:
                'linear-gradient(to bottom, transparent 0%, black 12%, black 88%, transparent 100%)',
            }}
            className={`relative overflow-y-auto px-4 sm:px-6 py-6 space-y-1.5 overscroll-contain ${
              isFullscreen ? 'h-full py-14 sm:py-20 max-w-4xl mx-auto w-full' : compactHeightClass
            }`}
          >
            {validLines.length === 0 ? (
              <div className="py-12 text-center text-xs text-zinc-500 font-semibold">
                No synchronized lyric lines available yet.
              </div>
            ) : (
              validLines.map((line, idx) => {
                const isActive = idx === activeLineIndex;
                const isPast =
                  activeLineIndex >= 0
                    ? idx < activeLineIndex
                    : lastReachedIndex >= 0 && idx <= lastReachedIndex;

                return (
                  <KaraokeLineRow
                    key={line.id}
                    line={line}
                    isActive={isActive}
                    isPast={isPast}
                    activeCurrentMs={isActive && wordSyncEnabled ? currentMs : 0}
                    wordSyncEnabled={wordSyncEnabled}
                    isFullscreen={isFullscreen}
                    lightMode={lightMode}
                    canSeek={canSeek && typeof line.startMs === 'number'}
                    showTimestamps={showTimestamps}
                    onSeekLine={handleSeekLine}
                    registerRef={registerRef}
                  />
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
