import { ContentCard } from "@/components/ui/ContentCard";
import type { ContentItem } from "@/types/database";
import styles from "./LandingPage.module.css";

// Leave server-rendered and already cached covers visible without a second reveal.
function prepareCover(card: HTMLDivElement | null) {
  const image = card?.querySelector("img");
  if (image && !image.complete) card?.setAttribute("data-fade-cover", "");
}

export function LandingContentCard({ item }: { item: ContentItem }) {
  return (
    <div className={styles.card} ref={prepareCover}>
      <ContentCard
        item={item}
        enableUserState={false}
        hideNewBadge
        reduceDesktopGradient
        imageSizes="(max-width: 740px) clamp(188px, 53vw, 220px), (max-width: 950px) 30vw, (max-width: 1199px) 23vw, min(18vw, 240px)"
      />
    </div>
  );
}
