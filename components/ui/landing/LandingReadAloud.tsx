"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Headphones, Square } from "lucide-react";
import { demo } from "./landingDemoContent";
import styles from "./LandingPage.module.css";

function localVoice() {
  return window.speechSynthesis?.getVoices().find(v => v.localService && /^en(-|_|$)/i.test(v.lang));
}

function subscribe(notify: () => void) {
  const synth = window.speechSynthesis;
  synth?.addEventListener("voiceschanged", notify);
  return () => synth?.removeEventListener("voiceschanged", notify);
}

function canRead() {
  return typeof window.SpeechSynthesisUtterance !== "undefined" && Boolean(localVoice());
}

// Only speak the two public sample sentences, never the visitor's input.
export function LandingReadAloud() {
  const supported = useSyncExternalStore(subscribe, canRead, () => false);
  const current = useRef<SpeechSynthesisUtterance | null>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => () => {
    if (current.current) {
      current.current = null;
      window.speechSynthesis.cancel();
    }
  }, []);

  if (!supported) return null;

  function toggle() {
    const speech = window.speechSynthesis;
    if (current.current) {
      current.current = null;
      speech.cancel();
      setPlaying(false);
      return;
    }
    const voice = localVoice();
    if (!voice) return;
    const utterance = new SpeechSynthesisUtterance(demo.passages.map(p => p.text).join(" "));
    utterance.voice = voice;
    utterance.lang = voice.lang;
    current.current = utterance;
    const finish = (error: boolean) => {
      if (current.current !== utterance) return;
      current.current = null;
      setPlaying(false);
      setFailed(error);
    };
    utterance.onend = () => finish(false);
    utterance.onerror = () => finish(true);
    setFailed(false);
    setPlaying(true);
    try {
      speech.speak(utterance);
    } catch {
      finish(true);
    }
  }

  return (
    <div className={styles.listen}>
      <button type="button" onClick={toggle} aria-label={playing ? "Stop reading" : "Read sample aloud"}>
        {playing ? <Square size={14} fill="currentColor" /> : <Headphones size={17} />}
        {playing ? "Stop" : "Listen"}
      </button>
      {failed && <small role="status">Voice unavailable</small>}
    </div>
  );
}
