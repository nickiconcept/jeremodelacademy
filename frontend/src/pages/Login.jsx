import React, { useState } from 'react';
import {
  GraduationCap, ArrowLeft, AlertCircle, BarChart3,
  CreditCard, ClipboardCheck, ShieldCheck, ArrowRight
} from 'lucide-react';
import api from '../utils/api';
import PasswordInput from '../components/PasswordInput';

export default function Login({ onLoginSuccess, onBack, settings }) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [recoveringPassword, setRecoveringPassword] = useState(false);
  const [recoveryRequested, setRecoveryRequested] = useState(false);
  const [failedLogoUrl, setFailedLogoUrl] = useState('');
  const logoUrl = settings?.school_logo_url;

  const schoolName = settings?.landing_school_name || 'Jere Model Academy';
  const tagline = settings?.landing_tagline || 'Academic Excellence is our Priority';
  const address = settings?.landing_address || 'Opposite Jabal-Annur Mosque, New Abuja Road, Jere Kagarko LGA, Kaduna State';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!identifier || !password) {
      setError('Please enter your username and password.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const user = await api.login(identifier, password);
      await onLoginSuccess(user);
    } catch (err) {
      setError(err.message || 'Login failed. Please check your username and password.');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordResetRequest = async (event) => {
    event.preventDefault();
    if (!identifier || !recoveryEmail) {
      setError('Enter your username or admission number and registered email address.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      await api.requestPasswordReset(identifier, recoveryEmail);
      setRecoveryRequested(true);
    } catch (err) {
      setError(err.message || 'Could not submit the password reset request. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const portalHighlights = [
    { icon: <BarChart3 size={17} aria-hidden="true" />, text: 'Academic Results & Report Cards' },
    { icon: <CreditCard size={17} aria-hidden="true" />, text: 'Fee Tracking & Payment Receipts' },
    { icon: <ClipboardCheck size={17} aria-hidden="true" />, text: 'Attendance & Class Records' },
    { icon: <ShieldCheck size={17} aria-hidden="true" />, text: 'Secure Role-Based Portal Access' },
  ];

  return (
    <div className="login-layout" style={{ background: '#F8FAFC' }}>
      {/* ── Left Branding Panel ── */}
      <div
        className="login-brand-panel"
        style={{
          background: 'linear-gradient(145deg, #071433 0%, #0B1F4A 52%, #12356F 100%)',
        }}
      >
        <div
          aria-hidden="true"
          style={{
            position: 'absolute', top: '-90px', right: '-70px',
            width: '340px', height: '340px', borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(14,165,233,0.22) 0%, transparent 70%)',
            animation: 'blobDrift 14s ease-in-out infinite',
          }}
        />
        <div
          aria-hidden="true"
          style={{
            position: 'absolute', bottom: '-70px', left: '-50px',
            width: '260px', height: '260px', borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(16,185,129,0.14) 0%, transparent 70%)',
            animation: 'blobDrift 18s ease-in-out infinite reverse',
          }}
        />

        <div
          className="login-brand-panel__logo-wrap"
          style={{
            position: 'relative',
            marginBottom: '22px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            animation: 'fadeSlideUp 0.5s ease both',
          }}
        >
          {logoUrl && failedLogoUrl !== logoUrl ? (
            <img
              src={logoUrl}
              alt={`${schoolName} logo`}
              onError={() => setFailedLogoUrl(logoUrl)}
              style={{
                width: '96px', height: '96px', boxSizing: 'border-box',
                borderRadius: '20px', objectFit: 'contain',
                backgroundColor: '#ffffff', padding: '8px',
                border: '1px solid rgba(56,189,248,0.4)',
                boxShadow: '0 14px 32px rgba(7, 20, 51, 0.36)',
              }}
            />
          ) : (
            <div
              className="login-brand-panel__logo-fallback"
              style={{
                width: '84px', height: '84px', borderRadius: '20px',
                background: 'rgba(14,165,233,0.16)',
                border: '1px solid rgba(56,189,248,0.4)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: '0 14px 32px rgba(7, 20, 51, 0.36)',
                color: '#fff',
              }}
            >
              <GraduationCap size={40} aria-hidden="true" />
            </div>
          )}
        </div>

        <h1
          className="login-brand-panel__title"
          style={{
            fontSize: '1.75rem', fontWeight: '800', color: '#fff',
            textAlign: 'center', margin: '0 0 8px 0', letterSpacing: '-0.025em',
            animation: 'fadeSlideUp 0.5s 0.08s ease both',
          }}
        >
          {schoolName}
        </h1>
        <p
          className="login-brand-panel__subtitle"
          style={{
            fontSize: '0.78rem', fontWeight: '700',
            color: '#BAE6FD', letterSpacing: '0.08em',
            textTransform: 'uppercase', textAlign: 'center',
            margin: '0 0 36px 0', maxWidth: '340px',
            animation: 'fadeSlideUp 0.5s 0.14s ease both',
          }}
        >
          {tagline}
        </p>

        <div className="login-features-list" style={{ width: '100%', maxWidth: '340px' }}>
          {portalHighlights.map((item, i) => (
            <div
              key={item.text}
              style={{
                display: 'flex', alignItems: 'center', gap: '12px',
                padding: '12px 16px',
                background: 'rgba(255,255,255,0.07)',
                border: '1px solid rgba(255,255,255,0.13)',
                borderRadius: '14px',
                width: '100%',
                marginBottom: '10px',
                color: 'rgba(248,250,252,0.92)',
                fontSize: '0.84rem', fontWeight: '600',
                animation: `fadeSlideUp 0.5s ${0.18 + i * 0.07}s ease both`,
              }}
            >
              <span style={{ color: '#38BDF8', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                {item.icon}
              </span>
              <span>{item.text}</span>
            </div>
          ))}
        </div>
      </div>

      {/* ── Right Form Panel ── */}
      <div className="login-form-panel" style={{ background: '#F8FAFC' }}>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="login-back-btn"
            aria-label="Back to Home"
            title="Back to Home"
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </button>
        )}

        <div
          className="login-form-panel__inner"
          style={{
            width: '100%',
            maxWidth: '430px',
            background: '#FFFFFF',
            border: '1px solid #E2E8F0',
            borderRadius: '22px',
            padding: 'clamp(22px, 4vw, 34px)',
            boxShadow: '0 18px 46px rgba(11, 31, 74, 0.08)',
            animation: 'fadeSlideUp 0.5s ease both',
          }}
        >
          <div className="login-form-panel__heading" style={{ marginBottom: '28px' }}>
            <span
              style={{
                display: 'inline-block',
                marginBottom: '10px',
                padding: '4px 10px',
                borderRadius: '999px',
                background: '#E0F2FE',
                color: '#1D4ED8',
                fontSize: '0.68rem',
                fontWeight: '800',
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
              }}
            >
              {recoveringPassword ? 'Account Recovery' : 'School Portal Sign In'}
            </span>
            <h2 style={{ fontSize: '1.65rem', fontWeight: '800', margin: '0 0 6px 0', color: '#0B1F4A' }}>
              {recoveringPassword ? 'Reset your password' : 'Welcome back'}
            </h2>
            <p style={{ color: '#475569', fontSize: '0.88rem', margin: 0 }}>
              {recoveringPassword
                ? 'We’ll email a secure reset link if your account details match.'
                : `Sign in to access your ${schoolName} portal`}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              style={{
                display: 'flex', alignItems: 'flex-start', gap: '10px',
                backgroundColor: '#FEF2F2',
                color: '#DC2626',
                padding: '12px 14px',
                borderRadius: '12px',
                fontSize: '0.84rem',
                fontWeight: '600',
                marginBottom: '20px',
                border: '1px solid rgba(239,68,68,0.22)',
              }}
            >
              <AlertCircle size={16} style={{ marginTop: '2px', flexShrink: 0 }} aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {recoveringPassword ? (
            recoveryRequested ? (
              <div
                role="status"
                style={{
                  background: '#ECFDF5',
                  color: '#065F46',
                  border: '1px solid rgba(16,185,129,0.28)',
                  padding: '14px 16px',
                  borderRadius: '12px',
                  fontSize: '0.88rem',
                  lineHeight: 1.55,
                }}
              >
                If the username/admission number and email match an account, a secure password reset link has been sent. Please check your inbox.
              </div>
            ) : (
              <form onSubmit={handlePasswordResetRequest} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                <div className="form-group" style={{ margin: 0 }}>
                  <label htmlFor="recovery-identifier" style={{ color: '#334155', fontWeight: '600' }}>
                    Username / Admission Number
                  </label>
                  <input
                    type="text"
                    id="recovery-identifier"
                    className="form-control"
                    autoComplete="username"
                    placeholder="Enter your username or admission number"
                    value={identifier}
                    onChange={(event) => setIdentifier(event.target.value)}
                    disabled={loading}
                    required
                  />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label htmlFor="recovery-email" style={{ color: '#334155', fontWeight: '600' }}>
                    Registered email address
                  </label>
                  <input
                    type="email"
                    id="recovery-email"
                    className="form-control"
                    autoComplete="email"
                    placeholder="Enter the email registered to the account"
                    value={recoveryEmail}
                    onChange={(event) => setRecoveryEmail(event.target.value)}
                    disabled={loading}
                    required
                  />
                </div>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{
                    width: '100%',
                    minHeight: '46px',
                    fontSize: '0.95rem',
                    borderRadius: '12px',
                    background: 'linear-gradient(135deg, #2563EB 0%, #0EA5E9 100%)',
                  }}
                  disabled={loading}
                >
                  {loading ? 'Sending request…' : 'Email reset link'}
                </button>
              </form>
            )
          ) : (
            <>
              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                <div className="form-group" style={{ margin: 0 }}>
                  <label htmlFor="identifier" style={{ color: '#334155', fontWeight: '600' }}>
                    Username / Admission Number
                  </label>
                  <input
                    type="text"
                    id="identifier"
                    className="form-control"
                    autoComplete="username"
                    placeholder="Enter your username or admission number"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    disabled={loading}
                    required
                  />
                  <small style={{ color: '#64748B', fontSize: '0.75rem', marginTop: '5px', display: 'block' }}>
                    Enter the username or admission number provided by the school.
                  </small>
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label htmlFor="password" style={{ color: '#334155', fontWeight: '600' }}>
                    Password
                  </label>
                  <PasswordInput
                    id="password"
                    autoComplete="current-password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={loading}
                    required
                  />
                </div>

                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{
                    width: '100%',
                    minHeight: '46px',
                    fontSize: '0.96rem',
                    borderRadius: '12px',
                    marginTop: '4px',
                    background: 'linear-gradient(135deg, #2563EB 0%, #0EA5E9 100%)',
                  }}
                  disabled={loading}
                >
                  {loading ? (
                    <>
                      <span className="spinner" />
                      Signing in...
                    </>
                  ) : (
                    <>
                      Sign In <ArrowRight size={16} aria-hidden="true" />
                    </>
                  )}
                </button>
              </form>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ width: '100%', marginTop: '12px', color: '#2563EB', fontWeight: '600' }}
                onClick={() => {
                  setRecoveringPassword(true);
                  setRecoveryRequested(false);
                  setRecoveryEmail('');
                  setError('');
                }}
              >
                Forgot password?
              </button>
            </>
          )}

          {recoveringPassword && (
            <button
              type="button"
              className="btn btn-ghost"
              style={{ width: '100%', marginTop: '12px', color: '#475569', fontWeight: '600' }}
              onClick={() => {
                setRecoveringPassword(false);
                setRecoveryRequested(false);
                setError('');
              }}
            >
              Back to sign in
            </button>
          )}

          <p
            style={{
              marginTop: '24px', textAlign: 'center',
              fontSize: '0.75rem', color: '#64748B',
              paddingTop: '18px', borderTop: '1px solid #E2E8F0',
              lineHeight: 1.5,
            }}
          >
            {address}
          </p>
        </div>
      </div>
    </div>
  );
}
