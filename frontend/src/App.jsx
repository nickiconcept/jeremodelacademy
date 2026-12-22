import React, { useState, useEffect, useRef } from 'react';
import Login from './pages/Login';
import LandingPage from './pages/LandingPage';
import DashboardLayout from './components/DashboardLayout';
import AdminDashboard from './pages/AdminDashboard';
import TeacherDashboard from './pages/TeacherDashboard';
import StudentDashboard from './pages/StudentDashboard';
import RequiredPasswordChange from './components/RequiredPasswordChange';
import RequiredStaffSignature from './components/RequiredStaffSignature';
import PwaUpdatePrompt from './components/PwaUpdatePrompt';
import api from './utils/api';
import { GlobalUIProvider } from './contexts/GlobalUIContext';
import { consumeOverlayHistoryForNavigation } from './utils/overlayHistory';

const OFFLINE_SESSION_KEY = 'jma_offline_session';
const OFFLINE_SETTINGS_KEY = 'jma_offline_settings';
const PUBLIC_SETTINGS_CACHE_KEY = 'jma_public_settings_cache';
const OFFLINE_SESSION_MAX_AGE = 12 * 60 * 60 * 1000;
const PUBLIC_HASH_ROUTES = new Set(['home', 'login', 'coming-soon']);

const DEFAULT_PUBLIC_SETTINGS = {
  landing_school_name: 'Jere Model Academy',
  landing_tagline: 'Academic Excellence is our Priority',
  landing_hero_title: 'Inspiring Academic Excellence & Character Leadership',
  landing_hero_desc: 'Jere Model Academy is committed to nurturing confident learners through rigorous academics, strong moral character, and modern digital learning.',
  landing_address: 'Opposite Jabal-Annur Mosque, New Abuja Road, Jere Kagarko LGA, Kaduna State',
  contact_phone: '+234 (0) 800 000 0000',
  contact_email: 'info@jeremodelacademy.com.ng',
  about_us_content: 'We are a premier educational institution dedicated to nurturing young minds and building future leaders. Our commitment to academic rigour, moral development, and holistic education sets us apart.',
  school_logo_url: null,
  about_us_image_url: null,
  ticker_text: '',
  ticker_speed: 'normal',
  public_stats: {
    students_count: null,
    teachers_count: null,
    subjects_count: null,
  },
};

function readStoredJson(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null');
  } catch {
    return null;
  }
}

function parseLocationHash() {
  const raw = window.location.hash.replace(/^#\/?/, '');
  if (!raw) return { route: '', sub: null };
  const [route = '', sub = null] = raw.split('/');
  return { route, sub: sub || null };
}

function getSavedDashboardTab() {
  const saved = localStorage.getItem('jma_active_tab');
  return (saved && saved !== 'undefined' && saved !== 'null') ? saved : 'dashboard';
}

function getSavedDashboardSubTab() {
  const saved = localStorage.getItem('jma_active_subtab');
  return (saved && saved !== 'undefined' && saved !== 'null') ? saved : null;
}

function rememberTeacherSession(user) {
  if (user?.role !== 'teacher') return;
  if (user.must_change_password || user.must_add_signature !== false) {
    localStorage.removeItem(OFFLINE_SESSION_KEY);
    localStorage.removeItem(OFFLINE_SETTINGS_KEY);
    return;
  }
  const offlineUser = {
    id: user.id,
    role: user.role,
    full_name: user.full_name,
    username: user.username,
    passport_photo: user.passport_photo,
    status: user.status,
    signature_verified: true,
  };
  localStorage.setItem(OFFLINE_SESSION_KEY, JSON.stringify({ user: offlineUser, verifiedAt: Date.now() }));
}

function AppContent() {
  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState(() => {
    const { route } = parseLocationHash();
    if (route && !PUBLIC_HASH_ROUTES.has(route)) return route;
    return getSavedDashboardTab();
  });
  const [subTab, setSubTab] = useState(() => {
    const { route, sub } = parseLocationHash();
    if (route && !PUBLIC_HASH_ROUTES.has(route)) return sub;
    return getSavedDashboardSubTab();
  });
  const [settings, setSettings] = useState(() => {
    const cachedPublic = readStoredJson(PUBLIC_SETTINGS_CACHE_KEY)?.data;
    return cachedPublic ? { ...DEFAULT_PUBLIC_SETTINGS, ...cachedPublic } : DEFAULT_PUBLIC_SETTINGS;
  });
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('jma_token')));
  const [showLogin, setShowLogin] = useState(() => parseLocationHash().route === 'login');
  const [settingsError, setSettingsError] = useState(false);
  const [sessionRestoreError, setSessionRestoreError] = useState('');
  const [retryCountdown, setRetryCountdown] = useState(0);

  const userRef = useRef(user);
  const hasAuthenticatedSettingsRef = useRef(false);
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  // Sync settings and token session on mount
  useEffect(() => {
    fetchPublicSettings();
    verifySession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Dynamically sync browser favicon, Apple touch icon, and document title
  useEffect(() => {
    const schoolName = settings?.landing_school_name || 'Jere Model Academy';
    document.title = `${schoolName} Portal`;

    const logoUrl = settings?.school_logo_url || '';
    const iconHref = logoUrl || '/favicon-32x32.png';
    const shortcutHref = logoUrl || '/favicon.ico';
    const appleHref = logoUrl || '/apple-touch-icon.png';

    const iconLinks = document.querySelectorAll('link[rel="icon"]');
    iconLinks.forEach((link) => {
      if (link.dataset.staticType === 'svg' || link.getAttribute('type') === 'image/svg+xml') {
        link.dataset.staticType = 'svg';
        if (logoUrl) {
          link.removeAttribute('type');
          link.setAttribute('href', logoUrl);
        } else {
          link.setAttribute('type', 'image/svg+xml');
          link.setAttribute('href', '/jma-app-icon.svg');
        }
        return;
      }
      if (logoUrl) {
        link.removeAttribute('sizes');
        link.removeAttribute('type');
      } else {
        link.setAttribute('type', 'image/png');
        link.setAttribute('sizes', '32x32');
      }
      link.setAttribute('href', iconHref);
    });

    const shortcutLink = document.querySelector('link[rel="shortcut icon"]');
    if (shortcutLink) shortcutLink.setAttribute('href', shortcutHref);

    const appleLink = document.querySelector('link[rel="apple-touch-icon"]');
    if (appleLink) appleLink.setAttribute('href', appleHref);
  }, [settings?.school_logo_url, settings?.landing_school_name]);

  // Prevent dark theme class from bleeding onto public or onboarding screens
  useEffect(() => {
    if (!user || user.must_change_password || user.must_add_signature) {
      document.body.classList.remove('dark');
    }
  }, [user]);

  // Hash Routing for Browser Back/Forward Buttons (isolated between public and portal routes)
  useEffect(() => {
    const handleHashSync = () => {
      const { route, sub } = parseLocationHash();
      if (!userRef.current) {
        setShowLogin(route === 'login');
        return;
      }

      if (route && !PUBLIC_HASH_ROUTES.has(route)) {
        setActiveTab(route);
        setSubTab(sub);
        localStorage.setItem('jma_active_tab', route);
        if (sub) {
          localStorage.setItem('jma_active_subtab', sub);
        } else {
          localStorage.removeItem('jma_active_subtab');
        }
      } else {
        const savedTab = getSavedDashboardTab();
        const savedSub = getSavedDashboardSubTab();
        setActiveTab(savedTab);
        setSubTab(savedSub);
        if (!userRef.current.must_change_password && !userRef.current.must_add_signature) {
          const nextHash = savedSub ? `#/${savedTab}/${savedSub}` : `#/${savedTab}`;
          window.history.replaceState(null, '', nextHash);
        }
      }
    };

    window.addEventListener('popstate', handleHashSync);
    window.addEventListener('hashchange', handleHashSync);
    handleHashSync();
    return () => {
      window.removeEventListener('popstate', handleHashSync);
      window.removeEventListener('hashchange', handleHashSync);
    };
  }, []);

  // Ensure authenticated portal dashboard always has an isolated portal hash
  useEffect(() => {
    if (!user || user.must_change_password || user.must_add_signature) return;
    const { route } = parseLocationHash();
    if (!route || PUBLIC_HASH_ROUTES.has(route)) {
      const nextHash = subTab ? `#/${activeTab}/${subTab}` : `#/${activeTab}`;
      window.history.replaceState(null, '', nextHash);
    }
  }, [user, activeTab, subTab]);

  const handleSelectTab = (tabId, subTabId = null) => {
    const targetSub = subTabId || null;
    const isSameRoute = tabId === activeTab && targetSub === (subTab || null);
    const targetHash = targetSub ? `#/${tabId}/${targetSub}` : `#/${tabId}`;
    const currentPortalDepth = Number(window.history.state?.__jmaPortalDepth || 0);
    const consumedOverlay = consumeOverlayHistoryForNavigation();

    setActiveTab(tabId);
    setSubTab(targetSub);
    localStorage.setItem('jma_active_tab', tabId);
    if (targetSub) {
      localStorage.setItem('jma_active_subtab', targetSub);
    } else {
      localStorage.removeItem('jma_active_subtab');
    }

    if (isSameRoute) {
      if (consumedOverlay) {
        window.history.replaceState({ __jmaPortalDepth: currentPortalDepth }, '', targetHash);
      }
      return;
    }

    const nextState = { __jmaPortalDepth: currentPortalDepth + 1 };
    if (consumedOverlay) {
      window.history.replaceState(nextState, '', targetHash);
    } else {
      window.history.pushState(nextState, '', targetHash);
    }
  };

  const handleMobileBack = () => {
    if (Number(window.history.state?.__jmaPortalDepth || 0) > 0) {
      window.history.back();
    } else {
      handleSelectTab('dashboard');
    }
  };

  const handleEnterPortal = () => {
    setShowLogin(true);
    if (parseLocationHash().route !== 'login') {
      window.history.pushState({ fromLanding: true }, '', '#/login');
    }
  };

  const handleExitLogin = () => {
    setShowLogin(false);
    if (window.history.state?.fromLanding) {
      window.history.back();
      return;
    }
    if (parseLocationHash().route === 'login') {
      window.history.replaceState(null, '', '#/home');
    }
  };

  const fetchSettings = async () => {
    try {
      const data = await api.getSettings();
      hasAuthenticatedSettingsRef.current = true;
      setSettings(data || DEFAULT_PUBLIC_SETTINGS);
      setSettingsError(false);
      if (userRef.current?.role === 'teacher' || readStoredJson(OFFLINE_SESSION_KEY)?.user?.role === 'teacher') {
        localStorage.setItem(OFFLINE_SETTINGS_KEY, JSON.stringify({ data: data || DEFAULT_PUBLIC_SETTINGS, savedAt: Date.now() }));
      }
    } catch (err) {
      console.error('Failed to load system settings:', err);
      const cached = readStoredJson(OFFLINE_SETTINGS_KEY);
      if (cached?.data && Date.now() - cached.savedAt <= OFFLINE_SESSION_MAX_AGE) {
        hasAuthenticatedSettingsRef.current = true;
        setSettings(cached.data);
        setSettingsError(false);
      } else {
        setSettingsError(true);
      }
    }
  };

  const fetchPublicSettings = async () => {
    if (hasAuthenticatedSettingsRef.current) return;
    try {
      const data = await api.getPublicSettings();
      if (hasAuthenticatedSettingsRef.current) return;
      const merged = data ? { ...DEFAULT_PUBLIC_SETTINGS, ...data } : DEFAULT_PUBLIC_SETTINGS;
      setSettings((prev) => (hasAuthenticatedSettingsRef.current ? prev : merged));
      setSettingsError(false);
      if (data) {
        localStorage.setItem(PUBLIC_SETTINGS_CACHE_KEY, JSON.stringify({ data, savedAt: Date.now() }));
      }
    } catch (err) {
      console.error('Failed to load public school settings:', err);
      if (hasAuthenticatedSettingsRef.current) return;
      const cached = readStoredJson(PUBLIC_SETTINGS_CACHE_KEY);
      const fallback = cached?.data ? { ...DEFAULT_PUBLIC_SETTINGS, ...cached.data } : DEFAULT_PUBLIC_SETTINGS;
      setSettings((prev) => (hasAuthenticatedSettingsRef.current ? prev : fallback));
      setSettingsError(false);
    }
  };

  const verifySession = async () => {
    const token = localStorage.getItem('jma_token');
    if (!token) {
      hasAuthenticatedSettingsRef.current = false;
      setLoading(false);
      return;
    }

    try {
      const parts = token.split('.');
      if (parts.length !== 3) {
        throw new Error('Invalid token format');
      }

      const base64Url = parts[1];
      let base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const pad = base64.length % 4;
      if (pad) {
        base64 += '='.repeat(4 - pad);
      }
      JSON.parse(window.atob(base64));
    } catch (err) {
      console.error('Invalid saved session token:', err);
      api.logout();
      hasAuthenticatedSettingsRef.current = false;
      setShowLogin(true);
      setLoading(false);
      return;
    }

    try {
      // Do not render a role dashboard from unverified cached/token claims.
      const freshUser = await api.getMe();
      userRef.current = freshUser;
      setUser(freshUser);
      rememberTeacherSession(freshUser);
      if (!freshUser.must_change_password && !freshUser.must_add_signature) {
        await fetchSettings();
      }
    } catch (err) {
      console.error('Failed to restore saved session:', err);
      const isLaravelUnauthorized = err.status === 401
        && (err.contentType || '').toLowerCase().includes('application/json');

      if (isLaravelUnauthorized) {
        api.logout();
        hasAuthenticatedSettingsRef.current = false;
        localStorage.removeItem(OFFLINE_SESSION_KEY);
        localStorage.removeItem(OFFLINE_SETTINGS_KEY);
        setShowLogin(true);
      } else {
        const offlineSession = readStoredJson(OFFLINE_SESSION_KEY);
        const offlineSettings = readStoredJson(OFFLINE_SETTINGS_KEY);
        const sessionIsFresh = offlineSession?.user?.role === 'teacher'
          && offlineSession.user.signature_verified === true
          && Date.now() - offlineSession.verifiedAt <= OFFLINE_SESSION_MAX_AGE;
        if (sessionIsFresh && offlineSettings?.data && Date.now() - offlineSettings.savedAt <= OFFLINE_SESSION_MAX_AGE) {
          hasAuthenticatedSettingsRef.current = true;
          const offlineUser = { ...offlineSession.user, offlineMode: true };
          userRef.current = offlineUser;
          setUser(offlineUser);
          setSettings(offlineSettings.data);
          setSettingsError(false);
          setSessionRestoreError('');
          return;
        }

        // Keep the token: a cPanel HTML response or network outage is not proof
        // that the user's Laravel session has expired.
        let endpoint = 'API endpoint unavailable';
        try {
          if (err.url) {
            const responseUrl = new URL(err.url);
            endpoint = `${responseUrl.host}${responseUrl.pathname}`;
          }
        } catch {
          // Keep the recovery state usable even if the response URL is malformed.
        }
        const status = err.status ? `HTTP ${err.status}` : 'No HTTP response';
        const contentType = err.contentType || 'unknown content type';
        setSessionRestoreError(`${status} · ${contentType} · ${endpoint}`);
        if (err.status === 429) {
          // Honor the server's Retry-After with a little jitter so clients don't retry in lockstep.
          setRetryCountdown(Math.min(Math.max(err.retryAfter || 15, 5), 90) + Math.floor(Math.random() * 4));
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLoginSuccess = async (loggedInUser) => {
    userRef.current = loggedInUser;
    rememberTeacherSession(loggedInUser);
    if (!loggedInUser.must_change_password && !loggedInUser.must_add_signature) {
      await fetchSettings();
    }
    setUser(loggedInUser);
    setShowLogin(false);
    setActiveTab('dashboard'); // Default landing page
    setSubTab(null);
    localStorage.removeItem('jma_active_tab');
    localStorage.removeItem('jma_active_subtab');
    window.history.replaceState(null, '', '#/dashboard');
  };

  const handleLogout = () => {
    api.logout();
    hasAuthenticatedSettingsRef.current = false;
    userRef.current = null;
    document.body.classList.remove('dark');
    localStorage.removeItem(OFFLINE_SESSION_KEY);
    localStorage.removeItem(OFFLINE_SETTINGS_KEY);
    setUser(null);
    setShowLogin(false);
    setActiveTab('dashboard');
    setSubTab(null);
    localStorage.removeItem('jma_active_tab');
    localStorage.removeItem('jma_active_subtab');
    localStorage.removeItem('jma_user');
    window.history.pushState(null, '', '#/home');
    fetchPublicSettings();
  };

  const retrySessionRestore = () => {
    setRetryCountdown(0);
    setSessionRestoreError('');
    setSettingsError(false);
    setLoading(true);
    fetchPublicSettings();
    verifySession();
  };

  useEffect(() => {
    if (retryCountdown <= 0) return undefined;
    const timer = setTimeout(() => {
      if (retryCountdown === 1) retrySessionRestore();
      else setRetryCountdown(retryCountdown - 1);
    }, 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retryCountdown]);

  const handlePasswordChangeComplete = async () => {
    const freshUser = await api.getMe();
    userRef.current = freshUser;
    rememberTeacherSession(freshUser);
    if (!freshUser.must_change_password && !freshUser.must_add_signature) {
      await fetchSettings();
    }
    setUser(freshUser);
  };

  if (settingsError) {
    return (
      <div style={{
        minHeight: '100vh', display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        background: 'var(--bg-primary, #f9fafb)', color: 'var(--text-primary, #111827)'
      }}>
        <h2 style={{ marginBottom: '10px' }}>Connection Error</h2>
        <p style={{ color: 'var(--text-muted, #6b7280)', marginBottom: '20px' }}>
          Failed to synchronize portal data. Please check if the backend server is running.
        </p>
        <button
          onClick={() => window.location.reload()}
          style={{ padding: '10px 20px', background: '#0ea5e9', color: 'white', border: 'none', borderRadius: '5px', cursor: 'pointer', fontWeight: 'bold' }}
        >
          Retry Connection
        </button>
      </div>
    );
  }

  if (sessionRestoreError) {
    return (
      <div style={{
        minHeight: '100vh', display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', padding: '24px',
        background: 'var(--bg-primary, #f9fafb)', color: 'var(--text-primary, #111827)', textAlign: 'center'
      }}>
        <h2 style={{ marginBottom: '10px' }}>{retryCountdown > 0 ? 'Server is busy' : 'Could not restore your session'}</h2>
        <p style={{ color: 'var(--text-muted, #6b7280)', marginBottom: '20px', maxWidth: '520px' }}>
          {retryCountdown > 0
            ? `Too many requests right now. Your sign-in is safe on this device. Retrying automatically in ${retryCountdown}s.`
            : 'Your saved sign-in has been kept on this device. The server did not return a valid session response. Check your connection and try again.'}
        </p>
        <p role="status" style={{ color: 'var(--text-muted, #6b7280)', margin: '0 0 20px', maxWidth: '520px', fontSize: '0.82rem', overflowWrap: 'anywhere' }}>
          Diagnostic: {sessionRestoreError}
        </p>
        <button
          onClick={retrySessionRestore}
          disabled={retryCountdown > 0}
          style={{ padding: '10px 20px', background: '#0ea5e9', color: 'white', border: 'none', borderRadius: '5px', cursor: retryCountdown > 0 ? 'not-allowed' : 'pointer', opacity: retryCountdown > 0 ? 0.6 : 1, fontWeight: 'bold' }}
        >
          {retryCountdown > 0 ? `Retry in ${retryCountdown}s` : 'Retry'}
        </button>
      </div>
    );
  }

  if (loading || !settings) {
    return (
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--bg-primary)',
        color: 'var(--text-primary)',
        gap: '20px',
      }}>
        {/* Pulsing logo badge */}
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{
            position: 'absolute',
            width: '90px',
            height: '90px',
            borderRadius: '22px',
            border: '2px solid rgba(14,165,233,0.4)',
            animation: 'pulseRing 1.8s ease infinite',
          }} />
          {settings?.school_logo_url ? (
            <img src={settings?.school_logo_url} alt="Logo" style={{
              width: '68px', height: '68px', borderRadius: '18px', objectFit: 'contain',
              backgroundColor: '#ffffff', padding: '5px',
              boxShadow: '0 10px 32px var(--primary-glow)',
            }} />
          ) : (
            <div style={{
              width: '68px',
              height: '68px',
              borderRadius: '18px',
              background: 'linear-gradient(135deg, var(--primary) 0%, var(--secondary) 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 10px 32px var(--primary-glow)',
              color: '#fff',
              fontSize: '1.35rem',
              fontWeight: '900',
              fontFamily: 'var(--font-heading)',
              letterSpacing: '-0.02em',
            }}>
              JMA
            </div>
          )}
        </div>

        <div style={{ textAlign: 'center' }}>
          <h3 style={{ fontSize: '1.15rem', fontWeight: '700', margin: '0 0 6px 0', color: 'var(--text-primary)' }}>
            {settings?.landing_school_name || 'Jere Model Academy'} Portal
          </h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem', margin: 0 }}>
            Synchronizing portal data...
          </p>
        </div>

        {/* Shimmer progress bar */}
        <div style={{
          width: '220px',
          height: '4px',
          borderRadius: '99px',
          overflow: 'hidden',
          background: 'var(--bg-secondary)',
        }}>
          <div className="skeleton" style={{ width: '100%', height: '100%', borderRadius: '99px' }} />
        </div>
      </div>
    );
  }

  // If not logged in, show Landing Page or Login Screen
  if (!user) {
    if (!showLogin) {
      return <LandingPage settings={settings} onEnterPortal={handleEnterPortal} />;
    }
    return <Login onLoginSuccess={handleLoginSuccess} onBack={handleExitLogin} settings={settings} />;
  }

  if (user.must_change_password) {
    return (
      <RequiredPasswordChange
        user={user}
        onComplete={handlePasswordChangeComplete}
        onLogout={handleLogout}
      />
    );
  }

  if (user.must_add_signature) {
    return <RequiredStaffSignature onComplete={handlePasswordChangeComplete} onLogout={handleLogout} />;
  }

  // Logged-in view selection based on role
  return (
    <DashboardLayout
      user={user}
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      subTab={subTab}
      onSelectTab={handleSelectTab}
      onBack={handleMobileBack}
      onLogout={handleLogout}
      settings={settings}
    >
      {user.role === 'admin' && (
        <AdminDashboard
          settings={settings}
          fetchSettings={fetchSettings}
          activeTab={activeTab}
          subTab={subTab}
          onSelectTab={handleSelectTab}
        />
      )}
      {user.role === 'teacher' && (
        <TeacherDashboard
          user={user}
          settings={settings}
          activeTab={activeTab}
          subTab={subTab}
          onSelectTab={handleSelectTab}
        />
      )}
      {user.role === 'student' && (
        <StudentDashboard
          user={user}
          settings={settings}
          activeTab={activeTab}
          subTab={subTab}
          onSelectTab={handleSelectTab}
        />
      )}
    </DashboardLayout>
  );
}

export default function App() {
  return (
    <GlobalUIProvider>
      <AppContent />
      <PwaUpdatePrompt />
    </GlobalUIProvider>
  );
}
