import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import styles from "./LandingPage.module.css";

export function LandingCTA() {
  return (
    <section className={`${styles.wrap} ${styles.cta}`}>
      <h2>Your library starts with <em>one idea.</em></h2>
      <Link prefetch={false} href="/login" className={styles.primary}>
        Create your free library <ArrowRight size={18} aria-hidden="true" />
      </Link>
    </section>
  );
}

export function LandingFooter() {
  return (
    <footer className={`${styles.wrap} ${styles.footer}`}>
      <Link prefetch={false} href="/" aria-label="Netflux"><Logo height={27} /></Link>
      <small>© {new Date().getUTCFullYear()} Netflux</small>
      <nav aria-label="Footer navigation">
        <Link prefetch={false} href="/browse">Browse</Link>
        <Link prefetch={false} href="/about">About</Link>
        <a href="mailto:javierseowww@gmail.com">Contact</a>
        <Link prefetch={false} href="/privacy">Privacy</Link>
        <Link prefetch={false} href="/terms">Terms</Link>
      </nav>
    </footer>
  );
}
