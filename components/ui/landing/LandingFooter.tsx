import Link from "next/link";
import { ArrowRight, ArrowUp } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { LandingTestimonials, type Testimonial } from "./LandingTestimonials";
import styles from "./LandingPage.module.css";

// Only reader-approved quotes belong in the public list.
const published: Testimonial[] = [];
const samples: Testimonial[] = process.env.NODE_ENV === "production" ? [] : [
  { name: "Clara L.", quote: "I finally got through the podcasts I’d been saving for months. Now I know which ones I want to hear in full.", sample: true },
  { name: "Daniel T.", quote: "I remembered the idea but forgot the book. I asked my library and found the passage I’d highlighted.", sample: true },
  { name: "Amira S.", quote: "My notes used to be scattered across screenshots. Now I can see what I wrote right beside the passage.", sample: true },
  { name: "Marcus W.", quote: "I used to scroll all the way to work. Now I finish a summary before my train reaches City Hall.", sample: true },
  { name: "Hannah K.", quote: "I came for the books on money and stayed for the interviews with people I’d never heard of.", sample: true },
  { name: "Ethan R.", quote: "Before our book club meets, I go back through my highlights. It brings the whole discussion back to me.", sample: true },
];

export function LandingCTA() {
  const items = published.length ? published : samples;
  return (
    <div className={`${styles.wrap} ${styles.cta}`}>
      {items.length > 0 && <LandingTestimonials items={items} />}
      <section className={styles.closing} aria-labelledby="closing-title">
        <h2 id="closing-title">You’ve explored ours. <em>Now build yours.</em></h2>
        <Link prefetch={false} href="/login" className={styles.primary}>
          Create your free library <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </section>
    </div>
  );
}

export function LandingFooter() {
  return (
    <footer className={`${styles.wrap} ${styles.footer}`}>
      <Link className={styles.brand} prefetch={false} href="/" aria-label="Netflux"><Logo height={30} /></Link>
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
