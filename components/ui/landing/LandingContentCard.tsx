import { BookOpen, Clock3, Headphones } from "lucide-react";
import { ResilientImage } from "@/components/ui/ResilientImage";
import { ContentCard } from "@/components/ui/ContentCard";
import type { ContentItem } from "@/types/database";
import styles from "./LandingPage.module.css";

// Leave server-rendered and already cached covers visible without a second reveal.
function prepareCover(card: HTMLDivElement | null) {
  const image = card?.querySelector("img");
  if (image && !image.complete) card?.setAttribute("data-fade-cover", "");
}

function readingTime(seconds: ContentItem["duration_seconds"]) {
  return seconds && seconds > 0 ? Math.max(1, Math.round(seconds / 60)) + " min read" : null;
}

export function LandingContentCard({ item, onPreview }: { item: ContentItem; onPreview?: (link: HTMLAnchorElement) => void }) {
  return (
    <div className={styles.card} ref={prepareCover}>
      <ContentCard
        item={item}
        onPreview={onPreview}
        enableUserState={false}
        hideNewBadge
        reduceDesktopGradient
        imageSizes="(max-width: 740px) clamp(188px, 53vw, 220px), (max-width: 950px) 30vw, (max-width: 1199px) 23vw, min(18vw, 240px)"
      />
    </div>
  );
}

export function TitleInfo({ item, sectionCount, hasAudio, compact = false }: {
  item: ContentItem;
  sectionCount: number;
  hasAudio: boolean;
  compact?: boolean;
}) {
  const time = readingTime(item.duration_seconds);
  return (
    <div className={styles.titleInfo} data-compact={compact}>
      <div className={styles.titleCover}>
        {item.cover_image_url
          ? <ResilientImage src={item.cover_image_url} alt="" fill sizes={compact ? "60px" : "158px"}
              surface="content-card" fallback={<BookOpen />} />
          : <BookOpen />}
      </div>
      <div>
        <h3>{item.title}</h3>
        <p>{item.author}</p>
        <small>
          {item.type}
          {item.category && <> · {item.category}</>}
        </small>
      </div>
      <div className={styles.facts}>
        {time && <span><Clock3 size={14} aria-hidden="true" /> {time}</span>}
        <span>{sectionCount} {sectionCount === 1 ? "section" : "sections"}</span>
        {hasAudio && <span><Headphones size={14} aria-hidden="true" /> Audio</span>}
      </div>
    </div>
  );
}
