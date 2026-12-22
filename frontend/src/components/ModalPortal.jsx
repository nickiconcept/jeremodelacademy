import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { acquireScrollLock } from '../utils/scrollLock';
import { useOverlayHistory } from '../utils/overlayHistory';

export default function ModalPortal({ children, lockScroll = true, onClose, registerBack = true, closeOnEscape = true }) {
  useEffect(() => {
    if (!lockScroll) return undefined;
    return acquireScrollLock();
  }, [lockScroll]);

  useOverlayHistory(Boolean(registerBack && onClose), onClose, { closeOnEscape });

  if (typeof document === 'undefined') return null;
  return createPortal(children, document.body);
}
