"use client";

import { useRef, useState } from "react";
import { ArrowRight, CirclePlay, RotateCcw, X } from "lucide-react";
import { captureAnalyticsEvent } from "@/lib/analytics";
import styles from "./LandingPage.module.css";

export interface IntroFilm {
  src: string;
  poster: string;
  captions: string;
}

export function LandingIntroVideo({ film }: { film: IntroFilm }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<"closed" | "playing" | "ended" | "error">("closed");
  const started = useRef(false);

  function start() {
    started.current = false;
    setState("playing");
  }

  return (
    <>
      <button className={styles.filmPreview} type="button" aria-haspopup="dialog" onClick={() => {
        start();
        dialog.current?.showModal();
      }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={film.poster} alt="" width={1280} height={720} fetchPriority="high" />
        <span><CirclePlay size={20} aria-hidden="true" /> Watch the introduction <small>0:48</small></span>
      </button>
      <dialog className={styles.film} ref={dialog} aria-label="Introducing Netflux" onClose={() => setState("closed")}>
        <button type="button" aria-label="Close introduction" onClick={() => dialog.current?.close()}>
          <X aria-hidden="true" />
        </button>
        {state === "error" && (
          <p>The introduction could not load. <a href="#how-it-works" onClick={() => dialog.current?.close()}>Try the demo</a></p>
        )}
        {state === "playing" && (
          <video aria-label="Netflux introduction" src={film.src} poster={film.poster} controls playsInline autoPlay
            onError={() => setState("error")}
            onPlaying={() => {
              if (started.current) return;
              started.current = true;
              captureAnalyticsEvent("landing_interaction", { source: "landing", action: "intro_started" });
            }}
            onEnded={() => {
              setState("ended");
              captureAnalyticsEvent("landing_interaction", { source: "landing", action: "intro_completed" });
            }}>
            <track kind="captions" srcLang="en" label="English" src={film.captions} />
          </video>
        )}
        {state === "ended" && (
          <div className={styles.filmEnd}>
            <h2>Now, <em>try it yourself.</em></h2>
            <a className={styles.primary} href="#how-it-works" ref={link => link?.focus({ preventScroll: true })}
              onClick={() => dialog.current?.close()}>
              Try the interactive demo <ArrowRight size={16} aria-hidden="true" />
            </a>
            <button type="button" onClick={start}>
              <RotateCcw size={15} aria-hidden="true" /> Replay video
            </button>
          </div>
        )}
      </dialog>
    </>
  );
}
