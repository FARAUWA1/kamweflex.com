import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { ArrowRight } from 'lucide-react';
import { Track } from '../types';

export interface InfiniteMusicCarouselHandle {
  scrollStep: (dir: -1 | 1) => void;
}

interface InfiniteMusicCarouselProps {
  carouselId: string;
  items: Track[];
  renderCard: (track: Track, originalRankIdx: number, extraClassName?: string) => React.ReactNode;
  autoScroll?: boolean;
  speedPxPerSec?: number;
  pauseDurationMs?: number;
  glideDurationMs?: number;
  featuredSizing?: boolean;
  ariaLabel?: string;
}

function easeInOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return clamped < 0.5
    ? 4 * clamped * clamped * clamped
    : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
}

interface ScrollIndicatorState {
  canScroll: boolean;
  progress: number;
  thumbWidthPct: number;
  stopOffsets: number[];
  activeStopIdx: number;
  firstVisibleNum: number;
  lastVisibleNum: number;
}

/**
 * Bounded horizontal 4-card music carousel with:
 * 1. One-card automatic scroll-and-return on website open or refresh:
 *    Smoothly scrolls right-to-left by exactly 1 card to reveal the next card, holds briefly,
 *    and glides back to its normal starting position (`scrollLeft = 0`).
 * 2. Live interactive Scroll Indicator bar + clickable card-stop dots underneath the cards
 *    so users immediately see that the 4 cards above are horizontally scrollable.
 * 3. Smooth manual touch, trackpad/wheel, mouse drag, dot-click, and arrow-button scrolling
 *    from beginning to end (never loops, never blocks vertical page scrolling).
 */
export const InfiniteMusicCarousel = forwardRef<
  InfiniteMusicCarouselHandle,
  InfiniteMusicCarouselProps
>(function InfiniteMusicCarousel(
  {
    carouselId,
    items,
    renderCard,
    autoScroll = true,
    featuredSizing = false,
    ariaLabel = 'Music carousel',
  },
  ref
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const firstSlotRef = useRef<HTMLDivElement | null>(null);
  const secondSlotRef = useRef<HTMLDivElement | null>(null);
  const thirdSlotRef = useRef<HTMLDivElement | null>(null);

  const oneCardStridePxRef = useRef<number>(0);
  const twoCardStridePxRef = useRef<number>(0);
  const programmaticScrollActiveRef = useRef<boolean>(false);

  // Intro 1-card scroll-and-return state (runs once after website open or refresh when visible)
  const hasPlayedIntroRef = useRef<boolean>(false);
  const hasUserInteractedRef = useRef<boolean>(false);
  const introReadyAtRef = useRef<number>(0);

  const touchActiveRef = useRef<boolean>(false);
  const touchGestureRef = useRef<{ startX: number; startY: number } | null>(null);
  const focusActiveRef = useRef<boolean>(false);
  const isVisibleInViewportRef = useRef<boolean>(false);
  const isTabVisibleRef = useRef<boolean>(true);
  const reducedMotionRef = useRef<boolean>(false);

  const activeTweenRef = useRef<
    | {
        kind: 'intro_one_card';
        originScrollLeft: number;
        oneCardDistancePx: number;
        phase: 'forward' | 'hold' | 'return';
        phaseStartTs: number;
        forwardDurationMs: number;
        holdDurationMs: number;
        returnDurationMs: number;
      }
    | {
        kind: 'manual_target';
        startScrollLeft: number;
        targetScrollLeft: number;
        startTs: number;
        durationMs: number;
      }
    | null
  >(null);

  // Desktop mouse drag-to-scroll state
  const mouseDragRef = useRef<{
    isDown: boolean;
    isDragging: boolean;
    startX: number;
    startY: number;
    lastX: number;
  }>({
    isDown: false,
    isDragging: false,
    startX: 0,
    startY: 0,
    lastX: 0,
  });
  const suppressNextClickRef = useRef<boolean>(false);
  const [isMouseGrabbing, setIsMouseGrabbing] = useState(false);

  const [indicator, setIndicator] = useState<ScrollIndicatorState>(() => ({
    canScroll: items.length > 2,
    progress: 0,
    thumbWidthPct: items.length > 0 ? Math.min(100, Math.max(25, (2 / items.length) * 100)) : 100,
    stopOffsets: items.length > 2 ? [0, 1] : [0],
    activeStopIdx: 0,
    firstVisibleNum: 1,
    lastVisibleNum: Math.min(2, Math.max(1, items.length)),
  }));

  // Preserves existing KamweFlex card sizing (~2 cards visible side-by-side)
  const cardWidthClasses = featuredSizing
    ? 'w-[calc(48.5%-0.375rem)] max-[330px]:w-[85%] sm:w-[calc(48.8%-0.5rem)] lg:w-[calc(48.8%-0.5rem)] shrink-0'
    : 'w-[calc(48.2%-0.375rem)] max-[330px]:w-[85%] sm:w-[calc(48.5%-0.5rem)] lg:w-[calc(48.6%-0.5rem)] shrink-0';

  const updateScrollIndicator = useCallback(() => {
    const el = containerRef.current;
    if (!el || items.length === 0) return;

    const maxScrollLeft = Math.max(0, el.scrollWidth - el.clientWidth);
    const canScroll = maxScrollLeft > 8 && items.length > 1;
    const oneStride =
      oneCardStridePxRef.current > 24
        ? oneCardStridePxRef.current
        : Math.max(140, Math.round(el.clientWidth * 0.5));

    const rawProgress = canScroll ? Math.max(0, Math.min(1, el.scrollLeft / maxScrollLeft)) : 0;
    const thumbWidthPct = canScroll
      ? Math.min(75, Math.max(25, (el.clientWidth / Math.max(1, el.scrollWidth)) * 100))
      : 100;

    // Build distinct card-by-card stop offsets (e.g. for 4 cards with 2 visible -> 3 stops: Card 1, Card 2, Card 3-4)
    const stops: number[] = [0];
    if (canScroll && oneStride > 0) {
      for (let i = 1; i < items.length; i += 1) {
        const candidate = Math.min(maxScrollLeft, Math.round(i * oneStride));
        if (candidate - stops[stops.length - 1] > 18) {
          stops.push(candidate);
        }
        if (candidate >= maxScrollLeft - 4) break;
      }
      if (maxScrollLeft - stops[stops.length - 1] > 18) {
        stops.push(maxScrollLeft);
      } else if (stops.length > 1) {
        stops[stops.length - 1] = maxScrollLeft;
      }
    }

    let closestStopIdx = 0;
    let bestDist = Number.POSITIVE_INFINITY;
    for (let s = 0; s < stops.length; s += 1) {
      const d = Math.abs(el.scrollLeft - stops[s]);
      if (d < bestDist) {
        bestDist = d;
        closestStopIdx = s;
      }
    }

    const approxFirstIdx = canScroll
      ? Math.min(
          Math.max(0, items.length - 1),
          Math.round(el.scrollLeft / Math.max(1, oneStride))
        )
      : 0;
    const approxVisibleCards = Math.max(1, Math.round(el.clientWidth / Math.max(1, oneStride)));
    const firstVisibleNum = Math.min(items.length, approxFirstIdx + 1);
    const lastVisibleNum = Math.min(items.length, firstVisibleNum + approxVisibleCards - 1);

    setIndicator((prev) => {
      if (
        prev.canScroll === canScroll &&
        Math.abs(prev.progress - rawProgress) < 0.006 &&
        Math.abs(prev.thumbWidthPct - thumbWidthPct) < 0.5 &&
        prev.activeStopIdx === closestStopIdx &&
        prev.stopOffsets.length === stops.length &&
        prev.firstVisibleNum === firstVisibleNum &&
        prev.lastVisibleNum === lastVisibleNum
      ) {
        return prev;
      }
      return {
        canScroll,
        progress: rawProgress,
        thumbWidthPct,
        stopOffsets: stops,
        activeStopIdx: closestStopIdx,
        firstVisibleNum,
        lastVisibleNum,
      };
    });
  }, [items.length]);

  const measureGeometry = useCallback(() => {
    const el = containerRef.current;
    const first = firstSlotRef.current;
    const second = secondSlotRef.current;
    const third = thirdSlotRef.current;
    if (!el) return;

    if (first && second && second.offsetLeft > first.offsetLeft) {
      oneCardStridePxRef.current = second.offsetLeft - first.offsetLeft;
    } else {
      oneCardStridePxRef.current = Math.max(140, Math.round(el.clientWidth * 0.5));
    }

    if (first && third && third.offsetLeft > first.offsetLeft) {
      twoCardStridePxRef.current = third.offsetLeft - first.offsetLeft;
    } else {
      twoCardStridePxRef.current = Math.max(200, oneCardStridePxRef.current * 2);
    }

    updateScrollIndicator();
  }, [updateScrollIndicator]);

  const stopAutoAnimationOnManualInteraction = useCallback(() => {
    hasUserInteractedRef.current = true;
    hasPlayedIntroRef.current = true;
    if (activeTweenRef.current?.kind === 'intro_one_card') {
      activeTweenRef.current = null;
    }
  }, []);

  const animateToScrollTarget = useCallback(
    (targetScrollLeft: number, durationMs = 440) => {
      const el = containerRef.current;
      if (!el) return;
      stopAutoAnimationOnManualInteraction();

      const maxScrollLeft = Math.max(0, el.scrollWidth - el.clientWidth);
      const clampedTarget = Math.max(0, Math.min(maxScrollLeft, targetScrollLeft));
      if (Math.abs(clampedTarget - el.scrollLeft) < 1) return;

      activeTweenRef.current = {
        kind: 'manual_target',
        startScrollLeft: el.scrollLeft,
        targetScrollLeft: clampedTarget,
        startTs: performance.now(),
        durationMs,
      };
    },
    [stopAutoAnimationOnManualInteraction]
  );

  // Measure card stride on mount, next animation frame, and across responsive resize changes
  useEffect(() => {
    measureGeometry();
    const rafId = window.requestAnimationFrame(() => {
      measureGeometry();
    });
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') {
      return () => window.cancelAnimationFrame(rafId);
    }

    const ro = new ResizeObserver(() => {
      measureGeometry();
    });
    ro.observe(el);
    if (firstSlotRef.current) ro.observe(firstSlotRef.current);
    if (secondSlotRef.current) ro.observe(secondSlotRef.current);
    if (thirdSlotRef.current) ro.observe(thirdSlotRef.current);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [items.length, measureGeometry]);

  // Listen for prefers-reduced-motion, tab visibility, viewport intersection, and in-app page refresh
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const mql = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (mql) {
      reducedMotionRef.current = mql.matches;
    }
    const onMotionChange = (ev: MediaQueryListEvent) => {
      reducedMotionRef.current = ev.matches;
      if (ev.matches && activeTweenRef.current?.kind === 'intro_one_card') {
        activeTweenRef.current = null;
      }
    };
    mql?.addEventListener?.('change', onMotionChange);

    const onVisChange = () => {
      const vis = document.visibilityState === 'visible';
      isTabVisibleRef.current = vis;
      if (!vis && activeTweenRef.current?.kind === 'intro_one_card') {
        const el = containerRef.current;
        if (el) {
          programmaticScrollActiveRef.current = true;
          el.scrollLeft = activeTweenRef.current.originScrollLeft;
          programmaticScrollActiveRef.current = false;
        }
        activeTweenRef.current = null;
      } else if (vis && !hasPlayedIntroRef.current && isVisibleInViewportRef.current) {
        introReadyAtRef.current = performance.now() + 500;
      }
    };
    isTabVisibleRef.current = document.visibilityState === 'visible';
    document.addEventListener('visibilitychange', onVisChange);

    // Re-trigger the 1-card scroll-and-return indicator when the user clicks in-app Refresh Current Page
    const onInAppPageRefresh = () => {
      const el = containerRef.current;
      activeTweenRef.current = null;
      hasUserInteractedRef.current = false;
      hasPlayedIntroRef.current = false;
      if (el) {
        programmaticScrollActiveRef.current = true;
        el.scrollLeft = 0;
        programmaticScrollActiveRef.current = false;
        updateScrollIndicator();
      }
      if (isVisibleInViewportRef.current) {
        introReadyAtRef.current = performance.now() + 420;
      } else {
        introReadyAtRef.current = 0;
      }
    };
    window.addEventListener('kfx:refresh-current-page', onInAppPageRefresh);

    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined' && containerRef.current) {
      io = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            const visible = entry.isIntersecting && entry.intersectionRatio >= 0.1;
            isVisibleInViewportRef.current = visible;
            if (visible && !hasPlayedIntroRef.current && introReadyAtRef.current <= 0) {
              introReadyAtRef.current = performance.now() + 480;
            }
          }
        },
        { threshold: [0, 0.1, 0.25, 0.5] }
      );
      io.observe(containerRef.current);
    } else {
      isVisibleInViewportRef.current = true;
      introReadyAtRef.current = performance.now() + 480;
    }

    return () => {
      mql?.removeEventListener?.('change', onMotionChange);
      document.removeEventListener('visibilitychange', onVisChange);
      window.removeEventListener('kfx:refresh-current-page', onInAppPageRefresh);
      io?.disconnect();
    };
  }, [updateScrollIndicator]);

  const computeStepPx = useCallback(() => {
    if (oneCardStridePxRef.current > 40) {
      return oneCardStridePxRef.current;
    }
    const el = containerRef.current;
    return el ? Math.max(150, Math.round(el.clientWidth * 0.5)) : 240;
  }, []);

  // Imperative bounded step handler for Left / Right arrow buttons (steps cleanly by 1 card)
  useImperativeHandle(
    ref,
    () => ({
      scrollStep: (dir: -1 | 1) => {
        const el = containerRef.current;
        if (!el) return;
        const baseTarget =
          activeTweenRef.current?.kind === 'manual_target'
            ? activeTweenRef.current.targetScrollLeft
            : el.scrollLeft;
        animateToScrollTarget(baseTarget + computeStepPx() * dir, 420);
      },
    }),
    [animateToScrollTarget, computeStepPx]
  );

  // Unified rAF loop for the 1-card open/refresh scroll-and-return + manual step animations
  useEffect(() => {
    if (items.length <= 1) return;

    let rafId = 0;

    const tick = (now: number) => {
      const el = containerRef.current;
      if (el) {
        const maxScrollLeft = Math.max(0, el.scrollWidth - el.clientWidth);
        const tween = activeTweenRef.current;

        if (tween) {
          if (tween.kind === 'manual_target') {
            const elapsed = Math.max(0, now - tween.startTs);
            const progress = Math.min(1, elapsed / Math.max(120, tween.durationMs));
            const eased = easeInOutCubic(progress);
            const desired =
              tween.startScrollLeft + (tween.targetScrollLeft - tween.startScrollLeft) * eased;

            programmaticScrollActiveRef.current = true;
            el.scrollLeft = Math.max(0, Math.min(maxScrollLeft, desired));
            programmaticScrollActiveRef.current = false;
            updateScrollIndicator();

            if (progress >= 1) {
              activeTweenRef.current = null;
            }
          } else {
            // One-card automatic scroll-and-return on website open / refresh
            if (
              hasUserInteractedRef.current ||
              touchActiveRef.current ||
              focusActiveRef.current ||
              mouseDragRef.current.isDown ||
              reducedMotionRef.current ||
              !isTabVisibleRef.current ||
              maxScrollLeft <= 8
            ) {
              activeTweenRef.current = null;
            } else if (tween.phase === 'forward') {
              const elapsed = Math.max(0, now - tween.phaseStartTs);
              const progress = Math.min(1, elapsed / tween.forwardDurationMs);
              const eased = easeInOutCubic(progress);
              const desired = Math.min(
                maxScrollLeft,
                tween.originScrollLeft + tween.oneCardDistancePx * eased
              );

              programmaticScrollActiveRef.current = true;
              el.scrollLeft = desired;
              programmaticScrollActiveRef.current = false;
              updateScrollIndicator();

              if (progress >= 1) {
                tween.phase = 'hold';
                tween.phaseStartTs = now;
              }
            } else if (tween.phase === 'hold') {
              if (now - tween.phaseStartTs >= tween.holdDurationMs) {
                tween.phase = 'return';
                tween.phaseStartTs = now;
              }
            } else {
              const elapsed = Math.max(0, now - tween.phaseStartTs);
              const progress = Math.min(1, elapsed / tween.returnDurationMs);
              const eased = easeInOutCubic(progress);
              const desired = Math.max(
                0,
                tween.originScrollLeft + tween.oneCardDistancePx * (1 - eased)
              );

              programmaticScrollActiveRef.current = true;
              el.scrollLeft = desired;
              programmaticScrollActiveRef.current = false;
              updateScrollIndicator();

              if (progress >= 1) {
                programmaticScrollActiveRef.current = true;
                el.scrollLeft = tween.originScrollLeft;
                programmaticScrollActiveRef.current = false;
                updateScrollIndicator();
                activeTweenRef.current = null;
                hasPlayedIntroRef.current = true;
              }
            }
          }
        } else if (
          autoScroll &&
          !hasPlayedIntroRef.current &&
          !hasUserInteractedRef.current &&
          !reducedMotionRef.current &&
          isTabVisibleRef.current &&
          isVisibleInViewportRef.current &&
          !touchActiveRef.current &&
          !focusActiveRef.current &&
          !mouseDragRef.current.isDown &&
          introReadyAtRef.current > 0 &&
          now >= introReadyAtRef.current &&
          maxScrollLeft > 16
        ) {
          measureGeometry();
          const oneCardPx = computeStepPx();
          const remainingRightPx = Math.max(0, maxScrollLeft - el.scrollLeft);
          const scrollOneCardDistance = Math.min(remainingRightPx, oneCardPx);

          if (scrollOneCardDistance > 16) {
            activeTweenRef.current = {
              kind: 'intro_one_card',
              originScrollLeft: el.scrollLeft,
              oneCardDistancePx: scrollOneCardDistance,
              phase: 'forward',
              phaseStartTs: now,
              forwardDurationMs: 780,
              holdDurationMs: 620,
              returnDurationMs: 780,
            };
          } else {
            hasPlayedIntroRef.current = true;
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [autoScroll, computeStepPx, items.length, measureGeometry, updateScrollIndicator]);

  // Global mouseup cleanup when user releases mouse outside carousel during desktop drag
  useEffect(() => {
    const endMouseDrag = () => {
      if (!mouseDragRef.current.isDown) return;
      const didDrag = mouseDragRef.current.isDragging;
      mouseDragRef.current.isDown = false;
      mouseDragRef.current.isDragging = false;
      setIsMouseGrabbing(false);
      if (didDrag) {
        stopAutoAnimationOnManualInteraction();
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 80);
      }
    };
    window.addEventListener('mouseup', endMouseDrag);
    return () => window.removeEventListener('mouseup', endMouseDrag);
  }, [stopAutoAnimationOnManualInteraction]);

  if (items.length === 0) return null;

  const maxThumbTranslatePct =
    indicator.thumbWidthPct > 0 ? ((100 - indicator.thumbWidthPct) / indicator.thumbWidthPct) * 100 : 0;

  return (
    <div className="w-full min-w-0 max-w-full space-y-2.5">
      <div
        ref={containerRef}
        role="region"
        aria-label={ariaLabel}
        onScroll={() => {
          updateScrollIndicator();
          if (!programmaticScrollActiveRef.current) {
            stopAutoAnimationOnManualInteraction();
          }
        }}
        onTouchStart={(e) => {
          // Never preventDefault — vertical touch swipes pass straight through to page scrolling!
          touchActiveRef.current = true;
          const t = e.touches[0];
          if (t) {
            touchGestureRef.current = { startX: t.clientX, startY: t.clientY };
          }
        }}
        onTouchMove={(e) => {
          const start = touchGestureRef.current;
          const t = e.touches[0];
          if (start && t) {
            const dx = Math.abs(t.clientX - start.startX);
            const dy = Math.abs(t.clientY - start.startY);
            if (dx > 10 && dx > dy) {
              stopAutoAnimationOnManualInteraction();
            }
          }
        }}
        onTouchEnd={() => {
          touchActiveRef.current = false;
          touchGestureRef.current = null;
        }}
        onTouchCancel={() => {
          touchActiveRef.current = false;
          touchGestureRef.current = null;
        }}
        onWheel={(e) => {
          if (Math.abs(e.deltaX) > 0.5 || e.shiftKey) {
            stopAutoAnimationOnManualInteraction();
          }
        }}
        onKeyDown={(e) => {
          if (
            e.key === 'ArrowLeft' ||
            e.key === 'ArrowRight' ||
            e.key === 'Home' ||
            e.key === 'End'
          ) {
            stopAutoAnimationOnManualInteraction();
          }
        }}
        onFocusCapture={() => {
          focusActiveRef.current = true;
        }}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            focusActiveRef.current = false;
          }
        }}
        onPointerDown={(e) => {
          if (e.pointerType !== 'mouse' || e.button !== 0) return;
          if ((e.target as HTMLElement | null)?.closest('button')) return;
          mouseDragRef.current = {
            isDown: true,
            isDragging: false,
            startX: e.clientX,
            startY: e.clientY,
            lastX: e.clientX,
          };
          suppressNextClickRef.current = false;
        }}
        onPointerMove={(e) => {
          if (e.pointerType !== 'mouse' || !mouseDragRef.current.isDown) return;
          const dxTotal = e.clientX - mouseDragRef.current.startX;
          const dyTotal = e.clientY - mouseDragRef.current.startY;

          if (!mouseDragRef.current.isDragging) {
            if (Math.abs(dxTotal) > 6 && Math.abs(dxTotal) > Math.abs(dyTotal) * 1.2) {
              mouseDragRef.current.isDragging = true;
              suppressNextClickRef.current = true;
              stopAutoAnimationOnManualInteraction();
              setIsMouseGrabbing(true);
            } else {
              return;
            }
          }

          const el = containerRef.current;
          if (el) {
            const stepDelta = mouseDragRef.current.lastX - e.clientX;
            mouseDragRef.current.lastX = e.clientX;
            const maxScrollLeft = Math.max(0, el.scrollWidth - el.clientWidth);
            programmaticScrollActiveRef.current = true;
            el.scrollLeft = Math.max(0, Math.min(maxScrollLeft, el.scrollLeft + stepDelta));
            programmaticScrollActiveRef.current = false;
            updateScrollIndicator();
          }
        }}
        onClickCapture={(e) => {
          if (suppressNextClickRef.current) {
            e.preventDefault();
            e.stopPropagation();
            suppressNextClickRef.current = false;
          }
        }}
        className={`w-full min-w-0 max-w-full flex gap-3 sm:gap-4 kfx-carousel-scroll pb-1 ${
          isMouseGrabbing ? 'cursor-grabbing select-none' : ''
        }`}
      >
        {items.map((track, idx) => {
          const refProp =
            idx === 0
              ? firstSlotRef
              : idx === 1
              ? secondSlotRef
              : idx === 2
              ? thirdSlotRef
              : undefined;

          return (
            <div
              key={`${carouselId}_${track.id}`}
              ref={refProp}
              className={cardWidthClasses}
            >
              {renderCard(track, idx, 'w-full h-full')}
            </div>
          );
        })}
      </div>

      {/* Live Visual Scroll Indicator Strip for the 4 Scrollable Cards Above */}
      {indicator.canScroll && (
        <div
          aria-label={`${ariaLabel} scroll position`}
          className="flex items-center justify-between gap-3 px-1 pt-0.5"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {/* Smooth Sliding Scrollbar Track */}
            <div className="w-20 sm:w-28 h-1.5 rounded-full bg-zinc-200/90 dark:bg-[#242424] overflow-hidden shrink-0">
              <div
                style={{
                  width: `${indicator.thumbWidthPct}%`,
                  transform: `translateX(${indicator.progress * maxThumbTranslatePct}%)`,
                }}
                className="h-full rounded-full bg-[#1DB954] transition-transform duration-75 ease-out"
              />
            </div>

            {/* Interactive Card Position Dots */}
            {indicator.stopOffsets.length > 1 && (
              <div className="flex items-center gap-1.5">
                {indicator.stopOffsets.map((offsetPx, idx) => {
                  const active = idx === indicator.activeStopIdx;
                  return (
                    <button
                      key={`${carouselId}_stop_${idx}`}
                      type="button"
                      onClick={() => animateToScrollTarget(offsetPx, 420)}
                      aria-label={`Scroll to card position ${idx + 1} of ${indicator.stopOffsets.length}`}
                      aria-current={active ? 'true' : undefined}
                      className={`h-2 rounded-full transition-all cursor-pointer ${
                        active
                          ? 'w-5 bg-[#1DB954]'
                          : 'w-2 bg-zinc-300 dark:bg-[#282828] hover:bg-[#1DB954]/70'
                      }`}
                    />
                  );
                })}
              </div>
            )}
          </div>

          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono-num tabular-nums font-semibold text-zinc-500 dark:text-[#B3B3B3] shrink-0">
            <span>
              {indicator.firstVisibleNum === indicator.lastVisibleNum
                ? `${indicator.firstVisibleNum} of ${items.length}`
                : `${indicator.firstVisibleNum}–${indicator.lastVisibleNum} of ${items.length}`}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-[#15803D] dark:text-[#1DB954] font-bold">
              <span>Swipe</span>
              <ArrowRight className="w-3 h-3" />
            </span>
          </div>
        </div>
      )}
    </div>
  );
});
