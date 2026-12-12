import Link from "next/link";
import { ArrowDown, ArrowRight } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { LandingIntroVideo, type IntroFilm } from "./LandingIntroVideo";
import styles from "./LandingPage.module.css";

export function LandingHeader() {
  return (
    <header className={styles.header}>
      <nav className={styles.wrap} aria-label="Main navigation">
        <Link prefetch={false} href="/" aria-label="Netflux">
          <Logo height={32} priority />
        </Link>
        <a className={styles.wideLink} href="#how-it-works">How it works</a>
        <Link prefetch={false} href="/browse">Browse</Link>
        <Link prefetch={false} className={styles.signIn} href="/login">Sign In</Link>
      </nav>
    </header>
  );
}

export function HeroSection({ film }: { film?: IntroFilm }) {
  return (
    <section className={`${styles.wrap} ${styles.hero}`} aria-labelledby="landing-title">
      <div className={styles.heroText}>
        <h1 id="landing-title">Where did I<br />{" "}<em>read that?</em></h1>
        <p>Read or listen to summaries of books, podcasts and sermons. Highlight a passage, add a note and find it again when you need it.</p>
        <div className={styles.actions}>
          <Link prefetch={false} href="/browse" className={styles.primary}>
            Explore the library <ArrowRight size={18} aria-hidden="true" />
          </Link>
          {film ? <LandingIntroVideo film={film} /> : (
            <a href="#how-it-works" className={styles.secondary}>
              Try the demo <ArrowDown size={16} aria-hidden="true" />
            </a>
          )}
        </div>
      </div>
      {/* Pre-sized engraving. Serve directly without per-request image transforms. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className={styles.engraving}
        src="/images/landing/book-1280.webp?v=2"
        srcSet="/images/landing/book-640.webp?v=2 640w, /images/landing/book-1280.webp?v=2 1280w"
        sizes="(max-width: 740px) 84vw, (max-width: 1400px) 48vw, 660px"
        width="1280" height="853" fetchPriority="high" alt=""
      />
    </section>
  );
}
