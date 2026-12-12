"use client";

import { useRef, useState } from "react";
import { CirclePlay, X } from "lucide-react";
import { captureAnalyticsEvent } from "@/lib/analytics";
import styles from "./LandingPage.module.css";

export interface IntroFilm {
  src: string;
  poster: string;
  captions: string;
}

export function LandingIntroVideo({ film }: { film: IntroFilm }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(false);
  const started = useRef(false);

  return (
    <>
      <button className={styles.secondary} type="button" onClick={() => {
        started.current = false;
        setError(false);
        setOpen(true);
        dialog.current?.showModal();
      }}>
        <CirclePlay size={18} aria-hidden="true" /> Watch the introduction
      </button>
      <dialog className={styles.film} ref={dialog} aria-label="Introducing Netflux" onClose={() => setOpen(false)}>
        <button type="button" aria-label="Close introduction" onClick={() => dialog.current?.close()}>
          <X aria-hidden="true" />
        </button>
        {open && (error ? (
          <p>The introduction could not load. <a href="#how-it-works" onClick={() => dialog.current?.close()}>Try the demo</a></p>
        ) : (
          <video src={film.src} poster={film.poster} controls playsInline autoPlay
            onError={() => setError(true)}
            onPlaying={() => {
              if (started.current) return;
              started.current = true;
              captureAnalyticsEvent("landing_interaction", { source: "landing", action: "intro_started" });
            }}
            onEnded={() => captureAnalyticsEvent("landing_interaction", { source: "landing", action: "intro_completed" })}>
            <track kind="captions" srcLang="en" label="English" src={film.captions} default />
          </video>
        ))}
      </dialog>
    </>
  );
}
