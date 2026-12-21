import React, { useEffect, useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';

const DISMISS_KEY = 'jma_pwa_install_dismissed';

let sharedDeferredPrompt = null;
const promptListeners = new Set();
const dismissListeners = new Set();

function notifyPromptListeners() {
  promptListeners.forEach((listener) => listener(sharedDeferredPrompt));
}

function notifyDismissListeners() {
  dismissListeners.forEach((listener) => listener(true));
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    sharedDeferredPrompt = event;
    notifyPromptListeners();
  });

  window.addEventListener('appinstalled', () => {
    sharedDeferredPrompt = null;
    notifyPromptListeners();
  });
}

function isRunningStandalone() {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator?.standalone === true
  );
}

function isIosSafariBrowser() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!isIos) return false;
  return !/crios|fxios|edgios|opios/i.test(ua);
}

function readDismissed() {
  try {
    return localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

export default function PwaInstallBanner({
  schoolName = 'JMA',
  variant = 'banner',
  onDismiss,
}) {
  const [deferredPrompt, setDeferredPrompt] = useState(() => sharedDeferredPrompt);
  const [standalone, setStandalone] = useState(() => isRunningStandalone());
  const [dismissed, setDismissed] = useState(() => readDismissed());
  const [installing, setInstalling] = useState(false);

  const iosSafari = isIosSafariBrowser();

  useEffect(() => {
    const syncPrompt = (nextPrompt) => setDeferredPrompt(nextPrompt);
    const syncDismiss = () => setDismissed(true);
    promptListeners.add(syncPrompt);
    dismissListeners.add(syncDismiss);
    setDeferredPrompt(sharedDeferredPrompt);

    const mediaQuery = window.matchMedia?.('(display-mode: standalone)');
    const handleDisplayMode = () => setStandalone(isRunningStandalone());
    mediaQuery?.addEventListener?.('change', handleDisplayMode);

    const handleInstalled = () => setStandalone(true);
    window.addEventListener('appinstalled', handleInstalled);

    return () => {
      promptListeners.delete(syncPrompt);
      dismissListeners.delete(syncDismiss);
      mediaQuery?.removeEventListener?.('change', handleDisplayMode);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  if (standalone || dismissed) return null;
  if (!deferredPrompt && !iosSafari) return null;

  const handleDismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Ignore storage errors in restricted browsing modes.
    }
    setDismissed(true);
    notifyDismissListeners();
    onDismiss?.();
  };

  const handleInstall = async () => {
    if (!deferredPrompt || installing) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice?.outcome === 'accepted') {
        sharedDeferredPrompt = null;
        notifyPromptListeners();
        setStandalone(true);
      }
    } catch {
      // Prompt can fail if browser already consumed it; clear safely.
    } finally {
      setInstalling(false);
    }
  };

  const isCompact = variant === 'compact';

  return (
    <aside
      role="region"
      aria-label="Install school portal app"
      style={{
        display: 'flex',
        alignItems: isCompact ? 'flex-start' : 'center',
        justifyContent: 'space-between',
        gap: isCompact ? '10px' : '12px',
        flexWrap: 'wrap',
        padding: isCompact ? '11px 12px' : '10px 14px',
        borderRadius: isCompact ? '12px' : '14px',
        background: isCompact
          ? 'linear-gradient(135deg, #0B1F4A 0%, #12356F 100%)'
          : 'linear-gradient(135deg, #0B1F4A 0%, #1E3A8A 100%)',
        color: '#FFFFFF',
        border: '1px solid rgba(56, 189, 248, 0.35)',
        boxShadow: isCompact
          ? '0 6px 18px rgba(11, 31, 74, 0.16)'
          : '0 10px 26px rgba(11, 31, 74, 0.22)',
        width: '100%',
        boxSizing: 'border-box',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: '1 1 180px' }}>
        <span
          aria-hidden="true"
          style={{
            width: isCompact ? '34px' : '38px',
            height: isCompact ? '34px' : '38px',
            flex: '0 0 auto',
            borderRadius: '10px',
            background: 'rgba(14, 165, 233, 0.2)',
            border: '1px solid rgba(56, 189, 248, 0.45)',
            color: '#38BDF8',
            display: 'grid',
            placeItems: 'center',
          }}
        >
          <Smartphone size={isCompact ? 17 : 19} />
        </span>
        <div style={{ minWidth: 0 }}>
          <strong style={{ display: 'block', fontSize: isCompact ? '0.78rem' : '0.84rem', fontWeight: 700, lineHeight: 1.25 }}>
            {deferredPrompt ? `Install ${schoolName} App` : `Add ${schoolName} to Home Screen`}
          </strong>
          <span style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap', fontSize: isCompact ? '0.7rem' : '0.74rem', color: 'rgba(226, 232, 240, 0.9)', lineHeight: 1.35, marginTop: '2px' }}>
            {deferredPrompt ? (
              'Quick access to results, fees & portal offline.'
            ) : (
              <>
                Tap <Share size={12} aria-hidden="true" style={{ display: 'inline', verticalAlign: 'middle' }} /> <strong>Share</strong> → <strong>Add to Home Screen</strong>
              </>
            )}
          </span>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
        {deferredPrompt && (
          <button
            type="button"
            onClick={handleInstall}
            disabled={installing}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              minHeight: '36px',
              padding: '0 12px',
              border: 'none',
              borderRadius: '9px',
              background: '#0EA5E9',
              color: '#FFFFFF',
              fontFamily: 'inherit',
              fontSize: '0.76rem',
              fontWeight: 700,
              cursor: installing ? 'wait' : 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            <Download size={14} aria-hidden="true" />
            {installing ? 'Installing…' : 'Install App'}
          </button>
        )}
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss install prompt"
          title="Dismiss"
          style={{
            width: '34px',
            height: '34px',
            borderRadius: '9px',
            border: '1px solid rgba(255, 255, 255, 0.2)',
            background: 'rgba(255, 255, 255, 0.08)',
            color: '#E2E8F0',
            display: 'grid',
            placeItems: 'center',
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          <X size={15} aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
