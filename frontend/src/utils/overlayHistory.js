import { useEffect, useRef } from 'react';

let nextOverlayId = 1;
const overlayStack = [];
let historyDepth = 0;
let pendingInternalPops = 0;
let reconcileScheduled = false;
let listenerAttached = false;

function currentStateDepth() {
  if (typeof window === 'undefined') return 0;
  return Number(window.history.state?.__jmaOverlayDepth || 0);
}

function attachListener() {
  if (listenerAttached || typeof window === 'undefined') return;
  listenerAttached = true;

  window.addEventListener('popstate', () => {
    if (pendingInternalPops > 0) {
      pendingInternalPops -= 1;
      return;
    }

    const stateDepth = currentStateDepth();
    if (stateDepth < historyDepth) {
      const stepsPopped = historyDepth - stateDepth;
      historyDepth = stateDepth;
      for (let i = 0; i < stepsPopped; i += 1) {
        const entry = overlayStack.pop();
        entry?.close?.();
      }
    }
  });

  window.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (typeof document !== 'undefined' && (document.querySelector('dialog[open]') || document.querySelector('.swal2-container'))) {
      return;
    }
    const topEntry = overlayStack[overlayStack.length - 1];
    if (topEntry && topEntry.closeOnEscape) {
      event.preventDefault();
      topEntry.close?.();
    }
  });
}

function scheduleReconcile() {
  if (reconcileScheduled || typeof window === 'undefined') return;
  reconcileScheduled = true;

  queueMicrotask(() => {
    reconcileScheduled = false;
    const stateDepth = currentStateDepth();

    // Route navigation replaced/pushed on top of the overlay entry: do not step back.
    if (stateDepth === 0) {
      historyDepth = 0;
      return;
    }

    if (historyDepth > overlayStack.length) {
      const delta = historyDepth - overlayStack.length;
      const stepsToPop = Math.min(delta, stateDepth);
      historyDepth = overlayStack.length;
      if (stepsToPop > 0) {
        pendingInternalPops += stepsToPop;
        window.history.go(-stepsToPop);
      }
    }
  });
}

/**
 * Consume an active top-level overlay history entry when closing an overlay
 * because of a route navigation (e.g. selecting a tab in MobileMoreSheet),
 * allowing the router to replaceState instead of leaving a duplicate entry.
 */
export function consumeOverlayHistoryForNavigation() {
  if (typeof window === 'undefined') return false;
  const stateDepth = currentStateDepth();
  if (stateDepth > 0 && historyDepth > 0 && overlayStack.length > 0) {
    historyDepth = Math.max(0, historyDepth - 1);
    overlayStack.pop();
    return true;
  }
  return false;
}

/**
 * Registers an open modal/sheet with browser history so hardware/browser Back
 * closes the topmost overlay before navigating away from the current view.
 */
export function useOverlayHistory(isOpen, onClose, { closeOnEscape = true } = {}) {
  const onCloseRef = useRef(onClose);
  const closeOnEscapeRef = useRef(closeOnEscape);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    closeOnEscapeRef.current = closeOnEscape;
  }, [closeOnEscape]);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return undefined;
    attachListener();

    const id = nextOverlayId++;
    const entry = {
      id,
      get closeOnEscape() {
        return closeOnEscapeRef.current;
      },
      close: () => onCloseRef.current?.(),
    };

    overlayStack.push(entry);

    const stateDepth = currentStateDepth();
    const prevState =
      window.history.state && typeof window.history.state === 'object'
        ? window.history.state
        : {};

    if (historyDepth >= overlayStack.length && stateDepth >= overlayStack.length) {
      window.history.replaceState(
        { ...prevState, __jmaOverlayId: id, __jmaOverlayDepth: overlayStack.length },
        ''
      );
      historyDepth = overlayStack.length;
    } else {
      const nextDepth = stateDepth + 1;
      window.history.pushState(
        { ...prevState, __jmaOverlayId: id, __jmaOverlayDepth: nextDepth },
        ''
      );
      historyDepth = nextDepth;
    }

    return () => {
      const idx = overlayStack.findIndex((item) => item.id === id);
      if (idx !== -1) {
        overlayStack.splice(idx, 1);
        scheduleReconcile();
      }
    };
  }, [isOpen]);
}
