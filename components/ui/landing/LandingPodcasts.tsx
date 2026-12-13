"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, ChevronDown, ChevronRight, Headphones, X } from "lucide-react";
import type { PodcastShow } from "@/lib/landing-podcasts";
import { summaryMinutes } from "./landingPick";
import styles from "./LandingPage.module.css";

const coverSlugs = new Set<PodcastShow["slug"]>(["diary", "huberman", "knowledge", "acquired", "modern"]);

type Episode = {
  id: string;
  title: string;
  author: string;
  duration_seconds: number | null;
  audio: boolean;
};

function EpisodeDialog({ show, close }: { show: PodcastShow; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [state, setState] = useState<"loading" | "more" | "done" | "error">("loading");
  const [page, setPage] = useState(0);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  useEffect(() => {
    if (state !== "loading") return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/landing/podcasts?show=${show.slug}&page=${page}`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Episodes unavailable");
        const result = await response.json();
        if (controller.signal.aborted) return;
        if (!Array.isArray(result.episodes)) throw new Error("Invalid episode list");
        setEpisodes(previous => [...previous, ...result.episodes]);
        setState(result.more ? "more" : "done");
      } catch {
        if (!controller.signal.aborted) setState("error");
      }
    }
    void load();
    return () => controller.abort();
  }, [page, show.slug, state]);

  return (
    <dialog className={styles.episodes} ref={dialog} onClose={close} aria-labelledby="podcast-title"
      onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div>
        <div className={styles.episodeHeader}>
          <h2 id="podcast-title">{show.name}</h2>
          <button type="button" aria-label="Close summaries" onClick={() => dialog.current?.close()}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        {episodes.map(episode => {
          const minutes = summaryMinutes(episode.duration_seconds);
          return (
            <Link key={episode.id} prefetch={false} href={`/preview/${episode.id}`}>
              <span>
                {episode.title}
                <small>
                  {episode.author}
                  {minutes && ` · ${minutes} min`}
                  {episode.audio && <Headphones size={14} aria-label="Audio available" />}
                </small>
              </span>
              <ArrowUpRight aria-hidden="true" size={18} />
            </Link>
          );
        })}
        <p role="status">
          {state === "loading" && "Loading summaries…"}
          {state === "error" && "Couldn’t load summaries."}
          {state === "done" && !episodes.length && "No summaries are available yet."}
        </p>
        {(state === "more" || state === "error") && (
          <button type="button" onClick={() => {
            if (state === "more") setPage(page + 1);
            setState("loading");
          }}>{state === "error" ? "Try again" : "Show more summaries"}</button>
        )}
      </div>
    </dialog>
  );
}

export function LandingPodcasts({ shows, standalone = false }: { shows: PodcastShow[]; standalone?: boolean }) {
  const Heading = standalone ? "h2" : "h3";
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState<PodcastShow | null>(null);
  return (
    <section className={styles.podcasts} aria-labelledby="podcasts-heading">
      <div className={styles.showIntro}>
        <Heading className="sr-only" id="podcasts-heading">Channels we follow</Heading>
        <p>When they publish, <em>we summarise.</em></p>
      </div>
      <div className={styles.shows} id="podcast-shows" data-expanded={expanded}>
        {shows.map(show => (
          <button key={show.slug} type="button" aria-haspopup="dialog" onClick={() => setSelected(show)}
            aria-label={`View ${show.name} summaries`}>
            {coverSlugs.has(show.slug) ? (
              <Image className={styles.showArt} src={`/images/landing/channels/${show.slug}.webp`}
                alt="" width={56} height={56} unoptimized loading="lazy" />
            ) : (
              <span className={styles.showArt} data-show={show.slug} aria-hidden="true" />
            )}
            <span>
              <span className={styles.showName}>{show.name}</span>
              <span className={styles.showCredit}>{show.host}</span>
            </span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        ))}
      </div>
      {shows.length > 4 && (
        <button type="button" className={styles.channelToggle} aria-controls="podcast-shows"
          aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
          {expanded ? "Show fewer channels" : "Show all channels"}
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      )}
      {selected && <EpisodeDialog show={selected} close={() => setSelected(null)} />}
    </section>
  );
}
