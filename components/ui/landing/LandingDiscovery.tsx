"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ArrowUpRight } from "lucide-react";
import type { ContentItem } from "@/types/database";
import { LandingContentCard } from "./LandingContentCard";
import styles from "./LandingPage.module.css";

type Category = { category: string; count: number; rawValues: string[] };

// Keep the lead pick and vary the opening run where the supplied catalogue permits it.
function variedPicks(items: ContentItem[]) {
  const host = (credit: string | null) => credit?.split(/\s+with\s+/i)[0]?.trim();
  const remaining = [...new Map(items.map(item => [item.id, item])).values()];
  const picks: ContentItem[] = [];
  const topics = new Set<string>();
  while (remaining.length) {
    const previous = picks.at(-1);
    const score = (item: ContentItem) => {
      if (!previous) return 0;
      return (item.type !== previous.type ? 4 : 0)
        + (item.author && host(item.author) !== host(previous.author) ? 2 : 0)
        + (item.category && !topics.has(item.category) ? 1 : 0);
    };
    const index = remaining.reduce((best, item, i) =>
      score(item) > score(remaining[best]) ? i : best, 0);
    const [next] = remaining.splice(index, 1);
    picks.push(next);
    if (next.category) topics.add(next.category);
  }
  return picks;
}

function Shelf({ items }: { items: ContentItem[] }) {
  const row = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });

  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const measure = () => {
      const start = el.scrollLeft <= 1;
      const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;
      setEdges(old => old.start === start && old.end === end ? old : { start, end });
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(el);
    el.addEventListener("scroll", measure, { passive: true });
    return () => {
      observer?.disconnect();
      el.removeEventListener("scroll", measure);
    };
  }, []);

  function move(direction: number) {
    const el = row.current;
    if (!el) return;
    const width = el.children[0]?.getBoundingClientRect().width ?? 0;
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    el.scrollBy({ left: direction * (width + gap) });
  }

  return (
    <div className={styles.shelf}>
      <div className={styles.row} ref={row} data-testid="featured-reads-carousel"
        id="landing-titles" role="group" aria-label="Featured reads">
        {items.map(item => <LandingContentCard item={item} key={item.id} />)}
      </div>
      {!(edges.start && edges.end) && (
        <div className={styles.controls}>
          <button type="button" aria-label="Previous titles" aria-controls="landing-titles"
            disabled={edges.start} onClick={() => move(-1)}><ArrowLeft size={19} /></button>
          <button type="button" aria-label="Next titles" aria-controls="landing-titles"
            disabled={edges.end} onClick={() => move(1)}><ArrowRight size={19} /></button>
        </div>
      )}
    </div>
  );
}

interface DiscoveryProps {
  items: ContentItem[];
  categories: Category[];
  totalContentCount: number;
}

export function LandingDiscovery({ items, categories, totalContentCount }: DiscoveryProps) {
  const [active, setActive] = useState("");
  const [results, setResults] = useState<ContentItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const cache = useRef(new Map<string, ContentItem[]>());
  const request = useRef(0);
  const topics = categories.filter(topic => topic.count >= 8).slice(0, 5);
  const roundedCount = Math.floor(totalContentCount / 100) * 100;
  const destination = active ? `/search?category=${encodeURIComponent(active)}` : "/browse";

  async function select(category: string) {
    if (active === category) return;
    const id = ++request.current;
    setActive(category);
    setError("");
    const cached = cache.current.get(category);
    if (!category || cached) {
      setResults(cached ?? null);
      setBusy(false);
      return;
    }

    const params = new URLSearchParams({ category });
    topics.find(topic => topic.category === category)?.rawValues.forEach(v => params.append("value", v));
    setBusy(true);
    try {
      const response = await fetch(`/api/landing/category-content?${params}`);
      if (!response.ok) throw new Error("Topic unavailable");
      const payload = await response.json();
      if (request.current !== id) return;
      if (Array.isArray(payload.items) && payload.items.length) {
        cache.current.set(category, payload.items);
        setResults(payload.items);
        return;
      }
      setError("This topic has no titles yet. Showing all topics.");
    } catch {
      if (request.current !== id) return;
      setError("Couldn’t load this topic. Showing all topics.");
    } finally {
      if (request.current === id) setBusy(false);
    }
    setActive("");
    setResults(null);
  }

  return (
    <section id="featured-reads" className={`${styles.wrap} ${styles.discovery}`} aria-label="Explore the library">
      <div className={styles.libraryHeading}>
        <h2>From the library</h2>
        {roundedCount > 0 && <span>{roundedCount}+ summaries</span>}
        <Link prefetch={false} href={destination} aria-label={active ? `Browse ${active}` : "Browse all"}>
          {active ? "View topic" : "Browse all"} <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </div>
      {topics.length > 0 && (
        <div className={styles.filters}>
          <select aria-label="Explore library topics" value={active} onChange={e => void select(e.target.value)}>
            <option value="">All topics</option>
            {topics.map(t => <option key={t.category}>{t.category}</option>)}
          </select>
          <div role="group" aria-label="Filter by topic">
            <button type="button" aria-pressed={!active} onClick={() => void select("")}>All</button>
            {topics.map(({ category, count }) => (
              <button key={category} type="button" aria-pressed={active === category}
                aria-label={`${category}, ${count} reads`} onClick={() => void select(category)}>
                {category}
              </button>
            ))}
          </div>
        </div>
      )}
      <p role="status" className={error || busy ? styles.status : "sr-only"}>
        {busy ? `Loading ${active}…` : error || (active ? `${results?.length} titles in ${active}` : "Showing all topics")}
      </p>
      <div aria-busy={busy} inert={busy}>
        <Shelf key={results ? active : "all"} items={results ?? variedPicks(items)} />
      </div>
    </section>
  );
}
