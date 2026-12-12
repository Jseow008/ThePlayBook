import Link from "next/link";
import { BookOpen, Headphones } from "lucide-react";
import { ResilientImage } from "@/components/ui/ResilientImage";
import type { ContentItem } from "@/types/database";
import styles from "./LandingPage.module.css";

export function LandingContentCard({ item }: { item: ContentItem }) {
  const minutes = item.duration_seconds && item.duration_seconds > 0
    ? Math.max(1, Math.round(item.duration_seconds / 60))
    : null;
  const audio = Boolean(item.audio_url?.trim());
  const fallback = <BookOpen size={36} strokeWidth={1} aria-hidden="true" />;

  return (
    <Link prefetch={false} href={`/preview/${item.id}`} className={styles.card}
      aria-label={`Preview ${item.title}${audio ? ". Audio summary available." : ""}`}>
      <div className={styles.cover}>
        {item.cover_image_url ? (
          <ResilientImage src={item.cover_image_url} alt="" fill surface="content-card"
            fallback={fallback} sizes="(max-width: 740px) 55vw, (max-width: 1024px) 28vw, 240px" />
        ) : fallback}
      </div>
      <div className={styles.meta}>
        {item.type}
        {minutes && <span>· {minutes} min</span>}
        {audio && <Headphones size={14} aria-hidden="true" />}
      </div>
      <h3>{item.title}</h3>
      {item.author && <p>{item.author}</p>}
    </Link>
  );
}
