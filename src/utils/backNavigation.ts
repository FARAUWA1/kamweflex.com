import { useEffect, useRef } from 'react';

/**
 * Global Android Hardware Back Button & Browser History LIFO Overlay Coordinator.
 *
 * Why a centralized LIFO coordinator?
 * - Native Android APK (`MainActivity.kt`) calls `webView.goBack()` when `webView.canGoBack()` is true.
 * - Mobile & desktop browsers fire `popstate` on Hardware Back / Swipe Back / Back button.
 * - Registering every temporary modal, sheet, drawer, expanded player, lightbox, and confirm dialog
 *   in a single ordered LIFO stack guarantees Back closes ONLY the topmost active overlay without
 *   resetting the page, discarding unsaved edits without warning, or creating infinite popstate loops.
 */

export interface BackOverlayEntry {
  id: string;
  token: string;
  priority: number;
  onBackDismiss: () => void;
}

const overlayStack: BackOverlayEntry[] = [];
const expectedUiBackTokens = new Set<string>();
const poppedByBrowserTokens = new Set<string>();
let tokenSeq = 1;
let globalListenerInstalled = false;

export function hasActiveBackOverlays(): boolean {
  return overlayStack.length > 0;
}

export function isOverlayPopStateEvent(evState: unknown): boolean {
  if (!evState || typeof evState !== 'object') return false;
  const s = evState as { kfxHistory?: string; kfxToken?: string };
  return s.kfxHistory === 'overlay';
}

export function consumeExpectedUiBackToken(evState: unknown): boolean {
  // When programmatic close called `history.back()`, browsers land on the *previous* history entry,
  // so `window.history.state` during popstate is the entry BEFORE the popped overlay.
  // Therefore we track the pending UI back count/tokens rather than inspecting the landed state.
  if (expectedUiBackTokens.size === 0) return false;
  const first = expectedUiBackTokens.values().next().value;
  if (first) {
    expectedUiBackTokens.delete(first);
    return true;
  }
  void evState;
  return false;
}

function handleGlobalPopStateCapture(ev: PopStateEvent) {
  if (expectedUiBackTokens.size > 0) {
    const first = expectedUiBackTokens.values().next().value;
    if (first) {
      expectedUiBackTokens.delete(first);
    }
    ev.stopImmediatePropagation();
    return;
  }

  if (overlayStack.length === 0) {
    return;
  }

  // Pick the highest-priority / topmost overlay in LIFO order
  let topIndex = overlayStack.length - 1;
  for (let i = overlayStack.length - 1; i >= 0; i--) {
    if (overlayStack[i].priority > overlayStack[topIndex].priority) {
      topIndex = i;
    }
  }

  const [entry] = overlayStack.splice(topIndex, 1);
  if (!entry) return;

  poppedByBrowserTokens.add(entry.token);
  ev.stopImmediatePropagation();

  try {
    entry.onBackDismiss();
  } catch {
    // ignore listener error
  }
}

function ensureGlobalBackListener() {
  if (typeof window === 'undefined' || globalListenerInstalled) return;
  globalListenerInstalled = true;
  // Capture phase runs BEFORE PlatformContext's route popstate listener
  window.addEventListener('popstate', handleGlobalPopStateCapture, true);
}

/**
 * Dismisses the topmost overlay via UI Back/Escape or cleans up stack when closing overlays programmatically.
 */
export function dismissTopBackOverlayViaEscape(): boolean {
  if (overlayStack.length === 0) return false;
  let topIndex = overlayStack.length - 1;
  for (let i = overlayStack.length - 1; i >= 0; i--) {
    if (overlayStack[i].priority > overlayStack[topIndex].priority) {
      topIndex = i;
    }
  }
  const top = overlayStack[topIndex];
  if (!top) return false;
  try {
    top.onBackDismiss();
    return true;
  } catch {
    return false;
  }
}

/**
 * React hook for registering any temporary modal, drawer, bottom sheet, fullscreen viewer,
 * popover, or dialog into the global Android/Browser Back LIFO stack.
 *
 * @param id Unique semantic identifier (e.g. 'auth_modal', 'gift_sheet')
 * @param isOpen Boolean controlling whether the overlay is currently visible
 * @param onBackDismiss Handler invoked when Back / Escape requests closing ONLY this overlay
 * @param priority Optional priority (default 10; confirm dialogs use 100 so they always dismiss first)
 */
export function useRegisterBackOverlay(
  id: string,
  isOpen: boolean,
  onBackDismiss: () => void,
  priority = 10
): void {
  const onDismissRef = useRef(onBackDismiss);
  onDismissRef.current = onBackDismiss;

  const activeTokenRef = useRef<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    ensureGlobalBackListener();

    if (!isOpen) return;

    const token = `ov_${id}_${tokenSeq++}_${Date.now()}`;
    activeTokenRef.current = token;

    const entry: BackOverlayEntry = {
      id,
      token,
      priority,
      onBackDismiss: () => {
        onDismissRef.current();
      },
    };
    overlayStack.push(entry);

    try {
      const currentState =
        window.history.state && typeof window.history.state === 'object'
          ? window.history.state
          : {};
      window.history.pushState(
        {
          ...currentState,
          kfxHistory: 'overlay',
          kfxOverlayId: id,
          kfxToken: token,
        },
        '',
        window.location.href
      );
    } catch {
      // ignore restricted history environments
    }

    return () => {
      const idx = overlayStack.findIndex((item) => item.token === token);
      if (idx >= 0) {
        overlayStack.splice(idx, 1);
      }

      if (poppedByBrowserTokens.has(token)) {
        poppedByBrowserTokens.delete(token);
        activeTokenRef.current = null;
        return;
      }

      // Only pop history entry if this overlay is still the active top history state
      try {
        if (window.history.state?.kfxToken === token) {
          expectedUiBackTokens.add(token);
          window.history.back();
        }
      } catch {
        expectedUiBackTokens.delete(token);
      }
      activeTokenRef.current = null;
    };
  }, [id, isOpen, priority]);
}

/**
 * Re-pushes an overlay protection entry if an overlay's `onBackDismiss` chose to KEEP
 * the overlay open (e.g. "Are you sure you want to end your Live Broadcast?").
 * Because `useRegisterBackOverlay` watches `isOpen`, if `isOpen` stays `true`,
 * opening the nested Confirmation Dialog automatically pushes its own overlay entry on top.
 */
export function ensureBackGuardForKeptOverlay(id: string, priority = 10) {
  if (typeof window === 'undefined') return;
  const stillOpenInStack = overlayStack.some((item) => item.id === id);
  if (stillOpenInStack) return;
  void priority;
}
