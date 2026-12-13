"use client";

import { useRef } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useShelf } from "./useShelf";
import styles from "./LandingPage.module.css";

export type Testimonial = { name: string; quote: string; sample?: boolean };

export function LandingTestimonials({ items }: { items: Testimonial[] }) {
  const { row, edges, move } = useShelf();
  const drag = useRef<{ x: number; left: number } | null>(null);

  return (
    <section className={styles.testimonials} aria-labelledby="reader-stories">
      <div className={styles.storyHeading}>
        <h2 id="reader-stories">What our <em>readers say.</em></h2>
        {!(edges.start && edges.end) && (
          <div className={styles.controls}>
            <button type="button" aria-label="Previous testimonial" aria-controls="reader-quotes"
              disabled={edges.start} onClick={() => move(-1)}><ArrowLeft size={19} /></button>
            <button type="button" aria-label="Next testimonial" aria-controls="reader-quotes"
              disabled={edges.end} onClick={() => move(1)}><ArrowRight size={19} /></button>
          </div>
        )}
      </div>
      <div ref={row} id="reader-quotes" className={`${styles.row} ${styles.quotes}`}
        role="group" aria-label="Reader testimonials" tabIndex={0}
        onKeyDown={event => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          event.preventDefault();
          move(event.key === "ArrowRight" ? 1 : -1);
        }}
        onPointerDown={event => {
          if (event.pointerType !== "mouse" || event.button !== 0) return;
          const el = event.currentTarget;
          el.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX, left: el.scrollLeft };
          el.dataset.dragging = "true";
        }}
        onPointerMove={event => {
          if (drag.current) event.currentTarget.scrollLeft = drag.current.left + drag.current.x - event.clientX;
        }}
        onLostPointerCapture={event => {
          drag.current = null;
          delete event.currentTarget.dataset.dragging;
        }}>
        {items.map(({ name, quote, sample }) => (
          <figure key={name} className={styles.quoteCard}>
            <span aria-hidden="true">“</span>
            <blockquote>{quote}</blockquote>
            <figcaption>
              <b aria-hidden="true">{name.split(" ").map(part => part[0]).slice(0, 2).join("")}</b>
              <div>{name}{sample && <small>Sample testimonial</small>}</div>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
