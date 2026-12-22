let lockCount = 0;
let savedScrollX = 0;
let savedScrollY = 0;
let previousStyles = null;

/**
 * Ref-counted scroll lock for body/documentElement so stacked modals never
 * unlock scrolling prematurely and closing restores the exact scroll offset.
 */
export function acquireScrollLock() {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  if (lockCount === 0) {
    const html = document.documentElement;
    const body = document.body;

    savedScrollX = window.scrollX || window.pageXOffset || html.scrollLeft || 0;
    savedScrollY = window.scrollY || window.pageYOffset || html.scrollTop || 0;

    previousStyles = {
      htmlOverflow: html.style.overflow,
      htmlOverscrollBehavior: html.style.overscrollBehavior,
      bodyOverflow: body.style.overflow,
      bodyOverscrollBehavior: body.style.overscrollBehavior,
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyLeft: body.style.left,
      bodyRight: body.style.right,
      bodyWidth: body.style.width,
    };

    html.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    body.style.overflow = 'hidden';
    body.style.overscrollBehavior = 'none';
    body.style.position = 'fixed';
    body.style.top = `-${savedScrollY}px`;
    body.style.left = `-${savedScrollX}px`;
    body.style.right = '0';
    body.style.width = '100%';
  }

  lockCount += 1;
  let released = false;

  return () => {
    if (released) return;
    released = true;

    lockCount = Math.max(0, lockCount - 1);
    if (lockCount !== 0 || !previousStyles) return;

    const html = document.documentElement;
    const body = document.body;
    const restoreX = savedScrollX;
    const restoreY = savedScrollY;
    const styles = previousStyles;
    previousStyles = null;

    html.style.overflow = styles.htmlOverflow;
    html.style.overscrollBehavior = styles.htmlOverscrollBehavior;
    body.style.overflow = styles.bodyOverflow;
    body.style.overscrollBehavior = styles.bodyOverscrollBehavior;
    body.style.position = styles.bodyPosition;
    body.style.top = styles.bodyTop;
    body.style.left = styles.bodyLeft;
    body.style.right = styles.bodyRight;
    body.style.width = styles.bodyWidth;

    try {
      window.scrollTo({ top: restoreY, left: restoreX, behavior: 'instant' });
    } catch {
      window.scrollTo(restoreX, restoreY);
    }
  };
}
