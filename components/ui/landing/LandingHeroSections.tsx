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

const introduction: IntroFilm = {
  src: "/films/intro-v4.mp4",
  poster: "/films/intro-v4.webp",
  captions: "/films/intro-v4.vtt",
};

export function HeroSection({ hasLibrary }: { hasLibrary?: boolean }) {
  return (
    <section className={`${styles.wrap} ${styles.hero}`} id="landing-top" aria-labelledby="landing-title">
      <div className={styles.heroText}>
        <h1 id="landing-title">
          Two hours of content. <em>Under ten minutes.</em>
        </h1>
        <p>Read or listen to summaries of books, podcasts and sermons. Build a personal library of highlights, notes and ideas you can ask questions about.</p>
        <div className={styles.actions}>
          <Link prefetch={false} href="/browse" className={styles.primary}>
            Explore the library <ArrowRight size={18} aria-hidden="true" />
          </Link>
          <a href="#how-it-works" className={styles.secondary}>
            Try it yourself <ArrowDown size={16} aria-hidden="true" />
          </a>
        </div>
      </div>
      <LandingIntroVideo film={introduction} />
      <a className={styles.scrollCue} href={hasLibrary ? "#featured-reads" : "#how-it-works"}
        aria-label={hasLibrary ? "Scroll to summaries" : "Scroll to demo"}>
        <ChevronDown size={22} strokeWidth={1.5} aria-hidden="true" />
      </a>
    </section>
  );
}
