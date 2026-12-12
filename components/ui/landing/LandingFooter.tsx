import Link from "next/link";
import { ArrowRight, ArrowUp } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import styles from "./LandingPage.module.css";

export function LandingCTA() {
  return (
    <section className={`${styles.wrap} ${styles.cta}`} aria-labelledby="library-invite">
      <div>
        <h2 id="library-invite">Pick up <em>where you left off.</em></h2>
        <p>Save a title for later and keep your highlights and notes with it.</p>
      </div>
      <Link prefetch={false} href="/login" className={styles.primary}>
        Create your free library <ArrowRight size={18} aria-hidden="true" />
      </Link>
    </section>
  );
}

export function LandingFooter() {
  return (
    <footer className={`${styles.wrap} ${styles.footer}`}>
      <Link className={styles.brand} prefetch={false} href="/" aria-label="Netflux"><Logo height={26} /></Link>
      <small>© {new Date().getUTCFullYear()} Netflux</small>
      <nav aria-label="Footer navigation">
        <Link prefetch={false} href="/browse">Browse</Link>
        <Link prefetch={false} href="/about">About</Link>
        <a href="mailto:javierseowww@gmail.com">Contact</a>
        <Link prefetch={false} href="/privacy">Privacy</Link>
        <Link prefetch={false} href="/terms">Terms</Link>
      </nav>
      <a className={styles.backTop} href="#landing-top" aria-label="Back to top"><ArrowUp size={17} aria-hidden="true" /></a>
    </footer>
  );
}
