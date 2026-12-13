"use client";

import Link from "next/link";
import { Pause, Play, X, ArrowUpRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import styles from "./LandingPage.module.css";

export type BookAuthor = { name: string; books: { id: string; title: string }[] };

export function LandingAuthors({ authors, standalone }: { authors: BookAuthor[]; standalone: boolean }) {
  const Heading = standalone ? "h2" : "h3";
  const shelf = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<BookAuthor | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [paused, setPaused] = useState(false);
  const [interacting, setInteracting] = useState(false);
  const [overflow, setOverflow] = useState(false);

  // Keep one control per credit. Native scrolling also supports touch and keyboard.
  useEffect(() => {
    const el = shelf.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const rows = Array.from(el.children) as HTMLElement[];
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const measure = () => setOverflow(!motion.matches && rows.some(row => row.scrollWidth > row.clientWidth));
    if (rows[1] && !motion.matches) rows[1].scrollLeft = rows[1].scrollWidth;
    const observer = new ResizeObserver(measure);
    rows.forEach(row => observer.observe(row));
    motion.addEventListener("change", measure);
    measure();
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", measure);
    };
  }, [authors]);

  useEffect(() => {
    const el = shelf.current;
    if (!el || selected || paused || interacting || !overflow || typeof IntersectionObserver === "undefined") return;
    const lanes = Array.from(el.children, (node, index) => ({
      node, direction: index ? -1 : 1, position: node.scrollLeft,
    }));
    let frame = 0;
    let previous = 0;
    function advance(now: number) {
      const distance = Math.min(50, now - previous) * 0.019;
      previous = now;
      for (const lane of lanes) {
        const { node } = lane;
        const end = node.scrollWidth - node.clientWidth;
        if (!end) continue;
        if (Math.abs(node.scrollLeft - lane.position) > 1) lane.position = node.scrollLeft;
        if (lane.position <= 0) lane.direction = 1;
        if (lane.position >= end) lane.direction = -1;
        lane.position = Math.max(0, Math.min(end, lane.position + lane.direction * distance));
        node.scrollLeft = lane.position;
      }
      frame = requestAnimationFrame(advance);
    }
    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry.isIntersecting) frame = requestAnimationFrame(advance);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [selected, paused, interacting, overflow]);

  const middle = Math.ceil(authors.length / 2);
  return (
    <section className={styles.authors} aria-labelledby="authors-heading">
      <div className={styles.showIntro}>
        <Heading className="sr-only" id="authors-heading">Authors in our library</Heading>
        <p>Different authors. <em>Different perspectives.</em></p>
        {overflow && (
          <button type="button" aria-label={paused ? "Resume author scrolling" : "Pause author scrolling"}
            onClick={() => setPaused(value => !value)}>
            {paused ? <Play size={16} /> : <Pause size={16} />}
          </button>
        )}
      </div>
      <div ref={shelf} className={styles.authorRows}
        onMouseEnter={() => setInteracting(true)}
        onMouseLeave={() => setInteracting(false)}
        onTouchStart={() => setPaused(true)}
        onFocus={event => { if (event.target.matches(":focus-visible")) setPaused(true); }}>
        {[authors.slice(0, middle), authors.slice(middle)].map((names, index) => names.length > 0 && (
          <div key={index} className={styles.authorRow} role="toolbar" aria-label={`Book authors, row ${index + 1}`}
            onKeyDown={event => {
              const current = event.target as HTMLButtonElement;
              const target = event.key === "ArrowRight" ? current.nextElementSibling :
                event.key === "ArrowLeft" ? current.previousElementSibling :
                event.key === "Home" ? current.parentElement?.firstElementChild :
                event.key === "End" ? current.parentElement?.lastElementChild : null;
              if (target instanceof HTMLButtonElement) {
                event.preventDefault();
                target.focus();
              }
            }}>
            {names.map((author, i) => (
              <button type="button" key={author.name} tabIndex={i === 0 ? 0 : -1} aria-haspopup="dialog"
                onFocus={event => {
                  const button = event.currentTarget;
                  const previous = button.parentElement?.querySelector<HTMLElement>('[tabindex="0"]');
                  if (previous) previous.tabIndex = -1;
                  button.tabIndex = 0;
                }}
                onClick={() => {
                  setSelected(author);
                  dialog.current?.showModal();
                }}>{author.name}</button>
            ))}
          </div>
        ))}
      </div>
      <dialog ref={dialog} className={styles.episodes} aria-labelledby="author-title"
        onClose={() => setSelected(null)}
        onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
        <div>
          <div className={styles.episodeHeader}>
            <h2 id="author-title">{selected?.name}</h2>
            <button type="button" aria-label="Close books" onClick={() => dialog.current?.close()}><X size={20} /></button>
          </div>
          {selected?.books.map(book => (
            <Link key={book.id} href={`/preview/${book.id}`} prefetch={false}>
              {book.title}<ArrowUpRight size={18} aria-hidden="true" />
            </Link>
          ))}
        </div>
      </dialog>
    </section>
  );
}
