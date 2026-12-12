"use client";

import { useEffect, useRef, type ReactNode } from "react";
import styles from "./LandingPage.module.css";

export function LandingSections({ children }: { children: ReactNode }) {
  const main = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!main.current || typeof IntersectionObserver === "undefined" ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    // Enhance only sections below the initial viewport. Server HTML, restored
    // scroll positions and keyboard navigation never depend on an animation.
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting || entry.intersectionRect.height <= 0) continue;
        observer.unobserve(entry.target);
        if (!entry.target.matches(":focus-within")) entry.target.classList.add(styles.reveal);
      }
    }, { threshold: 0.01 });

    const sections = Array.from(main.current.children).slice(1);
    for (const section of sections) {
      if (section.getBoundingClientRect().top >= window.innerHeight) observer.observe(section);
    }
    return () => {
      observer.disconnect();
      for (const section of sections) section.classList.remove(styles.reveal);
    };
  }, []);

  return <main ref={main}>{children}</main>;
}
