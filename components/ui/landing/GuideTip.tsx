"use client";

import { AskAIIcon } from "@/components/ui/AskAIIcon";

import { useEffect, type RefObject } from "react";
import { Check, Highlighter, NotebookPen, X } from "lucide-react";
import styles from "./LandingPage.module.css";

const tips = {
  chatStart: "Ask questions across your saved library.",
  chatChoose: "Choose a question to see how it works.",
  chatSources: "Open Sources to revisit a passage or saved entry.",
  startNote: "Try adding a note to this sentence.",
  writeNote: "Write down your thoughts.",
  revisitNote: "Tap your note to revisit or edit it.",
  start: "Try highlighting this sentence.",
  general: "Tap a sentence or select a few words.",
  edit: "Tap your highlight to customise it.",
  select: "Choose Highlight to save these words.",
  colour: "Choose a colour.",
  done: "That’s it. Try highlighting a few words.",
};

export type Guide = "waiting" | "start" | "general" | number | "done" | null;

export function useGuideIntro(root: RefObject<HTMLElement | null>, guide: Guide, onGuide: (step: Guide) => void, active = true) {
  // The same transition starts the CSS sweep and the prompt countdown.
  const intro = active && (guide === "waiting" || guide === "start");
  useEffect(() => {
    const text = root.current;
    const panel = text?.closest<HTMLElement>("#feature-sample");
    if (!intro || !text || !panel) return;
    const cancel = () => onGuide("general");
    const press = (event: PointerEvent) => {
      // A finger touching the page may start a swipe. A tap will also emit click.
      if (event.pointerType !== "touch") cancel();
    };
    const observer = new IntersectionObserver(entries => {
      const entry = entries.at(-1);
      onGuide(entry && entry.intersectionRatio >= 0.5 ? "start" : "waiting");
    }, { threshold: 0.5 });
    observer.observe(panel);
    panel.addEventListener("pointerdown", press, true);
    panel.addEventListener("click", cancel, true);
    panel.addEventListener("keydown", cancel, true);
    text.addEventListener("scroll", cancel);
    return () => {
      observer.disconnect();
      panel.removeEventListener("pointerdown", press, true);
      panel.removeEventListener("click", cancel, true);
      panel.removeEventListener("keydown", cancel, true);
      text.removeEventListener("scroll", cancel);
    };
  }, [intro, onGuide, root]);

  useEffect(() => {
    if (guide !== "start" || !active) return;
    const timer = window.setTimeout(() => onGuide("general"), 5000);
    return () => window.clearTimeout(timer);
  }, [active, guide, onGuide]);

  return intro;
}

const icons = { highlight: Highlighter, note: NotebookPen, "Ask AI": AskAIIcon };

// The tip is outside the selectable text so it never changes reader offsets.
export function GuideTip({ feature, step, dismiss }: {
  feature: keyof typeof icons;
  step: keyof typeof tips;
  dismiss: () => void;
}) {
  const Icon = step === "done" ? Check : icons[feature];
  return (
    <div data-guide-tip="" className={styles.highlightTip} data-step={step}>
      <Icon aria-hidden="true" size={16} />
      <span id={feature === "Ask AI" ? "chat-help" : feature + "-help"} role={feature === "Ask AI" ? undefined : "status"} aria-live="polite">{tips[step]}</span>
      <button type="button" aria-label={`Dismiss ${feature} tutorial`} onClick={dismiss}>
        <X size={15} aria-hidden="true" />
      </button>
    </div>
  );
}
