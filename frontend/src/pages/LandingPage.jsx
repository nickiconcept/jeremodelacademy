import React, { useEffect, useRef, useState } from 'react';
import {
  Calendar, ChevronRight, ChevronLeft, MapPin, Phone, Mail,
  MessageCircle, X, GraduationCap, Award, BookOpen, ShieldCheck,
  ArrowRight, Menu, ChevronDown, Sparkles, LogIn
} from 'lucide-react';
import api from '../utils/api';
import ModalPortal from '../components/ModalPortal';
import PwaInstallBanner from '../components/PwaInstallBanner';
import ComingSoonPage from './ComingSoonPage';
import styles from './LandingPage.module.css';

const COMING_SOON_PAGES = {
  'admissions-info': 'Admissions Info',
  'student-life': 'Student Life',
  'academic-calendar': 'Academic Calendar',
  gallery: 'Gallery',
  'privacy-policy': 'Privacy Policy',
  'terms-of-service': 'Terms of Service',
};

function useCountUp(target, duration = 1200, started = false) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!started) return undefined;
    if (!target || target <= 0) {
      setCount(0);
      return undefined;
    }
    let current = 0;
    const step = Math.max(1, Math.ceil(target / (duration / 16)));
    const timer = window.setInterval(() => {
      current += step;
      if (current >= target) {
        setCount(target);
        window.clearInterval(timer);
      } else {
        setCount(current);
      }
    }, 16);
    return () => window.clearInterval(timer);
  }, [started, target, duration]);
  return count;
}

function HeroAcademicIllustration() {
  return (
    <svg
      viewBox="0 0 460 300"
      role="img"
      aria-label="Academic excellence geometric emblem"
      className={styles.heroFallbackSvg}
    >
      <defs>
        <linearGradient id="heroCardGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#12356F" />
          <stop offset="100%" stopColor="#0B1F4A" />
        </linearGradient>
        <linearGradient id="heroAccentGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#0EA5E9" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
      </defs>
      <rect width="460" height="300" rx="18" fill="url(#heroCardGrad)" />
      <circle cx="370" cy="64" r="90" fill="#0EA5E9" fillOpacity="0.12" />
      <circle cx="90" cy="245" r="76" fill="#10B981" fillOpacity="0.1" />
      <g stroke="#38BDF8" strokeOpacity="0.22" fill="none">
        <rect x="24" y="24" width="412" height="252" rx="14" />
        <line x1="24" y1="86" x2="436" y2="86" />
      </g>
      {/* Top status dots */}
      <circle cx="48" cy="55" r="6" fill="#38BDF8" />
      <circle cx="68" cy="55" r="6" fill="#10B981" />
      <circle cx="88" cy="55" r="6" fill="#F59E0B" />
      <rect x="118" y="47" width="150" height="16" rx="8" fill="#FFFFFF" fillOpacity="0.14" />
      {/* Academic Crest Centerpiece */}
      <circle cx="230" cy="166" r="56" fill="#0EA5E9" fillOpacity="0.16" stroke="#38BDF8" strokeOpacity="0.55" strokeWidth="2" />
      <path d="M230 128L178 154L230 180L272 159V185H282V154L230 128Z" fill="#FFFFFF" />
      <path d="M198 168V188C198 199 212 208 230 208C248 208 262 199 262 188V168L230 184L198 168Z" fill="#BAE6FD" />
      {/* Floating Metric Chips */}
      <rect x="44" y="124" width="102" height="38" rx="10" fill="#FFFFFF" fillOpacity="0.1" stroke="#FFFFFF" strokeOpacity="0.16" />
      <rect x="56" y="136" width="52" height="7" rx="3.5" fill="url(#heroAccentGrad)" />
      <rect x="56" y="148" width="74" height="5" rx="2.5" fill="#CBD5E1" fillOpacity="0.6" />
      <rect x="314" y="190" width="104" height="42" rx="10" fill="#FFFFFF" fillOpacity="0.1" stroke="#FFFFFF" strokeOpacity="0.16" />
      <rect x="326" y="203" width="60" height="7" rx="3.5" fill="#10B981" />
      <rect x="326" y="216" width="78" height="5" rx="2.5" fill="#CBD5E1" fillOpacity="0.6" />
    </svg>
  );
}

function AboutCampusIllustration() {
  return (
    <svg viewBox="0 0 520 340" role="img" aria-label="Modern school campus illustration" style={{ width: '100%', height: 'auto', display: 'block' }}>
      <defs>
        <linearGradient id="aboutBgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#EFF6FF" />
          <stop offset="100%" stopColor="#DBEAFE" />
        </linearGradient>
      </defs>
      <rect width="520" height="340" fill="url(#aboutBgGrad)" />
      <circle cx="420" cy="70" r="56" fill="#0EA5E9" fillOpacity="0.14" />
      <circle cx="95" cy="270" r="68" fill="#2563EB" fillOpacity="0.1" />
      {/* Academic building silhouette */}
      <rect x="85" y="136" width="350" height="148" rx="16" fill="#FFFFFF" stroke="#BFDBFE" strokeWidth="2" />
      <rect x="195" y="88" width="130" height="196" rx="12" fill="#0B1F4A" />
      <polygon points="260,54 182,92 338,92" fill="#2563EB" />
      <circle cx="260" cy="134" r="22" fill="#0EA5E9" fillOpacity="0.22" stroke="#38BDF8" strokeWidth="2" />
      <path d="M260 122L242 131L260 140L275 133V142H279V131L260 122Z" fill="#FFFFFF" />
      {/* Windows */}
      <rect x="114" y="164" width="54" height="34" rx="6" fill="#E0F2FE" />
      <rect x="114" y="212" width="54" height="34" rx="6" fill="#E0F2FE" />
      <rect x="352" y="164" width="54" height="34" rx="6" fill="#E0F2FE" />
      <rect x="352" y="212" width="54" height="34" rx="6" fill="#E0F2FE" />
      <rect x="234" y="216" width="52" height="68" rx="8" fill="#0EA5E9" />
      <rect x="52" y="284" width="416" height="10" rx="5" fill="#93C5FD" />
    </svg>
  );
}

export default function LandingPage({ settings, onEnterPortal }) {
  const [slides, setSlides] = useState([]);
  const [events, setEvents] = useState([]);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState('home');
  const [openFooterSection, setOpenFooterSection] = useState(null);
  const [comingSoonPage, setComingSoonPage] = useState(null);
  const [statsVisible, setStatsVisible] = useState(false);
  const [showAssistant, setShowAssistant] = useState(false);
  const [showMobileNav, setShowMobileNav] = useState(false);
  const [chatMessages, setChatMessages] = useState([
    { text: 'Welcome! Ask about admissions, checking results, school fees, or contact us directly below.', isBot: true },
  ]);
  const [chatInput, setChatInput] = useState('');

  const statsRef = useRef(null);
  const chatEndRef = useRef(null);
  const modalCloseBtnRef = useRef(null);
  const lastFocusedBeforeModalRef = useRef(null);

  const schoolName = settings?.landing_school_name || 'Jere Model Academy';
  const tagline = settings?.landing_tagline || 'Academic Excellence is our Priority';
  const address = settings?.landing_address || 'Opposite Jabal-Annur Mosque, New Abuja Road, Jere Kagarko LGA, Kaduna State';
  const phone = settings?.contact_phone || '+234 (0) 800 000 0000';
  const email = settings?.contact_email || 'info@jeremodelacademy.com.ng';
  const aboutContent = settings?.about_us_content || 'We are a premier educational institution dedicated to nurturing young minds and building future leaders. Our commitment to academic rigour, moral development, and holistic education sets us apart.';

  const liveStudents = settings?.public_stats?.students_count;
  const liveTeachers = settings?.public_stats?.teachers_count;
  const liveSubjects = settings?.public_stats?.subjects_count;

  const hasLiveStudents = typeof liveStudents === 'number' && !Number.isNaN(liveStudents);
  const hasLiveTeachers = typeof liveTeachers === 'number' && !Number.isNaN(liveTeachers);
  const hasLiveSubjects = typeof liveSubjects === 'number' && !Number.isNaN(liveSubjects);

  const targetStudents = hasLiveStudents ? liveStudents : 1200;
  const targetTeachers = hasLiveTeachers ? liveTeachers : 45;
  const targetSubjects = hasLiveSubjects ? liveSubjects : 30;

  const studentsCount = useCountUp(targetStudents, 1400, statsVisible);
  const teachersCount = useCountUp(targetTeachers, 1200, statsVisible);
  const subjectsCount = useCountUp(targetSubjects, 1200, statsVisible);
  const portalPercent = useCountUp(100, 1000, statsVisible);

  // ─── Data, Scroll & Stats Observer ────────────────────────────────────────
  useEffect(() => {
    let active = true;
    const loadData = async () => {
      try {
        const [sRes, eRes] = await Promise.all([api.getSlides(), api.getEvents()]);
        if (!active) return;
        setSlides(Array.isArray(sRes?.data) ? sRes.data : []);
        setEvents(Array.isArray(eRes?.data) ? eRes.data : []);
      } catch (err) {
        console.error('Failed to load landing data', err);
      }
    };
    loadData();

    const handleScroll = () => {
      setScrolled(window.scrollY > 36);
      const sections = ['home', 'events', 'about'];
      for (const id of sections) {
        const el = document.getElementById(id);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top >= -240 && rect.top <= 320) {
            setActiveSection(id);
            break;
          }
        }
      }
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setStatsVisible(true);
      },
      { threshold: 0.05 }
    );
    if (statsRef.current) observer.observe(statsRef.current);

    // Fallback check in case IntersectionObserver doesn't fire immediately
    const safetyTimer = window.setTimeout(() => setStatsVisible(true), 600);

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      active = false;
      window.clearTimeout(safetyTimer);
      window.removeEventListener('scroll', handleScroll);
      observer.disconnect();
    };
  }, []);

  // Coming Soon hash sync
  useEffect(() => {
    const syncComingSoonPage = () => {
      const route = window.location.hash.replace(/^#\/?/, '').split('/');
      setComingSoonPage(route[0] === 'coming-soon' ? COMING_SOON_PAGES[route[1]] || null : null);
    };

    window.addEventListener('popstate', syncComingSoonPage);
    window.addEventListener('hashchange', syncComingSoonPage);
    syncComingSoonPage();
    return () => {
      window.removeEventListener('popstate', syncComingSoonPage);
      window.removeEventListener('hashchange', syncComingSoonPage);
    };
  }, []);

  // Auto-advance slides
  useEffect(() => {
    if (slides.length <= 1) return undefined;
    const interval = window.setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % slides.length);
    }, 5500);
    return () => window.clearInterval(interval);
  }, [slides]);

  // Modal Escape key, focus management & scroll lock
  useEffect(() => {
    if (!selectedEvent) return undefined;
    lastFocusedBeforeModalRef.current = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      modalCloseBtnRef.current?.focus();
    }, 0);

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setSelectedEvent(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      if (lastFocusedBeforeModalRef.current && typeof lastFocusedBeforeModalRef.current.focus === 'function') {
        lastFocusedBeforeModalRef.current.focus();
      }
    };
  }, [selectedEvent]);

  // Assistant Escape key & chat scroll
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  useEffect(() => {
    if (!showAssistant) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setShowAssistant(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showAssistant]);

  const scrollTo = (id) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  const openComingSoonPage = (title) => {
    const slug = Object.keys(COMING_SOON_PAGES).find((pageSlug) => COMING_SOON_PAGES[pageSlug] === title);
    if (!slug) return;

    const previousHash = window.location.hash || '#/home';
    window.history.pushState({ comingSoonPage: title, previousHash }, '', `#/coming-soon/${slug}`);
    setComingSoonPage(title);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const returnFromComingSoonPage = () => {
    if (window.history.state?.comingSoonPage) {
      window.history.back();
      return;
    }
    window.history.replaceState(null, '', '#/home');
    setComingSoonPage(null);
  };

  const nextSlide = () => setCurrentSlide((prev) => (prev + 1) % slides.length);
  const prevSlide = () => setCurrentSlide((prev) => (prev - 1 + slides.length) % slides.length);

  const dynamicFeatures = [
    {
      icon: <GraduationCap size={26} aria-hidden="true" />,
      title: settings?.feature1_title || 'Academic Excellence',
      desc: settings?.feature1_desc || 'Rigorous, world-class curriculum designed to prepare every student for higher education and lifelong success.',
    },
    {
      icon: <Award size={26} aria-hidden="true" />,
      title: settings?.feature2_title || 'Leadership & Character',
      desc: settings?.feature2_desc || 'We nurture confident, disciplined leaders grounded in strong moral, ethical, and community values.',
    },
    {
      icon: <BookOpen size={26} aria-hidden="true" />,
      title: settings?.feature3_title || 'Modern Curriculum',
      desc: settings?.feature3_desc || 'Continuously updated syllabi blending global best practices with the Nigerian national educational standard.',
    },
    {
      icon: <ShieldCheck size={26} aria-hidden="true" />,
      title: settings?.feature4_title || 'Safe Learning Campus',
      desc: settings?.feature4_desc || 'A secure, caring environment with dedicated teachers and transparent digital parent communication.',
    },
  ];

  const getAssistantReply = (question) => {
    const q = question.toLowerCase();
    if (q.includes('result') || q.includes('pin') || q.includes('grade')) {
      return `To check student results, click "Portal Login" and sign in with the student admission number and PIN/password. Need help? Call ${phone}.`;
    }
    if (q.includes('fee') || q.includes('pay') || q.includes('tuition')) {
      return `Fee invoices and digital payment receipts are available inside the Student Portal after sign-in. For bursary inquiries, email ${email} or call ${phone}.`;
    }
    if (q.includes('admi') || q.includes('enroll') || q.includes('apply')) {
      return `Admissions inquiries are handled at our campus (${address}). Call ${phone} or email ${email} to schedule an entrance assessment.`;
    }
    if (q.includes('locat') || q.includes('address') || q.includes('where') || q.includes('hour')) {
      return `${schoolName} is located at ${address}. Office hours: Monday–Friday, 8:00 AM – 4:00 PM.`;
    }
    if (q.includes('login') || q.includes('portal') || q.includes('password')) {
      return `Click "Portal Login" at the top of the page and sign in using your admission number or staff ID. You can also reset a forgotten password on the login screen.`;
    }
    return `Thank you for reaching out to ${schoolName}! You can call us on ${phone}, email ${email}, or tap "Portal" above to sign in.`;
  };

  const askQuickFaq = (label, promptText) => {
    const reply = getAssistantReply(promptText);
    setChatMessages((prev) => [
      ...prev,
      { text: label, isBot: false },
      { text: reply, isBot: true },
    ]);
  };

  const handleChatSubmit = (e) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    setChatInput('');
    const reply = getAssistantReply(trimmed);
    setChatMessages((prev) => [
      ...prev,
      { text: trimmed, isBot: false },
      { text: reply, isBot: true },
    ]);
  };

  const formatEventDate = (dateStr) => {
    try {
      const d = new Date(dateStr);
      if (Number.isNaN(d.getTime())) return { day: '--', month: '---', full: 'Upcoming' };
      return {
        day: d.toLocaleDateString('en-US', { day: '2-digit' }),
        month: d.toLocaleDateString('en-US', { month: 'short' }).toUpperCase(),
        full: d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }),
      };
    } catch {
      return { day: '--', month: '---', full: '' };
    }
  };

  const heroTitle = settings?.landing_hero_title
    || settings?.landing_hero_desc
    || `Inspiring Academic Excellence & Character Leadership at ${schoolName}`;

  const heroSupport = (settings?.landing_hero_title && settings?.landing_hero_desc)
    ? settings.landing_hero_desc
    : `${tagline}. A purposeful learning community for confident minds, strong character, and digital-ready achievement.`;

  const cleanPhoneHref = `tel:${phone.replace(/[^\d+]/g, '')}`;

  if (comingSoonPage) {
    return (
      <ComingSoonPage
        title={comingSoonPage}
        schoolName={schoolName}
        schoolLogo={settings?.school_logo_url}
        tagline={tagline}
        onBack={returnFromComingSoonPage}
        onEnterPortal={onEnterPortal}
      />
    );
  }

  return (
    <div className={styles.lpRoot}>
      {/* ── STICKY HEADER + ANNOUNCEMENT TICKER ── */}
      <header className={styles.siteHeader}>
        <nav className={`${styles.navbar} ${scrolled ? styles.navbarScrolled : ''}`} aria-label="Primary">
          <div className={styles.navInner}>
            <button type="button" className={styles.brandBtn} onClick={() => scrollTo('home')}>
              {settings?.school_logo_url ? (
                <img src={settings.school_logo_url} alt={`${schoolName} logo`} className={styles.brandLogo} />
              ) : (
                <span className={styles.brandMonogram} aria-hidden="true">
                  <GraduationCap size={21} />
                </span>
              )}
              <span className={styles.brandText}>
                <span className={styles.brandName}>{schoolName}</span>
                <span className={styles.brandSub}>{tagline}</span>
              </span>
            </button>

            <div className={styles.navLinks}>
              {[
                { id: 'home', label: 'Home' },
                { id: 'events', label: 'Events' },
                { id: 'about', label: 'About Us' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`${styles.navLink} ${activeSection === item.id ? styles.navLinkActive : ''}`}
                  onClick={() => scrollTo(item.id)}
                >
                  {item.label}
                </button>
              ))}
              <button type="button" className={styles.navLoginBtn} onClick={onEnterPortal}>
                Portal Login <ArrowRight size={15} aria-hidden="true" />
              </button>
            </div>

            <div className={styles.mobileActions}>
              <button type="button" className={styles.mobilePortalBtn} onClick={onEnterPortal}>
                Portal
              </button>
              <button
                type="button"
                className={styles.mobileMenuToggle}
                aria-label={showMobileNav ? 'Close site navigation' : 'Open site navigation'}
                aria-expanded={showMobileNav}
                onClick={() => setShowMobileNav((open) => !open)}
              >
                {showMobileNav ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
              </button>
            </div>
          </div>

          {showMobileNav && (
            <div className={styles.mobileMenu}>
              {[
                { id: 'home', label: 'Home' },
                { id: 'events', label: 'Events & Updates' },
                { id: 'about', label: 'About Us' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={styles.mobileMenuLink}
                  onClick={() => {
                    scrollTo(item.id);
                    setShowMobileNav(false);
                  }}
                >
                  <span>{item.label}</span>
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              ))}
              <button
                type="button"
                className={styles.mobileMenuPortal}
                onClick={() => {
                  setShowMobileNav(false);
                  onEnterPortal();
                }}
              >
                Enter School Portal <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
          )}
        </nav>

        {settings?.ticker_text && (
          <div
            className={`${styles.ticker} ${
              settings.ticker_speed === 'slow'
                ? styles.tickerSlow
                : settings.ticker_speed === 'fast'
                  ? styles.tickerFast
                  : ''
            }`}
          >
            <div className={styles.tickerScroll}>
              <span>{settings.ticker_text}</span>
              <span>{settings.ticker_text}</span>
            </div>
          </div>
        )}
      </header>

      {/* ── HERO ── */}
      <section id="home" className={styles.hero}>
        {slides.length > 0 && (
          <div className={styles.heroSlider} aria-hidden="true">
            {slides.map((slide, idx) => (
              <div
                key={slide.id}
                className={`${styles.heroSlide} ${idx === currentSlide ? styles.heroSlideActive : ''}`}
                style={{ backgroundImage: `url(${slide.image_url})` }}
              />
            ))}
          </div>
        )}
        <div className={styles.heroOverlay} aria-hidden="true" />
        <div className={styles.heroMesh} aria-hidden="true" />

        <div className={styles.heroInner}>
          <div className={slides.length === 0 ? styles.heroGrid : styles.heroGridFull}>
            <div className={styles.heroCopy}>
              <p className={styles.heroEyebrow}>
                <span className={styles.heroEyebrowDot} aria-hidden="true" />
                {schoolName} · Kaduna State
              </p>

              <h1 className={styles.heroTitle}>{heroTitle}</h1>

              <p className={styles.heroSupport}>{heroSupport}</p>

              {slides[currentSlide]?.caption && (
                <div className={styles.slideCaptionBadge}>
                  <Sparkles size={14} aria-hidden="true" />
                  <span>{slides[currentSlide].caption}</span>
                </div>
              )}

              <div className={styles.heroActions}>
                <button type="button" className={styles.heroPrimaryBtn} onClick={onEnterPortal}>
                  Enter School Portal <ArrowRight size={17} aria-hidden="true" />
                </button>
                <button type="button" className={styles.heroSecondaryBtn} onClick={() => scrollTo('events')}>
                  Upcoming Events
                </button>
              </div>
            </div>

            {slides.length === 0 && (
              <div className={styles.heroVisualCard}>
                <HeroAcademicIllustration />
                <div className={styles.heroVisualMeta}>
                  <span>Digital Results, Attendance &amp; Fees</span>
                  <span className={styles.heroVisualPill}>Portal Online</span>
                </div>
              </div>
            )}
          </div>

          {slides.length > 1 && (
            <div className={styles.heroSliderControls}>
              <div className={styles.heroDots} role="tablist" aria-label="Hero slide selection">
                {slides.map((slide, idx) => (
                  <button
                    key={slide.id || idx}
                    type="button"
                    className={`${styles.heroDot} ${idx === currentSlide ? styles.heroDotActive : ''}`}
                    onClick={() => setCurrentSlide(idx)}
                    aria-label={`View slide ${idx + 1}`}
                    aria-current={idx === currentSlide ? 'true' : undefined}
                  />
                ))}
              </div>
              <div className={styles.heroArrowGroup}>
                <button type="button" className={styles.heroArrow} onClick={prevSlide} aria-label="Previous slide">
                  <ChevronLeft size={20} aria-hidden="true" />
                </button>
                <button type="button" className={styles.heroArrow} onClick={nextSlide} aria-label="Next slide">
                  <ChevronRight size={20} aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ── LIVE SCHOOL IMPACT STATS ── */}
      <section className={styles.statsWrap} ref={statsRef} aria-label="School impact statistics">
        <div className={styles.statsCard}>
          <div className={styles.statsGrid}>
            <div className={styles.statItem}>
              <div className={`${styles.statIcon} ${styles.statIconBlue}`} aria-hidden="true">
                <GraduationCap size={22} />
              </div>
              <div className={styles.statCopy}>
                <span className={styles.statNum}>
                  {studentsCount.toLocaleString()}{hasLiveStudents ? '' : '+'}
                </span>
                <span className={styles.statLabel}>Active Students</span>
              </div>
            </div>

            <div className={styles.statItem}>
              <div className={`${styles.statIcon} ${styles.statIconNavy}`} aria-hidden="true">
                <Award size={22} />
              </div>
              <div className={styles.statCopy}>
                <span className={styles.statNum}>
                  {teachersCount.toLocaleString()}{hasLiveTeachers ? '' : '+'}
                </span>
                <span className={styles.statLabel}>Qualified Teachers</span>
              </div>
            </div>

            <div className={styles.statItem}>
              <div className={`${styles.statIcon} ${styles.statIconAmber}`} aria-hidden="true">
                <BookOpen size={22} />
              </div>
              <div className={styles.statCopy}>
                <span className={styles.statNum}>
                  {subjectsCount.toLocaleString()}{hasLiveSubjects ? '' : '+'}
                </span>
                <span className={styles.statLabel}>Subjects Offered</span>
              </div>
            </div>

            <div className={styles.statItem}>
              <div className={`${styles.statIcon} ${styles.statIconEmerald}`} aria-hidden="true">
                <ShieldCheck size={22} />
              </div>
              <div className={styles.statCopy}>
                <span className={styles.statNum}>{portalPercent}%</span>
                <span className={styles.statLabel}>Digital Portal</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── INSTALLABLE MOBILE WEB APP CTA ── */}
      <div className={styles.pwaBannerWrap}>
        <PwaInstallBanner schoolName={schoolName} variant="banner" />
      </div>

      {/* ── WHAT WE OFFER (ALWAYS-VISIBLE 4-CARD BENTO GRID) ── */}
      <section className={styles.featuresSection} aria-labelledby="features-heading">
        <div className={styles.container}>
          <div className={styles.sectionHeader}>
            <span className={styles.sectionEyebrow}>Why Choose Us</span>
            <h2 id="features-heading" className={styles.sectionTitle}>What We Offer</h2>
            <p className={styles.sectionSubtitle}>
              Structured academics, moral mentorship, and modern digital tools supporting every learner at {schoolName}.
            </p>
          </div>

          <div className={styles.featuresGrid}>
            {dynamicFeatures.map((feature, idx) => (
              <article key={`feature-${idx}`} className={styles.featureCard}>
                <div className={`${styles.featureIcon} ${styles[`featureIcon${idx}`]}`}>
                  {feature.icon}
                </div>
                <div className={styles.featureBody}>
                  <h3 className={styles.featureTitle}>{feature.title}</h3>
                  <p className={styles.featureDesc}>{feature.desc}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ── EVENTS & NEWS ── */}
      <section id="events" className={styles.eventsSection} aria-labelledby="events-heading">
        <div className={styles.container}>
          <div className={styles.sectionHeader}>
            <span className={`${styles.sectionEyebrow} ${styles.sectionEyebrowLight}`}>School Calendar</span>
            <h2 id="events-heading" className={`${styles.sectionTitle} ${styles.sectionTitleLight}`}>
              Events &amp; News
            </h2>
            <p className={`${styles.sectionSubtitle} ${styles.sectionSubtitleLight}`}>
              Latest announcements, school celebrations, and upcoming academic milestones.
            </p>
          </div>

          {events.length > 0 ? (
            <div className={styles.eventsGrid}>
              {events.slice(0, 8).map((ev) => {
                const { day, month, full } = formatEventDate(ev.event_date);
                return (
                  <article key={ev.id} className={styles.eventCard}>
                    <div className={styles.eventMedia}>
                      {ev.image_url ? (
                        <img src={ev.image_url} alt={ev.title} className={styles.eventImg} />
                      ) : (
                        <div className={styles.eventFallbackArt} aria-hidden="true">
                          <Calendar size={42} />
                        </div>
                      )}
                      <div className={styles.eventDateBadge} aria-hidden="true">
                        <span className={styles.eventDateDay}>{day}</span>
                        <span className={styles.eventDateMonth}>{month}</span>
                      </div>
                    </div>

                    <div className={styles.eventContent}>
                      <p className={styles.eventDateMeta}>
                        <Calendar size={13} aria-hidden="true" /> {full}
                      </p>
                      <h3 className={styles.eventTitle}>{ev.title}</h3>
                      <p className={styles.eventDesc}>{ev.description}</p>
                      <button
                        type="button"
                        className={styles.eventMoreBtn}
                        onClick={() => setSelectedEvent(ev)}
                      >
                        Read Details <ArrowRight size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className={styles.eventsEmpty}>
              <Calendar size={46} aria-hidden="true" />
              <h3>No Upcoming Events Yet</h3>
              <p>Check back soon for the latest news, examinations, and school updates.</p>
            </div>
          )}
        </div>
      </section>

      {/* ── ABOUT US SPLIT SHOWCASE ── */}
      <section id="about" className={styles.aboutSection} aria-labelledby="about-heading">
        <div className={styles.container}>
          <div className={styles.aboutGrid}>
            <div className={styles.aboutMediaWrap}>
              <div className={styles.aboutMediaFrame}>
                {settings?.about_us_image_url ? (
                  <img
                    src={settings.about_us_image_url}
                    alt={`Life at ${schoolName}`}
                    className={styles.aboutPhoto}
                  />
                ) : settings?.school_logo_url ? (
                  <div className={styles.aboutLogoShowcase}>
                    <img src={settings.school_logo_url} alt={`${schoolName} crest`} />
                  </div>
                ) : (
                  <AboutCampusIllustration />
                )}
              </div>
              <div className={styles.aboutBadge}>
                <Award size={18} aria-hidden="true" />
                <span>Nigerian Educational Excellence</span>
              </div>
            </div>

            <div>
              <div className={`${styles.sectionHeader} ${styles.sectionHeaderLeft}`}>
                <span className={styles.sectionEyebrow}>Our Heritage &amp; Mission</span>
                <h2 id="about-heading" className={styles.sectionTitle}>About {schoolName}</h2>
              </div>
              <div className={styles.aboutText}>
                {aboutContent.split('\n').filter(Boolean).map((paragraph, idx) => (
                  <p key={idx}>{paragraph}</p>
                ))}
              </div>
              <div className={styles.aboutCtaRow}>
                <button type="button" className={styles.aboutPrimaryBtn} onClick={onEnterPortal}>
                  Access Student &amp; Staff Portal <ArrowRight size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── FOOTER (MOBILE-COMPLETE) ── */}
      <footer className={styles.footer}>
        <div className={styles.container}>
          <div className={styles.footerGrid}>
            <div className={styles.footerBrandCol}>
              <div className={styles.footerBrandRow}>
                {settings?.school_logo_url ? (
                  <img src={settings.school_logo_url} alt={`${schoolName} logo`} className={styles.footerLogo} />
                ) : (
                  <span className={styles.brandMonogram} aria-hidden="true">
                    <GraduationCap size={21} />
                  </span>
                )}
                <h3 className={styles.footerSchoolName}>{schoolName}</h3>
              </div>
              <p className={styles.footerTagline}>{tagline}</p>

              {(settings?.facebook_url || settings?.twitter_url || settings?.instagram_url) && (
                <div className={styles.footerSocials}>
                  {settings.facebook_url && (
                    <a
                      href={settings.facebook_url}
                      target="_blank"
                      rel="noreferrer"
                      className={styles.footerSocialLink}
                      aria-label="Facebook"
                    >
                      <span aria-hidden="true">f</span>
                    </a>
                  )}
                  {settings.twitter_url && (
                    <a
                      href={settings.twitter_url}
                      target="_blank"
                      rel="noreferrer"
                      className={styles.footerSocialLink}
                      aria-label="Twitter"
                    >
                      <span aria-hidden="true">𝕏</span>
                    </a>
                  )}
                  {settings.instagram_url && (
                    <a
                      href={settings.instagram_url}
                      target="_blank"
                      rel="noreferrer"
                      className={styles.footerSocialLink}
                      aria-label="Instagram"
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                        <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                        <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                      </svg>
                    </a>
                  )}
                </div>
              )}
            </div>

            <div>
              <button
                type="button"
                className={styles.footerHeadingBtn}
                aria-expanded={openFooterSection === 'explore'}
                onClick={() => setOpenFooterSection(openFooterSection === 'explore' ? null : 'explore')}
              >
                <span>Explore</span>
                <ChevronDown
                  size={16}
                  aria-hidden="true"
                  style={{ transform: openFooterSection === 'explore' ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s ease' }}
                />
              </button>
              <h4 className={styles.footerHeadingDesktop}>Explore</h4>
              <ul className={`${styles.footerList} ${openFooterSection === 'explore' ? styles.footerListOpen : ''}`}>
                <li><button type="button" className={styles.footerLinkBtn} onClick={() => scrollTo('home')}>Home</button></li>
                <li><button type="button" className={styles.footerLinkBtn} onClick={() => scrollTo('events')}>Events &amp; Updates</button></li>
                <li><button type="button" className={styles.footerLinkBtn} onClick={() => scrollTo('about')}>About Us</button></li>
                <li><button type="button" className={styles.footerLinkBtn} onClick={onEnterPortal}>School Portal</button></li>
              </ul>
            </div>

            <div>
              <button
                type="button"
                className={styles.footerHeadingBtn}
                aria-expanded={openFooterSection === 'resources'}
                onClick={() => setOpenFooterSection(openFooterSection === 'resources' ? null : 'resources')}
              >
                <span>Resources</span>
                <ChevronDown
                  size={16}
                  aria-hidden="true"
                  style={{ transform: openFooterSection === 'resources' ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s ease' }}
                />
              </button>
              <h4 className={styles.footerHeadingDesktop}>Resources</h4>
              <ul className={`${styles.footerList} ${openFooterSection === 'resources' ? styles.footerListOpen : ''}`}>
                <li><button type="button" className={styles.footerLinkBtn} onClick={() => openComingSoonPage('Admissions Info')}>Admissions Info</button></li>
                <li><button type="button" className={styles.footerLinkBtn} onClick={() => openComingSoonPage('Student Life')}>Student Life</button></li>
                <li><button type="button" className={styles.footerLinkBtn} onClick={() => openComingSoonPage('Academic Calendar')}>Academic Calendar</button></li>
                <li><button type="button" className={styles.footerLinkBtn} onClick={() => openComingSoonPage('Gallery')}>Gallery</button></li>
              </ul>
            </div>

            <div>
              <button
                type="button"
                className={styles.footerHeadingBtn}
                aria-expanded={openFooterSection === 'contact'}
                onClick={() => setOpenFooterSection(openFooterSection === 'contact' ? null : 'contact')}
              >
                <span>Contact Us</span>
                <ChevronDown
                  size={16}
                  aria-hidden="true"
                  style={{ transform: openFooterSection === 'contact' ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s ease' }}
                />
              </button>
              <h4 className={styles.footerHeadingDesktop}>Contact Us</h4>
              <ul className={`${styles.footerContactList} ${openFooterSection === 'contact' ? styles.footerListOpen : ''}`}>
                <li>
                  <MapPin size={15} aria-hidden="true" />
                  <span>{address}</span>
                </li>
                <li>
                  <Phone size={15} aria-hidden="true" />
                  <a href={cleanPhoneHref}>{phone}</a>
                </li>
                <li>
                  <Mail size={15} aria-hidden="true" />
                  <a href={`mailto:${email}`}>{email}</a>
                </li>
              </ul>
            </div>
          </div>

          <div className={styles.footerBottom}>
            <p>&copy; {new Date().getFullYear()} {schoolName}. All rights reserved.</p>
            <div className={styles.footerLegal}>
              <button type="button" className={styles.footerLinkBtn} onClick={() => openComingSoonPage('Privacy Policy')}>Privacy Policy</button>
              <button type="button" className={styles.footerLinkBtn} onClick={() => openComingSoonPage('Terms of Service')}>Terms of Service</button>
            </div>
          </div>
        </div>
      </footer>

      {/* ── INTERACTIVE FAQ & DIRECT CONTACT ASSISTANT ── */}
      <div className={styles.assistantRoot}>
        {showAssistant && (
          <section className={styles.assistantWindow} aria-label="School Assistant and Quick Help">
            <div className={styles.assistantHeader}>
              <div className={styles.assistantHeaderInfo}>
                <div className={styles.assistantAvatar} aria-hidden="true">
                  <MessageCircle size={18} />
                </div>
                <div>
                  <p className={styles.assistantTitle}>{schoolName} Help</p>
                  <p className={styles.assistantStatus}>● Quick Answers &amp; Support</p>
                </div>
              </div>
              <button
                type="button"
                className={styles.assistantClose}
                onClick={() => setShowAssistant(false)}
                aria-label="Close school assistant"
              >
                <X size={17} aria-hidden="true" />
              </button>
            </div>

            <div className={styles.assistantQuickActions}>
              <a href={cleanPhoneHref} className={styles.assistantQuickLink}>
                <Phone size={13} aria-hidden="true" /> Call
              </a>
              <a href={`mailto:${email}`} className={styles.assistantQuickLink}>
                <Mail size={13} aria-hidden="true" /> Email
              </a>
              <button
                type="button"
                className={styles.assistantQuickLink}
                onClick={() => {
                  setShowAssistant(false);
                  onEnterPortal();
                }}
              >
                <LogIn size={13} aria-hidden="true" /> Portal
              </button>
            </div>

            <div className={styles.assistantMessages}>
              {chatMessages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`${styles.assistantMsgRow} ${msg.isBot ? styles.assistantMsgBot : styles.assistantMsgUser}`}
                >
                  <div className={styles.assistantBubble}>{msg.text}</div>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>

            <div className={styles.assistantFaqChips}>
              <button type="button" className={styles.assistantFaqChip} onClick={() => askQuickFaq('How do I check results?', 'result')}>
                Check Results
              </button>
              <button type="button" className={styles.assistantFaqChip} onClick={() => askQuickFaq('How do admissions work?', 'admissions')}>
                Admissions
              </button>
              <button type="button" className={styles.assistantFaqChip} onClick={() => askQuickFaq('School fees & receipts?', 'fees')}>
                Fees &amp; Receipts
              </button>
              <button type="button" className={styles.assistantFaqChip} onClick={() => askQuickFaq('School location?', 'location')}>
                Location
              </button>
            </div>

            <div className={styles.assistantPwaSlot}>
              <PwaInstallBanner schoolName={schoolName} variant="compact" />
            </div>

            <form className={styles.assistantForm} onSubmit={handleChatSubmit}>
              <input
                type="text"
                placeholder="Ask a quick question..."
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                className={styles.assistantInput}
                aria-label="Ask a question"
              />
              <button type="submit" className={styles.assistantSend}>Ask</button>
            </form>
          </section>
        )}

        <button
          type="button"
          className={styles.assistantToggle}
          onClick={() => setShowAssistant((v) => !v)}
          aria-label={showAssistant ? 'Close school assistant' : 'Open school assistant'}
          aria-expanded={showAssistant}
        >
          {showAssistant ? <X size={23} aria-hidden="true" /> : <MessageCircle size={23} aria-hidden="true" />}
        </button>
      </div>

      {/* ── KEYBOARD-ACCESSIBLE EVENT READER MODAL ── */}
      {selectedEvent && (
        <ModalPortal>
          <div className={styles.modalOverlay} onClick={() => setSelectedEvent(null)}>
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="event-reader-title"
              className={styles.modalDialog}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                ref={modalCloseBtnRef}
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setSelectedEvent(null)}
                aria-label="Close event details"
              >
                <X size={19} aria-hidden="true" />
              </button>

              {selectedEvent.image_url ? (
                <img src={selectedEvent.image_url} alt={selectedEvent.title} className={styles.modalHeroImg} />
              ) : (
                <div className={styles.modalHeroFallback} aria-hidden="true">
                  <Calendar size={56} />
                </div>
              )}

              <div className={styles.modalBody}>
                <div className={styles.modalDate}>
                  <Calendar size={15} aria-hidden="true" />
                  <span>{formatEventDate(selectedEvent.event_date).full}</span>
                </div>
                <h2 id="event-reader-title" className={styles.modalTitle}>
                  {selectedEvent.title}
                </h2>
                <p className={styles.modalDesc}>{selectedEvent.description}</p>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
