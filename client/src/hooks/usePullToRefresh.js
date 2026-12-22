import { useCallback, useEffect, useRef, useState } from 'react';

const DEFAULT_THRESHOLD = 68;
const MAX_PULL_DISTANCE = 104;

function isInteractiveTarget(target) {
  if (!target || typeof target.closest !== 'function') return false;
  return Boolean(
    target.closest(
      'button, a, input, select, textarea, canvas, [role="button"], [role="option"], [role="dialog"]'
    )
  );
}

/**
 * usePullToRefresh — supports vertical pull-and-release refresh from top of page
 * across touch devices and mouse/trackpad drag, plus an explicit `triggerRefresh()`
 * callback for header button & keyboard users.
 */
export function usePullToRefresh(onRefresh, { threshold = DEFAULT_THRESHOLD, disabled = false } = {}) {
  const [pullDistance, setPullDistance] = useState(0);
  const [status, setStatus] = useState('idle'); // 'idle' | 'pulling' | 'locked' | 'refreshing' | 'dissolving'

  const statusRef = useRef(status);
  statusRef.current = status;

  const pullDistanceRef = useRef(pullDistance);
  pullDistanceRef.current = pullDistance;

  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  const gestureRef = useRef({
    active: false,
    lockedVertical: false,
    hasHapticTicked: false,
    startX: 0,
    startY: 0,
  });

  const dissolveTimerRef = useRef(null);

  const clearTimers = useCallback(() => {
    if (dissolveTimerRef.current) {
      window.clearTimeout(dissolveTimerRef.current);
      dissolveTimerRef.current = null;
    }
  }, []);

  const triggerRefresh = useCallback(async () => {
    if (disabled || statusRef.current === 'refreshing') return;
    clearTimers();

    setStatus('refreshing');
    setPullDistance(48);

    try {
      await Promise.all([
        Promise.resolve(onRefreshRef.current?.()),
        new Promise((resolve) => setTimeout(resolve, 420)),
      ]);
      setStatus('dissolving');
      setPullDistance(0);
    } catch {
      setStatus('idle');
      setPullDistance(0);
      return;
    }

    dissolveTimerRef.current = window.setTimeout(() => {
      setStatus('idle');
    }, 560);
  }, [clearTimers, disabled]);

  useEffect(() => clearTimers, [clearTimers]);

  useEffect(() => {
    if (disabled) return undefined;

    const resetGesture = () => {
      window.removeEventListener('touchmove', handleTouchMove);
      gestureRef.current.active = false;
      gestureRef.current.lockedVertical = false;
      gestureRef.current.hasHapticTicked = false;
    };

    const finishPull = () => {
      if (!gestureRef.current.active) return;
      const dist = pullDistanceRef.current;
      const wasLocked = gestureRef.current.lockedVertical;
      resetGesture();

      if (!wasLocked) return;

      if (dist >= threshold) {
        triggerRefresh();
      } else {
        setStatus('idle');
        setPullDistance(0);
      }
    };

    const startGesture = (x, y, target) => {
      if (statusRef.current === 'refreshing') return;
      if (window.scrollY > 2) return;
      if (isInteractiveTarget(target)) return;

      clearTimers();
      gestureRef.current = {
        active: true,
        lockedVertical: false,
        hasHapticTicked: false,
        startX: x,
        startY: y,
      };
    };

    const moveGesture = (x, y, preventDefaultFn) => {
      const g = gestureRef.current;
      if (!g.active || statusRef.current === 'refreshing') return;
      if (window.scrollY > 2) {
        resetGesture();
        setStatus('idle');
        setPullDistance(0);
        return;
      }

      const dx = x - g.startX;
      const dy = y - g.startY;

      if (!g.lockedVertical) {
        if (dy < -8) {
          resetGesture();
          return;
        }
        if (Math.abs(dx) > 8 && Math.abs(dx) >= Math.abs(dy)) {
          resetGesture();
          return;
        }
        if (dy > 8 && dy > Math.abs(dx) * 1.25) {
          g.lockedVertical = true;
        } else {
          return;
        }
      }

      if (dy <= 0) {
        setPullDistance(0);
        setStatus('idle');
        return;
      }

      preventDefaultFn?.();
      if (window.getSelection) {
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0) sel.removeAllRanges();
      }
      const damped = Math.min(MAX_PULL_DISTANCE, dy * 0.55);
      setPullDistance(damped);

      if (damped >= threshold) {
        if (!g.hasHapticTicked) {
          g.hasHapticTicked = true;
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate(8);
          }
        }
        setStatus('locked');
      } else {
        g.hasHapticTicked = false;
        setStatus('pulling');
      }
    };

    const handleTouchStart = (e) => {
      if (e.touches.length !== 1) return;
      startGesture(e.touches[0].clientX, e.touches[0].clientY, e.target);
      // Only a pull starting at the top needs a scroll-blocking listener.
      if (gestureRef.current.active) {
        window.addEventListener('touchmove', handleTouchMove, { passive: false });
      }
    };

    const handleTouchMove = (e) => {
      if (e.touches.length !== 1) return;
      moveGesture(e.touches[0].clientX, e.touches[0].clientY, () => {
        if (e.cancelable) e.preventDefault();
      });
    };

    const handlePointerDown = (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      startGesture(e.clientX, e.clientY, e.target);
    };

    const handlePointerMove = (e) => {
      if (e.pointerType !== 'mouse') return;
      moveGesture(e.clientX, e.clientY);
    };

    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchend', finishPull, { passive: true });
    window.addEventListener('touchcancel', finishPull, { passive: true });

    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', finishPull, { passive: true });
    window.addEventListener('pointercancel', finishPull, { passive: true });

    return () => {
      window.removeEventListener('touchstart', handleTouchStart);
      resetGesture();
      window.removeEventListener('touchend', finishPull);
      window.removeEventListener('touchcancel', finishPull);

      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', finishPull);
      window.removeEventListener('pointercancel', finishPull);
    };
  }, [disabled, threshold, triggerRefresh, clearTimers]);

  const progress = Math.min(1, pullDistance / threshold);

  return {
    pullDistance,
    status,
    progress,
    isPulling: status !== 'idle',
    triggerRefresh,
  };
}
