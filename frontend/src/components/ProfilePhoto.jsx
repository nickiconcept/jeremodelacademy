import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { acquireScrollLock } from '../utils/scrollLock';
import { useOverlayHistory } from '../utils/overlayHistory';
import './ProfilePhoto.css';

export default function ProfilePhoto({ src, alt = 'Profile photo', className = '', style, ...props }) {
  const dialogRef = useRef(null);
  const releaseScrollLockRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);

  const buttonStyle = {
    ...(style?.width ? { width: style.width } : {}),
    ...(style?.height ? { height: style.height } : {}),
    ...(style?.borderRadius ? { borderRadius: style.borderRadius } : {}),
  };
  const imgStyle = className
    ? { width: '100%', height: '100%', ...style }
    : style;

  const releaseLock = () => {
    setIsOpen(false);
    if (releaseScrollLockRef.current) {
      releaseScrollLockRef.current();
      releaseScrollLockRef.current = null;
    }
  };

  useOverlayHistory(isOpen, () => {
    if (dialogRef.current?.open) {
      dialogRef.current.close();
    } else {
      releaseLock();
    }
  }, { closeOnEscape: false });

  useEffect(() => releaseLock, []);

  return <>
    <button
      type="button"
      className={`profile-photo-trigger${className ? ` ${className}` : ''}`}
      style={buttonStyle}
      aria-label={`Enlarge ${alt || 'profile photo'}`}
      onClick={event => {
        event.stopPropagation();
        if (!releaseScrollLockRef.current) {
          releaseScrollLockRef.current = acquireScrollLock();
        }
        setIsOpen(true);
        dialogRef.current.showModal();
      }}
    >
      <img {...props} src={src} alt={alt} style={imgStyle} />
    </button>
    {createPortal(
      <dialog
        ref={dialogRef}
        className="profile-photo-dialog"
        aria-label={alt || 'Profile photo'}
        onClose={releaseLock}
        onClick={event => {
          event.stopPropagation();
          if (event.target === event.currentTarget) dialogRef.current.close();
        }}
      >
        <button type="button" className="profile-photo-close" aria-label="Close photo" autoFocus onClick={() => dialogRef.current.close()}><X size={24} /></button>
        <img src={src} alt={alt} />
      </dialog>, document.body
    )}
  </>;
}
