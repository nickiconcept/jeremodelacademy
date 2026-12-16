import React from 'react';
import { ArrowLeft, ArrowRight, GraduationCap, Sparkles } from 'lucide-react';
import styles from './LandingPage.module.css';

export default function ComingSoonPage({
  title,
  schoolName = 'Jere Model Academy',
  schoolLogo,
  tagline = 'Academic Excellence is our Priority',
  onBack,
  onEnterPortal,
}) {
  return (
    <main className={styles.comingSoon} aria-labelledby="coming-soon-title">
      <header className={styles.comingSoonHeader}>
        <div className={styles.comingSoonBrand}>
          {schoolLogo ? (
            <img src={schoolLogo} alt={`${schoolName} logo`} className={styles.comingSoonLogo} />
          ) : (
            <span className={styles.comingSoonLogoFallback} aria-hidden="true">
              <GraduationCap size={22} />
            </span>
          )}
          <span>{schoolName}</span>
        </div>
        <button type="button" className={styles.comingSoonBack} onClick={onBack}>
          <ArrowLeft size={16} aria-hidden="true" /> Back to website
        </button>
      </header>

      <section className={styles.comingSoonContent}>
        <div className={styles.comingSoonIcon} aria-hidden="true">
          <Sparkles size={30} />
        </div>
        <p className={styles.comingSoonEyebrow}>{title}</p>
        <h1 id="coming-soon-title" className={styles.comingSoonTitle}>Coming Soon</h1>
        <p className={styles.comingSoonDesc}>
          We’re preparing this section for parents, students, and visitors of {schoolName}. Check back soon or sign in to the school portal for student records, results, and fees.
        </p>
        <div className={styles.comingSoonActions}>
          <button type="button" className={styles.comingSoonPrimary} onClick={onBack}>
            <ArrowLeft size={16} aria-hidden="true" /> Return to Website
          </button>
          {onEnterPortal && (
            <button type="button" className={styles.comingSoonSecondary} onClick={onEnterPortal}>
              Portal Sign-In <ArrowRight size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      </section>

      <footer className={styles.comingSoonFooter}>
        {schoolName} <span aria-hidden="true">·</span> {tagline}
      </footer>
    </main>
  );
}
