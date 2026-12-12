"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Highlighter, RotateCcw, Search } from "lucide-react";
import { captureAnalyticsEvent } from "@/lib/analytics";
import { demo } from "./landingDemoContent";
import styles from "./LandingPage.module.css";

const steps = [
  ["Choose a passage.", "Tap either sentence to highlight the part you want to remember."],
  ["Make a note.", "Keep the example note or write your own. It stays in this demo until you reset or leave."],
  ["Find it again.", "Search for a word from your highlight, the speaker’s name or your note."],
  ["Back in context.", "Here’s the passage you kept, with the source and your own words beside it."],
];

export function LandingProductDemo() {
  const [step, setStep] = useState(0);
  const [selected, setSelected] = useState(0);
  const [note, setNote] = useState("");
  const [query, setQuery] = useState("");
  const passage = demo.passages[selected];
  const panel = useRef<HTMLDivElement>(null);
  const interacted = useRef(false);
  const term = query.trim().toLowerCase();
  function matches(value: string) {
    const keyword = value.trim().toLowerCase();
    return keyword && [passage.text, note, demo.credit].some(text => text.toLowerCase().includes(keyword));
  }

  // Move keyboard focus with the example, never on initial load.
  useEffect(() => {
    if (interacted.current) panel.current?.focus({ preventScroll: true });
  }, [step]);

  function choose(index: number) {
    interacted.current = true;
    setSelected(index);
    setNote(demo.passages[index].note);
    setStep(1);
    captureAnalyticsEvent("landing_interaction", { source: "landing", action: "demo_started" });
  }

  function reset() {
    setQuery("");
    setNote("");
    setSelected(0);
    setStep(0);
  }

  function find(value: string) {
    setQuery(value);
    if (matches(value)) {
      setStep(3);
      captureAnalyticsEvent("landing_interaction", { source: "landing", action: "demo_completed" });
    }
  }

  return (
    <section id="how-it-works" className={styles.demo} aria-labelledby="demo-label">
      <div className={`${styles.wrap} ${styles.demoGrid}`}>
        <div className={styles.guide}>
          <p className={styles.kicker} id="demo-label">Try Netflux <span>0{step + 1} / 04</span></p>
          <h2 id="demo-step" aria-live="polite">{steps[step][0]}</h2>
          <p id="demo-help">{steps[step][1]}</p>
          {step > 0 && (
            <button className={styles.reset} type="button" onClick={reset}>
              <RotateCcw size={15} aria-hidden="true" /> Start over
            </button>
          )}
        </div>
        <div ref={panel} tabIndex={-1} role="group" aria-labelledby="demo-step" aria-describedby="demo-help"
          className={`${styles.paper} ph-no-capture`}>
          {step !== 2 && <p className={styles.credit}>Podcast · {demo.credit}</p>}
          {step === 0 && (
            <>
              {demo.passages.map((item, i) => (
                <button className={styles.excerpt} type="button" key={item.keyword} onClick={() => choose(i)}>
                  <span>{item.text}</span><Highlighter size={18} aria-hidden="true" />
                </button>
              ))}
              <small>Interactive sample · No account needed</small>
            </>
          )}
          {step === 1 && (
            <form onSubmit={e => { e.preventDefault(); setNote(note.trim()); setStep(2); }}>
              <p className={styles.passage}><mark>{passage.text}</mark></p>
              <label htmlFor="sample-note">Your note</label>
              <textarea id="sample-note" className="ph-no-capture" rows={2} maxLength={240} autoComplete="off"
                value={note} onChange={e => setNote(e.target.value)} />
              <button className={styles.inkButton} type="submit">Save in demo <ArrowRight size={16} /></button>
            </form>
          )}
          {step === 2 && (
            <form onSubmit={e => { e.preventDefault(); find(query); }}>
              <label htmlFor="sample-search">Search your sample library</label>
              <div className={styles.search}>
                <input id="sample-search" className="ph-no-capture" type="search" value={query} maxLength={240}
                  placeholder="Search one saved passage" autoComplete="off" onChange={e => setQuery(e.target.value)} />
                <button type="submit" aria-label="Search sample"><Search size={19} /></button>
              </div>
              <p role="status">{term && !matches(term) ? "No match. Try another word." : "Try a word from the passage."}</p>
              <button type="button" className={styles.suggestion} onClick={() => find(passage.keyword)}>
                Search for “{passage.keyword}” <ArrowRight size={14} />
              </button>
            </form>
          )}
          {step === 3 && (
            <>
              <div className={styles.passage}>
                {demo.passages.map((item, index) => (
                  <span key={item.keyword}>{selected === index ? <mark>{item.text}</mark> : item.text}{" "}</span>
                ))}
              </div>
              {note && <p className={styles.note}>{note}</p>}
              <Link className={styles.inkButton} prefetch={false} href={demo.href}>
                Preview this interview <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
