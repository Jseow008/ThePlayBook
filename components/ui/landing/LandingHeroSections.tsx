import Link from "next/link";
import { ArrowDown, ArrowRight, ChevronDown } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { LandingIntroVideo, type IntroFilm } from "./LandingIntroVideo";
import styles from "./LandingPage.module.css";

export function LandingHeader() {
  return (
    <header className={styles.header}>
      <nav className={styles.wrap} aria-label="Main navigation">
        <Link className={styles.brand} prefetch={false} href="/" aria-label="Netflux">
          <Logo height={34} priority />
        </Link>
        <Link prefetch={false} href="/browse">Browse</Link>
        <a className={styles.wideLink} href="#how-it-works">How it works</a>
        <Link prefetch={false} className={styles.signIn} href="/login">Sign In</Link>
      </nav>
    </header>
  );
}

export function HeroSection({ film, hasLibrary }: { film?: IntroFilm; hasLibrary?: boolean }) {
  return (
    <section className={`${styles.wrap} ${styles.hero}`} id="landing-top" aria-labelledby="landing-title">
      <div className={styles.heroText}>
        <h1 id="landing-title">
          Two hours of content. <em>Under ten minutes.</em>
        </h1>
        <p>Read or listen to the key takeaways from books, podcasts and sermons. Highlight what matters and revisit it whenever you need.</p>
        <div className={styles.actions}>
          <Link prefetch={false} href="/browse" className={styles.primary}>
            Explore the library <ArrowRight size={18} aria-hidden="true" />
          </Link>
          {film ? <LandingIntroVideo film={film} /> : (
            <a href="#how-it-works" className={styles.secondary}>
              See how it works <ArrowDown size={16} aria-hidden="true" />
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
        sizes="(max-width: 740px) min(65vw, 300px), (max-width: 1100px) 44vw, min(43vw, 610px)"
        width="1280" height="853" fetchPriority="high" alt=""
      />
      <a className={styles.scrollCue} href={hasLibrary ? "#featured-reads" : "#how-it-works"}
        aria-label={hasLibrary ? "Scroll to summaries" : "Scroll to demo"}>
        <ChevronDown size={22} strokeWidth={1.5} aria-hidden="true" />
      </a>
    </section>
  );
}
